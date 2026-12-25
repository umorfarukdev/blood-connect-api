import type { ChatRole } from "./chatbot.types.ts";
import { type FaqEntry } from "./faq.data.ts";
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
export declare function getFaqThreshold(): number;
/**
 * Looks up the best FAQ match for a message.
 * `match` is only set when the score clears the configured threshold, so
 * unrelated questions fall through to the AI instead of getting a wrong answer.
 */
export declare function findFaqMatch(message: string, role: ChatRole | undefined): FaqLookup;
