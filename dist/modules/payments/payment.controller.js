import { asyncHandler } from "../../middlewares/async-handler.js";
import { parseCallbackTranId, parseCreatePayment, parseInitPayment, parsePaymentSuccessPayload, } from "./payment.validation.js";
import { createPayment, getPayments, getPaymentStats, getPaymentStatus, initiatePayment, initiateSslCommerzPayment, updatePaymentStatusByTranId, verifyPaymentCallback, verifyAndMarkPaid, } from "./payment.service.js";
import { AppError } from "../../lib/app-error.js";
function getFrontendBase() {
    return (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");
}
/**
 * POST /payment - saves a payment record.
 * Identity (id/name/email) is taken from `req.authUser`, which requireAuth
 * loaded from MongoDB after verifying the JWT/session - any `userId`,
 * `userName` or `userEmail` in the body is ignored. Status, tranId and
 * currency are always server-set ("pending" / "BDT").
 */
export const createPaymentHandler = asyncHandler(async (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
        throw new AppError(401, "Authentication required. Please sign in.");
    }
    const input = parseCreatePayment(req.body);
    const data = await createPayment({
        userId: authUser.id,
        userName: authUser.name,
        userEmail: authUser.email,
        amount: input.amount,
        provider: input.provider,
    });
    res.status(201).json({
        success: true,
        message: "Payment record saved successfully.",
        data,
    });
});
export const getPaymentsHandler = asyncHandler(async (_req, res) => {
    const data = await getPayments();
    res.status(200).json({
        success: true,
        data,
    });
});
export const initiateSslCommerzPaymentHandler = asyncHandler(async (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
        res.status(401).json({ success: false, message: "Authentication required. Please sign in." });
        return;
    }
    const body = typeof req.body === "object" && req.body !== null ? req.body : {};
    const input = parseInitPayment({
        ...body,
        // Identity comes from the verified auth context (DB record), never the body.
        userId: authUser.id,
        name: authUser.name,
        email: authUser.email,
    });
    const result = await initiateSslCommerzPayment(input);
    // Only the minimum the frontend needs to redirect to the gateway.
    res.status(200).json({
        success: true,
        url: result.gatewayUrl,
        gatewayUrl: result.gatewayUrl,
    });
});
/**
 * Success callback (browser redirect from the gateway).
 * Never trusts the redirect: the transaction is re-validated with the
 * official SSLCommerz validation API and compared against the local record.
 */
export const paymentSuccessHandler = async (req, res) => {
    const frontendBase = getFrontendBase();
    try {
        const payload = parsePaymentSuccessPayload(req.body);
        const result = await verifyAndMarkPaid({ tranId: payload.tranId, valId: payload.valId });
        console.log("[payment/success] verification:", {
            tranId: result.tranId || payload.tranId,
            isValid: result.isValid,
            alreadyPaid: result.alreadyPaid,
            reason: result.reason,
        });
        const redirectPath = result.isValid ? "/payment/success" : "/payment/failure";
        const redirectUrl = new URL(`${frontendBase}${redirectPath}`);
        redirectUrl.searchParams.set("tran_id", result.tranId || payload.tranId);
        res.redirect(303, redirectUrl.toString());
        return;
    }
    catch (error) {
        console.error("[payment/success] callback handling error:", error);
        const tranId = parseCallbackTranId(req.body);
        const redirectUrl = new URL(`${frontendBase}/payment/failure`);
        if (tranId)
            redirectUrl.searchParams.set("tran_id", tranId);
        res.redirect(303, redirectUrl.toString());
    }
};
/**
 * IPN (server-to-server notification from SSLCommerz).
 * Performs full gateway validation for successful transactions and updates
 * the local payment atomically; failure/cancel notices only update records
 * that are not already PAID. Responds with JSON instead of redirecting.
 */
export const paymentIpnHandler = async (req, res) => {
    try {
        const data = (typeof req.body === "object" && req.body !== null ? req.body : {});
        const tranId = parseCallbackTranId(data);
        const valId = typeof data.val_id === "string" ? data.val_id.trim() : "";
        const gatewayStatus = typeof data.status === "string" ? data.status.trim().toUpperCase() : "";
        // Failed/cancelled IPN: record safely - never overwrites a PAID payment.
        if (gatewayStatus === "FAILED" || gatewayStatus === "CANCELLED") {
            if (tranId) {
                await updatePaymentStatusByTranId(tranId, gatewayStatus === "CANCELLED" ? "cancelled" : "failed");
            }
            res.status(200).json({ success: true, message: "IPN received." });
            return;
        }
        // Successful IPN: validate with the gateway and update locally.
        if (!tranId || !valId) {
            res.status(400).json({ success: false, message: "Invalid IPN payload." });
            return;
        }
        const result = await verifyAndMarkPaid({ tranId, valId });
        console.log("[payment/ipn] verification:", {
            tranId: result.tranId || tranId,
            isValid: result.isValid,
            alreadyPaid: result.alreadyPaid,
            reason: result.reason,
        });
        res.status(result.isValid ? 200 : 400).json({
            success: result.isValid,
            message: result.isValid ? "IPN processed." : "Transaction could not be verified.",
        });
    }
    catch (error) {
        console.error("[payment/ipn] error:", error);
        res.status(400).json({ success: false, message: "Invalid IPN payload." });
    }
};
export const paymentFailHandler = async (req, res) => {
    const frontendBase = getFrontendBase();
    const tranId = parseCallbackTranId(req.body);
    console.log("[payment/failure] callback received:", { tranId });
    try {
        // Guarded update: never overwrites an already-successful payment.
        if (tranId)
            await updatePaymentStatusByTranId(tranId, "failed");
    }
    catch (error) {
        console.error("[payment/failure] failed to update payment:", error);
    }
    const redirectUrl = new URL(`${frontendBase}/payment/failure`);
    if (tranId)
        redirectUrl.searchParams.set("tran_id", tranId);
    res.redirect(303, redirectUrl.toString());
};
export const paymentCancelHandler = async (req, res) => {
    const frontendBase = getFrontendBase();
    const tranId = parseCallbackTranId(req.body);
    console.log("[payment/cancel] callback received:", { tranId });
    try {
        // Guarded update: never overwrites an already-successful payment.
        if (tranId)
            await updatePaymentStatusByTranId(tranId, "cancelled");
    }
    catch (error) {
        console.error("[payment/cancel] failed to update payment:", error);
    }
    const redirectUrl = new URL(`${frontendBase}/payment/cancel`);
    if (tranId)
        redirectUrl.searchParams.set("tran_id", tranId);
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
export const getPaymentStatsHandler = asyncHandler(async (req, res) => {
    const user = req.authUser;
    if (!user)
        throw new AppError(401, "Authentication required. Please sign in.");
    if (user.role !== "admin" && user.role !== "volunteer") {
        throw new AppError(403, "You do not have permission to view funding statistics.");
    }
    const raw = typeof req.query.period === "string" ? req.query.period : "monthly";
    const period = raw === "daily" || raw === "weekly" || raw === "monthly" ? raw : "monthly";
    const data = await getPaymentStats(period);
    res.status(200).json({ success: true, data });
});
