import type { ChatRequest } from "./chatbot.types.ts";
/** Validates the chatbot request body or throws a 400 AppError. */
export declare function parseChatBody(body: unknown): ChatRequest;
