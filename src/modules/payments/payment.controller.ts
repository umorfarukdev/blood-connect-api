import { asyncHandler } from "../../middlewares/async-handler.ts";
import {
  getPaymentStatus,
  initiatePayment,
  verifyPaymentCallback,
} from "./payment.service.ts";

/*
 * Every handler currently delegates to a service stub that throws
 * AppError(501); the central error handler renders the consistent JSON
 * response. Handlers stay parameter-free until real request data exists —
 * add req parsing + validation alongside the service implementation.
 */

export const initiatePaymentHandler = asyncHandler(async () => {
  await initiatePayment();
});

export const getPaymentStatusHandler = asyncHandler(async () => {
  await getPaymentStatus();
});

export const verifyPaymentCallbackHandler = asyncHandler(async () => {
  await verifyPaymentCallback();
});
