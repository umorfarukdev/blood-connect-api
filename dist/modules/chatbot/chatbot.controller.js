import { asyncHandler } from "../../middlewares/async-handler.js";
import { parseChatBody } from "./chatbot.validation.js";
import { askChatbot } from "./chatbot.service.js";
/*
 * POST /api/v1/chatbot — ask the blood donation assistant a question.
 * Public by design (no auth yet, like the donor search route); input is
 * validated server-side and the AI key stays in backend env vars.
 */
export const askChatbotHandler = asyncHandler(async (req, res) => {
    const chat = parseChatBody(req.body);
    const result = await askChatbot(chat.message, chat.history, chat.role);
    res.status(200).json({
        success: true,
        data: result,
    });
});
