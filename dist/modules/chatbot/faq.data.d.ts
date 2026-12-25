import type { ChatRole } from "./chatbot.types.ts";
export type FaqCategory = "eligibility" | "blood-groups" | "preparation" | "process" | "aftercare" | "frequency" | "requests" | "account" | "funding";
export interface FaqEntry {
    id: string;
    category: FaqCategory;
    /** Question phrasings users may type; the first one is the canonical/short form. */
    questions: string[];
    /** Cue words/phrases. Multi-word phrases match as substrings (weighted heavier). */
    keywords: string[];
    /** Verified answer returned on a strong match. */
    answer: string;
    /** When set, the entry only matches users signed in with one of these roles. */
    roles?: ChatRole[];
}
export declare const FAQ_ENTRIES: FaqEntry[];
