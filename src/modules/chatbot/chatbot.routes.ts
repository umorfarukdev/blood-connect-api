import { Router } from "express";
import { askChatbotHandler } from "./chatbot.controller.ts";

const router = Router();

// Blood donation Q&A chatbot: POST /api/v1/chatbot { message, history? }
// Intentionally public (JWT is not implemented yet); input is validated
// in chatbot.validation.ts and the Gemini key never leaves the server.
router.post("/", askChatbotHandler);

export default router;
