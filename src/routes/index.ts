import { Router } from "express";
import donationRequestRouter from "../modules/donation-requests/donation-request.routes.ts";
import donorRouter from "../modules/donors/donor.routes.ts";
import profileRouter from "../modules/profile/profile.routes.ts";

const router = Router();

router.use("/donation-requests", donationRequestRouter);
router.use("/donors", donorRouter);
router.use("/profile", profileRouter);

export default router;