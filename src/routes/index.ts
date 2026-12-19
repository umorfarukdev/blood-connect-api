import { Router } from "express";
import donationRequestRouter from "../modules/donation-requests/donation-request.routes.ts";

const router = Router();

router.use("/donation-requests", donationRequestRouter);

export default router;