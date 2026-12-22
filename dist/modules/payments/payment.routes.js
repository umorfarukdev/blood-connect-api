import { Router } from "express";
import { getPaymentStatusHandler, initiatePaymentHandler, verifyPaymentCallbackHandler, } from "./payment.controller.js";
const router = Router();
// TODO(JWT): attach verifyAuth before these handlers once real payment
// logic lands (initiation must run as the authenticated user). They are
// intentionally open while they only return 501.
// Specific paths are declared before "/:id" so they are not parsed as an id.
router.post("/initiate", initiatePaymentHandler);
router.post("/:id/verify", verifyPaymentCallbackHandler);
router.get("/:id", getPaymentStatusHandler);
export default router;
