import { Router } from "express";
import {
  createPaymentHandler,
  getPaymentsHandler,
  getPaymentStatsHandler,
  initiateSslCommerzPaymentHandler,
  paymentCancelHandler,
  paymentFailHandler,
  paymentSuccessHandler,
} from "./payment.controller.ts";
import { requireActiveUser, requireAuth } from "../../middlewares/require-auth.ts";

const paymentsRouter = Router();

// Funding/payment records.
paymentsRouter.post("/", requireAuth, requireActiveUser, createPaymentHandler);
paymentsRouter.get("/", getPaymentsHandler);
paymentsRouter.get("/stats", requireAuth, getPaymentStatsHandler);

// SSLCommerz flow. Init is protected (blocked users cannot initiate funding).
paymentsRouter.post("/init", requireAuth, requireActiveUser, initiateSslCommerzPaymentHandler);
paymentsRouter.post("/success", paymentSuccessHandler);
paymentsRouter.post("/fail", paymentFailHandler);
paymentsRouter.post("/failure", paymentFailHandler);
paymentsRouter.post("/cancel", paymentCancelHandler);
paymentsRouter.post("/ipn", paymentSuccessHandler); // IPN is not protected, as it is called by SSLCommerz server.

export default paymentsRouter;
