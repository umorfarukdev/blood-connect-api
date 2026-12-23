import type { Request, Response } from "express";
import { asyncHandler } from "../../middlewares/async-handler.ts";
import { parseCreatePayment } from "./payment.validation.ts";
import {
  createPayment,
  getPaymentStatus,
  initiatePayment,
  verifyPaymentCallback,
} from "./payment.service.ts";

/*
 * Every handler currently delegates to a service stub that throws
 * AppError(501); the central error handler renders the consistent JSON
 * response. Handlers stay parameter-free until real request data exists —
 * add req parsing + validation alongside the service implementation.
 *
 * createPaymentHandler is the exception: it validates the body and stores
 * the record as "unpaid" (see payment.validation.ts for the JWT note).
 */

export const createPaymentHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = parseCreatePayment(req.body);
    const data = await createPayment(input);
    res.status(201).json({
      success: true,
      message: "Payment record saved successfully.",
      data,
    });
  },
);

export const initiatePaymentHandler = asyncHandler(async () => {
  await initiatePayment();
});

export const getPaymentStatusHandler = asyncHandler(async () => {
  await getPaymentStatus();
});

export const verifyPaymentCallbackHandler = asyncHandler(async () => {
  await verifyPaymentCallback();
});
