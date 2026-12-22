/*
 * Dev helper: exercises the FAQ matcher without hitting the AI.
 * Run from api/:  npx tsx scripts/test-faq.ts
 * Prints each query's decision (faq / below-threshold) and confidence.
 */
import { findFaqMatch, getFaqThreshold } from "../src/modules/chatbot/faq.matcher.ts";

interface Case {
  message: string;
  role?: "donor" | "volunteer" | "admin";
  expect: "faq" | "ai";
}

const threshold = getFaqThreshold();
console.log(`FAQ_MIN_SCORE threshold: ${threshold}\n`);

const cases: Case[] = [
  // Should hit FAQ (guest/common phrasings, incl. starter chips)
  { message: "Who can donate blood?", expect: "faq" },
  { message: "How should I prepare?", expect: "faq" },
  { message: "What happens during donation?", expect: "faq" },
  { message: "How do I care for myself after?", expect: "faq" },
  { message: "What should I eat before donating blood?", expect: "faq" },
  { message: "How often can I donate?", expect: "faq" },
  { message: "how long does the whole blood donation process take", expect: "faq" },
  { message: "Is it safe? does it hurt?", expect: "faq" },
  { message: "what blood types are compatible with mine", expect: "faq" },
  { message: "Which blood type is most needed?", expect: "faq" },
  { message: "Can I donate if I am sick with a cold?", expect: "faq" },
  { message: "side effects after giving blood?", expect: "faq" },
  { message: "How do I check my request status?", expect: "faq" },
  { message: "How do I create a request?", expect: "faq" },
  { message: "what does inprogress mean", expect: "faq" },
  { message: "How do I confirm that I will donate?", expect: "faq" },
  { message: "How do I update my profile?", expect: "faq" },
  { message: "how do I sign up for an account", expect: "faq" },
  { message: "How do I find a donor with O positive?", expect: "faq" },
  { message: "How do payments work on the funding page?", expect: "faq" },
  // Role-scoped: only the right role should get an FAQ hit
  { message: "How do I update a request status?", role: "volunteer", expect: "faq" },
  { message: "How do I mark a request as done?", role: "admin", expect: "faq" },
  { message: "How do I manage users?", role: "admin", expect: "faq" },
  { message: "How do I filter donation requests?", role: "volunteer", expect: "faq" },
  { message: "How do I check my request status?", role: "donor", expect: "faq" },
  { message: "How do I filter donation requests?", role: "donor", expect: "ai" },
  { message: "How do I manage users?", expect: "ai" },
  // Should NOT match FAQ (fall through to AI)
  { message: "What is the weather today?", expect: "ai" },
  { message: "Tell me a joke", expect: "ai" },
  { message: "How do I reset my car engine?", expect: "ai" },
  { message: "What is the capital of France?", expect: "ai" },
  { message: "Can I donate plasma instead?", expect: "ai" },
  { message: "I have leukaemia, can I still donate?", expect: "ai" },
  { message: "Is nuclear energy safe to use?", expect: "ai" },
  // Chatty phrasing should still reach the right FAQ entry
  {
    message:
      "Hello, I was wondering whether it would be okay for me to donate blood tomorrow since I feel completely fine today",
    expect: "faq",
  },
];

let failures = 0;
for (const testCase of cases) {
  const { match, suggestions } = findFaqMatch(testCase.message, testCase.role);
  const got = match ? "faq" : "ai";
  const ok = got === testCase.expect;
  if (!ok) failures += 1;
  const detail = match
    ? `${match.entry.id} @ ${match.score.toFixed(2)}`
    : `below threshold (top suggestions: ${suggestions.join(" | ") || "defaults"})`;
  console.log(`${ok ? "PASS" : "FAIL"}  [${testCase.role ?? "guest"}] "${testCase.message}"`);
  console.log(`      → ${got}: ${detail}`);
}
console.log(`\n${cases.length - failures}/${cases.length} passed`);
process.exit(failures === 0 ? 0 : 1);
