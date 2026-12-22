import { Router } from "express";
import chatbotRouter from "../modules/chatbot/chatbot.routes.ts";
import donationRequestRouter from "../modules/donation-requests/donation-request.routes.ts";
import donorRouter from "../modules/donors/donor.routes.ts";
import paymentRouter from "../modules/payments/payment.routes.ts";
import profileRouter from "../modules/profile/profile.routes.ts";

const router = Router();

router.use("/donation-requests", donationRequestRouter);
router.use("/donors", donorRouter);
router.use("/payments", paymentRouter);
router.use("/profile", profileRouter);
router.use("/chatbot", chatbotRouter);

export default router;