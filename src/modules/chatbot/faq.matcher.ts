import type { ChatRole } from "./chatbot.types.ts";
import { FAQ_ENTRIES, type FaqEntry } from "./faq.data.ts";

/*
 * FAQ matcher: scores a user message against the knowledge base.
 *
 * - Both the message and each entry are normalized to tokens; common
 *   question filler words are ignored so phrasing does not matter.
 * - Word variations are tolerated: tokens sharing their first 4 characters
 *   count as a match (donate/donating/donation, prepare/preparation, …).
 * - Score = max(question containment, weighted keyword hits). Multi-word
 *   keyword phrases weigh double, so "create request" beats a lone "request".
 * - Entries with a `roles` restriction only match that role — the role comes
 *   from the signed-in session and is used ONLY to tailor guidance text,
 *   never to grant access to anything (the answers are static text anyway).
 * - Below-threshold results are returned as "near miss" suggestions so the
 *   user can tap a reworded question instead of getting an unrelated answer.
 */

const DEFAULT_MIN_SCORE = 0.6;
const MIN_SUGGESTION_SCORE = 0.3;
const MAX_SUGGESTIONS = 3;

/** Filler words that carry no matching signal. */
const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being", "am",
  "do", "does", "did", "have", "has", "had", "i", "me", "my", "mine", "we",
  "our", "you", "your", "he", "she", "they", "them", "it", "its", "this",
  "that", "these", "those", "of", "in", "on", "at", "to", "for", "with",
  "and", "or", "if", "as", "by", "from", "not", "no", "yes", "any", "some",
  "much", "many", "more", "most", "get", "got", "there", "here", "just",
  "so", "than", "then", "too", "also", "can", "could", "should", "would",
  "will", "shall", "may", "might", "must", "let", "please", "what", "when",
  "where", "who", "whom", "whose", "which", "why", "how", "tell", "say",
  "want", "like", "about",
]);

/** Fallback suggestions per role, keyed by FAQ entry id (no duplicated text). */
const DEFAULT_SUGGESTION_IDS: Record<ChatRole | "guest", string[]> = {
  guest: ["eligibility-basics", "prepare-before", "donation-process", "aftercare"],
  donor: ["create-request", "request-status", "prepare-before", "donation-frequency"],
  volunteer: ["volunteer-status-update", "request-status", "confirm-donation"],
  admin: ["admin-user-management", "volunteer-status-update", "admin-dashboard", "funding-payment"],
};

export interface FaqMatch {
  entry: FaqEntry;
  score: number;
}

export interface FaqLookup {
  /** Strongest eligible match, or null when nothing clears the threshold. */
  match: FaqMatch | null;
  /** Tapped-next questions: near misses if any, else sensible defaults. */
  suggestions: string[];
}

/** Configurable confidence threshold (FAQ_MIN_SCORE), clamped to 0.1–1.0. */
export function getFaqThreshold(): number {
  const raw = Number(process.env.FAQ_MIN_SCORE);
  if (!Number.isFinite(raw)) {
    return DEFAULT_MIN_SCORE;
  }
  return Math.min(1, Math.max(0.1, raw));
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function tokenize(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

/** Shared-prefix check that tolerates word variations but avoids false pairs. */
function similarTokens(a: string, b: string): boolean {
  // Both long enough → compare 5 chars ("requests" ≠ "requirements");
  // otherwise compare 4 ("type" ↔ "types", "sign" ↔ "signed").
  const length = a.length >= 5 && b.length >= 5 ? 5 : 4;
  return (
    a.length >= length &&
    b.length >= length &&
    a.slice(0, length) === b.slice(0, length)
  );
}

/** True when the message contains `keyword` — tolerating word variations. */
function containsToken(messageTokens: Set<string>, keyword: string): boolean {
  if (messageTokens.has(keyword)) {
    return true;
  }
  if (keyword.length < 4) {
    return false;
  }
  for (const token of messageTokens) {
    if (similarTokens(keyword, token)) {
      return true;
    }
  }
  return false;
}

/**
 * Scores one entry against the message (0–1).
 *
 * For each question variant we combine two views of the overlap:
 *   - containment  = matched / question tokens  (does the message cover the question?)
 *   - F1           = 2·matched / (question + message tokens), with the message
 *                    side capped at 2× the question so chatty questions still score
 * Their geometric mean rewards questions the message actually covers without
 * letting a two-word question ("Can I donate blood?") match any message that
 * happens to contain those two words. A single-token overlap in a longer
 * message ("safe" in "is nuclear energy safe?") is capped below threshold.
 * Weighted keyword hits are the second signal; phrases count double.
 */
function scoreEntry(
  entry: FaqEntry,
  messageNorm: string,
  messageTokens: Set<string>,
): number {
  const messageCount = messageTokens.size;
  let best = 0;
  for (const question of entry.questions) {
    const questionTokens = tokenize(question);
    const questionCount = questionTokens.length;
    if (questionCount === 0) {
      continue;
    }
    let hits = 0;
    for (const token of questionTokens) {
      if (containsToken(messageTokens, token)) {
        hits += 1;
      }
    }
    if (hits === 0) {
      continue;
    }
    const containment = hits / questionCount;
    const effectiveMessageCount = Math.min(messageCount, questionCount * 2);
    const f1 = (2 * hits) / (questionCount + effectiveMessageCount);
    let score = Math.sqrt(containment * f1);
    if (hits < 2 && messageCount > 2) {
      score = Math.min(score, 0.5);
    }
    best = Math.max(best, score);
  }

  // Weighted keyword hits: phrases count double.
  let totalWeight = 0;
  let hitWeight = 0;
  for (const keyword of entry.keywords) {
    const isPhrase = keyword.includes(" ");
    const weight = isPhrase ? 2 : 1;
    totalWeight += weight;
    const hit = isPhrase
      ? messageNorm.includes(keyword)
      : containsToken(messageTokens, keyword);
    if (hit) {
      hitWeight += weight;
    }
  }
  const keywordScore = totalWeight > 0 ? hitWeight / totalWeight : 0;

  return Math.max(best, keywordScore);
}

function defaultSuggestions(role: ChatRole | undefined): string[] {
  const ids = DEFAULT_SUGGESTION_IDS[role ?? "guest"];
  const questions: string[] = [];
  for (const id of ids) {
    const entry = FAQ_ENTRIES.find((candidate) => candidate.id === id);
    if (entry) {
      questions.push(entry.questions[0]);
    }
  }
  return questions;
}

/**
 * Looks up the best FAQ match for a message.
 * `match` is only set when the score clears the configured threshold, so
 * unrelated questions fall through to the AI instead of getting a wrong answer.
 */
export function findFaqMatch(
  message: string,
  role: ChatRole | undefined,
): FaqLookup {
  const messageNorm = normalize(message);
  const messageTokens = new Set(tokenize(message));
  const threshold = getFaqThreshold();

  const scored: Array<{ entry: FaqEntry; score: number }> = [];
  for (const entry of FAQ_ENTRIES) {
    // Role-restricted entries are invisible to other roles (and to guests).
    if (entry.roles && (!role || !entry.roles.includes(role))) {
      continue;
    }
    const score = scoreEntry(entry, messageNorm, messageTokens);
    if (score > 0) {
      scored.push({ entry, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);

  const strongest = scored[0];
  const match =
    strongest && strongest.score >= threshold
      ? { entry: strongest.entry, score: strongest.score }
      : null;

  // Suggestions: other entries that were close (or role-appropriate defaults),
  // never repeating the entry that was just answered.
  const nearMisses = scored
    .filter(
      (candidate) =>
        candidate.score >= MIN_SUGGESTION_SCORE &&
        (!match || candidate.entry.id !== match.entry.id),
    )
    .slice(0, MAX_SUGGESTIONS)
    .map((candidate) => {
      // Offer the question phrasing closest to what the user actually typed.
      let bestQuestion = candidate.entry.questions[0];
      let bestScore = -1;
      for (const question of candidate.entry.questions) {
        const tokens = tokenize(question);
        if (tokens.length === 0) {
          continue;
        }
        let hits = 0;
        for (const token of tokens) {
          if (containsToken(messageTokens, token)) {
            hits += 1;
          }
        }
        const score = hits / tokens.length;
        if (score > bestScore) {
          bestScore = score;
          bestQuestion = question;
        }
      }
      return bestQuestion;
    });

  const fallbackDefaults = defaultSuggestions(role).filter(
    (question) => !match || question !== match.entry.questions[0],
  );

  const suggestions = (
    nearMisses.length > 0 ? nearMisses : fallbackDefaults
  ).slice(0, MAX_SUGGESTIONS);

  return { match, suggestions };
}
