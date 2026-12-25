/*
 * Dev helper: exercises the hybrid service (FAQ first, AI, fallback)
 * without needing the frontend. Run from api/:  npx tsx scripts/test-chatbot.ts
 *
 * - FAQ hit and role-scoped FAQ hit are checked for `source: "faq"`.
 * - With GEMINI_API_KEY cleared, an unmatched question must return a
 *   helpful `source: "fallback"` message (HTTP 200 behaviour) instead of throwing.
 */
import "dotenv/config";
import { askChatbot } from "../src/modules/chatbot/chatbot.service.ts";

async function main(): Promise<void> {
  let failures = 0;

  // 1) Strong FAQ match
  const faq = await askChatbot("Who can donate blood?", []);
  const faqOk =
    faq.source === "faq" &&
    faq.category === "eligibility" &&
    typeof faq.confidence === "number" &&
    faq.confidence >= 0.6 &&
    faq.suggestions !== undefined;
  if (!faqOk) failures += 1;

  // 2) Role-scoped FAQ hit (volunteer sees status guidance)
  const volunteer = await askChatbot("How do I update a request status?", [], "volunteer");
  const volOk = volunteer.source === "faq" && volunteer.category === "requests";
  if (!volOk) failures += 1;

  // Same question as a plain donor must NOT get the volunteer entry.
  const donor = await askChatbot("How do I filter donation requests?", [], "donor");
  const donorOk = donor.source !== "faq" || donor.category !== "requests";
  if (!donorOk) failures += 1;

  // 3) AI unavailable → helpful fallback (simulate by clearing the key)
  const originalKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const fallback = await askChatbot("What is the meaning of life?", []);
    const ok = fallback.source === "fallback" && fallback.answer.length > 0;
    if (!ok) failures += 1;
  } finally {
    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
  }

  process.exit(failures === 0 ? 0 : 1);
}

void main();
