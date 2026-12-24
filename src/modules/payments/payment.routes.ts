import { Router } from "express";
import {
  createPaymentHandler,
  getPaymentsHandler,
  getPaymentStatsHandler,
  initiateSslCommerzPaymentHandler,
  paymentCancelHandler,
  paymentFailHandler,
  paymentIpnHandler,
  paymentSuccessHandler,
} from "./payment.controller.ts";
import { requireActiveUser, requireAuth } from "../../middlewares/require-auth.ts";

const paymentsRouter = Router();

// Funding/payment records (backend-enforced auth; safe fields only).
paymentsRouter.get("/", requireAuth, getPaymentsHandler);
paymentsRouter.post("/", requireAuth, requireActiveUser, createPaymentHandler);
paymentsRouter.get("/stats", requireAuth, getPaymentStatsHandler);

// SSLCommerz flow. Init is protected (blocked users cannot initiate funding).
// Callbacks are unauthenticated by design (browser redirects from the
// gateway) but never trusted: payments only become PAID after the official
// SSLCommerz validation API confirms the transaction.
paymentsRouter.post("/init", requireAuth, requireActiveUser, initiateSslCommerzPaymentHandler);
paymentsRouter.post("/success", paymentSuccessHandler);
paymentsRouter.post("/fail", paymentFailHandler);
paymentsRouter.post("/failure", paymentFailHandler);
paymentsRouter.post("/cancel", paymentCancelHandler);
// IPN: server-to-server notification - own handler, no redirect.
paymentsRouter.post("/ipn", paymentIpnHandler);

export default paymentsRouter;
