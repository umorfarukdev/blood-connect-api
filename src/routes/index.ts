import { Router } from "express";
import donationRequestRouter from "../modules/donation-requests/donation-request.routes.ts";
import donorRouter from "../modules/donors/donor.routes.ts";

const router = Router();

router.use("/donation-requests", donationRequestRouter);
router.use("/donors", donorRouter);

export default router;