/** One turn of chat history sent by the frontend. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** Validated chat request body. */
export interface ChatRequest {
  message: string;
  history: ChatMessage[];
}

/** Result of one assistant reply. */
export interface ChatReply {
  reply: string;
}
