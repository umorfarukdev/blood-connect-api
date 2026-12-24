import { Router } from "express";
import {
  createPaymentHandler,
  getPaymentsHandler,
  initiateSslCommerzPaymentHandler,
  paymentCancelHandler,
  paymentFailHandler,
  paymentSuccessHandler,
} from "./payment.controller.ts";

const paymentsRouter = Router();

// TODO(JWT): attach verifyAuth before protected payment handlers once real
// auth/ownership rules are wired (init should run as the authenticated user).

// Funding/payment records.
paymentsRouter.post("/", createPaymentHandler);
paymentsRouter.get("/", getPaymentsHandler);

// SSLCommerz flow.
paymentsRouter.post("/init", initiateSslCommerzPaymentHandler);
paymentsRouter.post("/success", paymentSuccessHandler);
paymentsRouter.post("/failure", paymentFailHandler);
paymentsRouter.post("/cancel", paymentCancelHandler);

export default paymentsRouter;
