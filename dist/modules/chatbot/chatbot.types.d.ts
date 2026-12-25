/** One turn of chat history sent by the frontend. */
export interface ChatMessage {
    role: "user" | "assistant";
    content: string;
}
/** Roles the frontend may send so guidance can be tailored (never trusted for access). */
export type ChatRole = "donor" | "volunteer" | "admin";
/** Where an answer came from — lets the UI distinguish verified FAQ vs AI. */
export type ChatSource = "faq" | "ai" | "fallback";
/** Validated chat request body. */
export interface ChatRequest {
    message: string;
    history: ChatMessage[];
    role?: ChatRole;
}
/** Result of one assistant reply. */
export interface ChatReply {
    answer: string;
    source: ChatSource;
    /** FAQ category when source is "faq". */
    category?: string;
    /** Match confidence (0–1) when source is "faq". */
    confidence?: number;
    /** Follow-up questions the user can tap to ask next. */
    suggestions?: string[];
}
