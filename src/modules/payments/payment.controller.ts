import type { Request, Response } from "express";
import { asyncHandler } from "../../middlewares/async-handler.ts";
import {
  parseCreatePayment,
  parseInitPayment,
  parsePaymentSuccessPayload,
} from "./payment.validation.ts";
import {
  createPayment,
  getPayments,
  getPaymentStats,
  getPaymentStatus,
  initiatePayment,
  initiateSslCommerzPayment,
  updatePaymentStatusByTranId,
  verifyPaymentCallback,
  verifySslCommerzSuccess,
  type PaymentStatsPeriod,
} from "./payment.service.ts";
import { AppError } from "../../lib/app-error.ts";

function getFrontendBase(): string {
  return (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");
}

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

export const getPaymentsHandler = asyncHandler(async (_req: Request, res: Response) => {
  const data = await getPayments();
  res.status(200).json({
    success: true,
    data,
  });
});

export const initiateSslCommerzPaymentHandler = asyncHandler(
  async (req: Request, res: Response) => {
    console.log("[payment/init] received body:", req.body);
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ success: false, message: "Authentication required. Please sign in." });
      return;
    }
    const input = parseInitPayment({
      ...(typeof req.body === "object" && req.body !== null ? req.body : {}),
      // Identity comes from verified Better Auth session.
      userId: authUser.id,
      name: authUser.name,
      email: authUser.email,
    });
    const result = await initiateSslCommerzPayment(input);

    res.status(200).json({
      success: true,
      url: result.gatewayUrl,
      gatewayUrl: result.gatewayUrl,
      tran_id: result.tranId,
      res: result.raw,
    });
  },
);

export const paymentSuccessHandler = async (req: Request, res: Response): Promise<void> => {
  const frontendBase = getFrontendBase();

  try {
    const payload = parsePaymentSuccessPayload(req.body);
    const result = await verifySslCommerzSuccess(payload);

    const redirectPath = result.isValid ? "/payment/success" : "/payment/failure";
    const redirectUrl = new URL(`${frontendBase}${redirectPath}`);
    redirectUrl.searchParams.set("tran_id", result.tranId);
    res.redirect(303, redirectUrl.toString());
    return;
  } catch (error) {
    console.error("[payment/success] callback handling error:", error);
    const tranId = typeof req.body?.tran_id === "string" ? req.body.tran_id : "";
    const redirectUrl = new URL(`${frontendBase}/payment/failure`);
    if (tranId) redirectUrl.searchParams.set("tran_id", tranId);
    res.redirect(303, redirectUrl.toString());
  }
};

export const paymentFailHandler = async (req: Request, res: Response): Promise<void> => {
  const frontendBase = getFrontendBase();
  const tranId = typeof req.body?.tran_id === "string" ? req.body.tran_id : "";
  console.log("[payment/failure] callback received:", { tranId });

  try {
    if (tranId) await updatePaymentStatusByTranId(tranId, "failed");
  } catch (error) {
    console.error("[payment/failure] failed to update payment:", error);
  }

  const redirectUrl = new URL(`${frontendBase}/payment/failure`);
  if (tranId) redirectUrl.searchParams.set("tran_id", tranId);
  res.redirect(303, redirectUrl.toString());
};

export const paymentCancelHandler = async (req: Request, res: Response): Promise<void> => {
  const frontendBase = getFrontendBase();
  const tranId = typeof req.body?.tran_id === "string" ? req.body.tran_id : "";
  console.log("[payment/cancel] callback received:", { tranId });

  try {
    if (tranId) await updatePaymentStatusByTranId(tranId, "failed");
  } catch (error) {
    console.error("[payment/cancel] failed to update payment:", error);
  }

  const redirectUrl = new URL(`${frontendBase}/payment/cancel`);
  if (tranId) redirectUrl.searchParams.set("tran_id", tranId);
  res.redirect(303, redirectUrl.toString());
};

// Legacy stubs kept for compatibility with the module structure.
export const initiatePaymentHandler = asyncHandler(async () => {
  await initiatePayment();
});

export const getPaymentStatusHandler = asyncHandler(async () => {
  await getPaymentStatus();
});

export const verifyPaymentCallbackHandler = asyncHandler(async () => {
  await verifyPaymentCallback();
});

export const getPaymentStatsHandler = asyncHandler(async (req: Request, res: Response) => {
  const user = req.authUser;
  if (!user) throw new AppError(401, "Authentication required. Please sign in.");
  if (user.role !== "admin" && user.role !== "volunteer") {
    throw new AppError(403, "You do not have permission to view funding statistics.");
  }
  const raw = typeof req.query.period === "string" ? req.query.period : "monthly";
  const period: PaymentStatsPeriod = raw === "daily" || raw === "weekly" || raw === "monthly" ? raw : "monthly";
  const data = await getPaymentStats(period);
  res.status(200).json({ success: true, data });
});
