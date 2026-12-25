import type { ChatMessage, ChatReply, ChatRole } from "./chatbot.types.ts";
/**
 * Hybrid entry point: FAQ knowledge base first (prioritized over AI),
 * then the AI, then a helpful fallback. The role only tailors which
 * guidance matches — it never unlocks data; all answers are static text.
 */
export declare function askChatbot(message: string, history: ChatMessage[], role?: ChatRole): Promise<ChatReply>;
