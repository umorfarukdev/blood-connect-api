import { AppError } from "../../lib/app-error.ts";
import type { ChatMessage, ChatReply, ChatRole } from "./chatbot.types.ts";
import { findFaqMatch, getFaqThreshold } from "./faq.matcher.ts";

/*
 * Hybrid chatbot service:
 *   1. FAQ knowledge base first (verified, deterministic, prioritized).
 *   2. AI (Gemini REST via plain `fetch`, no extra package) as fallback.
 *   3. Helpful fallback message when the AI is unavailable.
 * API keys and model name come from backend env vars (GEMINI_API_KEY,
 * GEMINI_AI_MODEL) and are never sent to the frontend.
 */

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

/** Transient upstream statuses worth retrying (Gemini returns 503 under load). */
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 30000;

const SYSTEM_INSTRUCTION = [
  "You are the friendly blood donation assistant for BloodConnect, a blood donation platform.",
  "Answer questions ONLY about blood donation, using simple, clear, helpful language",
  "and short paragraphs or bullet points a general audience can understand.",
  "Cover these topics when asked:",
  "- Donor eligibility (age, weight, health conditions, medications, travel, frequency)",
  "- Preparation before donating (hydration, food, rest, what to bring, clothing)",
  "- The blood donation process (registration, screening, the draw itself, duration)",
  "- Aftercare (rest, bandage, hydration, avoiding heavy exercise, when to seek help)",
  "For any personal medical concern, diagnosis, medication, or eligibility decision about",
  "a specific person, advise them to consult a qualified healthcare professional.",
  "If a question is unrelated to blood donation, briefly say you can only help with",
  "blood donation questions and steer back to the topics above.",
  "Never invent platform-specific facts (dates, donors, requests); direct users to the",
  "website for account or request matters.",
].join(" ");

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

interface GeminiResponse {
  candidates?: Array<{
    content?: GeminiContent;
    finishReason?: string;
  }>;
  error?: { message?: string };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    // Fail fast with a clear server-side error; never fall back to a default.
    throw new AppError(500, "The chatbot is not configured on the server.");
  }
  return value;
}

/**
 * The model sometimes wraps emphasis in markdown (`**bold**`); the widget
 * renders plain text, so strip those markers for a clean reply.
 */
function cleanReply(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

/** Maps the last upstream failure to a friendly, non-leaky API error. */
function upstreamError(status: number): AppError {
  if (status === 401 || status === 403) {
    return new AppError(500, "The chatbot is not configured correctly on the server.");
  }
  if (status === 429) {
    return new AppError(
      503,
      "The chatbot is receiving too many messages right now. Please wait a moment and try again.",
    );
  }
  return new AppError(
    502,
    "The chatbot is temporarily unavailable. Please try again in a moment.",
  );
}

async function callGemini(
  apiKey: string,
  model: string,
  contents: GeminiContent[],
): Promise<string> {
  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`;

  let lastStatus = 0;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents,
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 1024,
          },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      // Network error / timeout: retry, then report as unavailable.
      lastStatus = 0;
      if (attempt < MAX_ATTEMPTS) {
        await sleep(RETRY_DELAY_MS * attempt);
        continue;
      }
      throw new AppError(
        502,
        "The chatbot could not reach its AI service. Please try again in a moment.",
      );
    }

    if (response.ok) {
      const payload = (await response.json()) as GeminiResponse;
      // Skip parts flagged as internal reasoning; keep only the visible answer.
      const answer = payload.candidates?.[0]?.content?.parts
        ?.flatMap((part) =>
          !part.thought && typeof part.text === "string" ? [part.text] : [],
        )
        .join("");
      const cleaned = cleanReply(answer ?? "");
      if (cleaned) {
        return cleaned;
      }
      // Empty candidates (eg. safety or token limit): treat as upstream failure.
      lastStatus = 502;
    } else {
      lastStatus = response.status;
      // Consume the body so the connection can be reused/discarded cleanly.
      await response.text().catch(() => undefined);
    }

    if (RETRYABLE_STATUSES.has(lastStatus) && attempt < MAX_ATTEMPTS) {
      await sleep(RETRY_DELAY_MS * attempt);
      continue;
    }
    break;
  }

  throw upstreamError(lastStatus);
}

/** Asks the AI assistant one question with prior conversation context. */
async function askAi(
  message: string,
  history: ChatMessage[],
): Promise<string> {
  const apiKey = readEnv("GEMINI_API_KEY");
  const model = readEnv("GEMINI_AI_MODEL");

  // Gemini prefers alternating user/model turns starting with the user.
  // Merge any consecutive same-role turns (possible after a failed reply)
  // so the upstream API never rejects the payload.
  const contents: GeminiContent[] = [];
  for (const turn of history.slice(-10)) {
    const role = turn.role === "user" ? "user" : "model";
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts.push({ text: turn.content });
    } else {
      contents.push({ role, parts: [{ text: turn.content }] });
    }
  }
  const lastTurn = contents[contents.length - 1];
  if (lastTurn && lastTurn.role === "user") {
    lastTurn.parts.push({ text: message });
  } else {
    contents.push({ role: "user", parts: [{ text: message }] });
  }

  const reply = await callGemini(apiKey, model, contents);
  return reply;
}

/**
 * Shown when the AI cannot be reached. Sticks to topics the FAQ covers and
 * never invents an answer — the user gets verified guidance instead.
 */
const FALLBACK_ANSWER = [
  "I can't reach my AI assistant right now, so I can only answer from my verified help topics.",
  "Try one of the suggested questions below — I can help with eligibility, blood groups, preparation, the donation process, aftercare, donation frequency, request status, account questions, and funding.",
  "For a personal medical concern, please consult a healthcare professional.",
].join(" ");

/**
 * Hybrid entry point: FAQ knowledge base first (prioritized over AI),
 * then the AI, then a helpful fallback. The role only tailors which
 * guidance matches — it never unlocks data; all answers are static text.
 */
export async function askChatbot(
  message: string,
  history: ChatMessage[],
  role?: ChatRole,
): Promise<ChatReply> {
  const { match, suggestions } = findFaqMatch(message, role);

  // 1) Strong FAQ match → verified predefined answer (always beats AI).
  if (match && match.score >= getFaqThreshold()) {
    return {
      answer: match.entry.answer,
      source: "faq",
      category: match.entry.category,
      confidence: Number(match.score.toFixed(2)),
      suggestions,
    };
  }

  // 2) No reliable match → existing AI API with conversation context.
  try {
    const answer = await askAi(message, history);
    return { answer, source: "ai", suggestions };
  } catch (error) {
    // 3) AI unavailable (missing key, quota, upstream down) → helpful fallback.
    // Log server-side for ops; the user gets a friendly, non-leaky message.
    console.error(
      "[chatbot] AI unavailable, returning FAQ fallback:",
      error instanceof Error ? error.message : error,
    );
    return { answer: FALLBACK_ANSWER, source: "fallback", suggestions };
  }
}
