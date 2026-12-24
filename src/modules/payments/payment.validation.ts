import { AppError } from "../../lib/app-error.ts";
import { PAYMENT_PROVIDERS, type PaymentProvider } from "./payment.types.ts";

// Mirrors the funding form limits (web/src/app/lib/funding.ts) so the API
// rejects the same out-of-range amounts the UI already blocks.
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 1_000_000;

// Server-defined currency for all payments (clients cannot choose one).
const PAYMENT_CURRENCY = "BDT";

// Server-generated transaction ids look like "txn_<uuid>".
const TRAN_ID_PATTERN = /^txn_[a-zA-Z0-9_-]+$/;

type FieldErrors = Record<string, string>;

/**
 * Whitelisted, validated client fields for creating a payment record.
 * Identity (userId/userName/userEmail) is deliberately absent: it comes
 * from the verified auth context in the controller, never from the body.
 */
export interface CreatePaymentInput {
  amount: number;
  provider: PaymentProvider;
}

function throwIfErrors(errors: FieldErrors): void {
  if (Object.keys(errors).length > 0) {
    throw new AppError(400, "Validation failed.", errors);
  }
}

/**
 * Validates a POST body for saving a payment. Returns only whitelisted
 * fields - `userId`, `userName`, `status`, `tranId`, `currency`, `_id`
 * and timestamps sent by the client are all ignored (the service always
 * creates the record with server-side identity, "pending" status and
 * "BDT" currency).
 */
export function parseCreatePayment(body: unknown): CreatePaymentInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, "Request body must be a JSON object.");
  }
  const data = body as Record<string, unknown>;
  const errors: FieldErrors = {};

  let amount = 0;
  if (typeof data.amount !== "number" || !Number.isFinite(data.amount)) {
    errors.amount = "amount must be a number.";
  } else if (data.amount < MIN_AMOUNT || data.amount > MAX_AMOUNT) {
    errors.amount = `amount must be between ${MIN_AMOUNT} and ${MAX_AMOUNT}.`;
  } else {
    // Keep at most 2 decimal places (same precision the UI allows).
    amount = Math.round(data.amount * 100) / 100;
  }

  // Optional; defaults to the only gateway this backend implements.
  let provider: PaymentProvider = "sslcommerz";
  if (data.provider !== undefined) {
    if (typeof data.provider === "string" && (PAYMENT_PROVIDERS as readonly string[]).includes(data.provider)) {
      provider = data.provider as PaymentProvider;
    } else {
      errors.provider = `provider must be one of: ${PAYMENT_PROVIDERS.join(", ")}.`;
    }
  }

  throwIfErrors(errors);

  return { amount, provider };
}

/** Validated input for starting a SSLCommerz payment session. */
export interface InitPaymentInput {
  userId: string;
  name: string;
  email: string;
  amount: number;
  currency: string;
  organizationName: string;
}

/**
 * Normalizes and validates the payment-init payload.
 * Keeps defaults tolerant (matches existing behavior) but enforces amount.
 * `userId`, `name` and `email` are overwritten by the controller with the
 * verified auth identity before this runs, and `currency` is server-defined.
 */
export function parseInitPayment(body: unknown): InitPaymentInput {
  const data = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;

  const amount = Number(data.amount);
  if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    throw new AppError(400, `amount must be between ${MIN_AMOUNT} and ${MAX_AMOUNT}.`);
  }

  const name = typeof data.name === "string" && data.name.trim() ? data.name.trim() : "Customer Name";
  const email =
    typeof data.email === "string" && data.email.trim() ? data.email.trim() : "customer@example.com";
  const organizationName =
    typeof data.organizationName === "string" && data.organizationName.trim()
      ? data.organizationName.trim()
      : "BloodConnect Funding";
  const userId = typeof data.userId === "string" ? data.userId.trim() : "";

  return {
    userId,
    name,
    email,
    amount: Math.round(amount * 100) / 100,
    currency: PAYMENT_CURRENCY,
    organizationName,
  };
}

/** Validated payload from SSLCommerz success callback. */
export interface PaymentSuccessPayload {
  tranId: string;
  valId: string;
}

/**
 * Reads and validates only `tran_id` from a fail/cancel/IPN callback body.
 * Returns "" when missing or malformed (callers treat that as a no-op).
 */
export function parseCallbackTranId(body: unknown): string {
  const data = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const tranId = typeof data.tran_id === "string" ? data.tran_id.trim() : "";
  return TRAN_ID_PATTERN.test(tranId) ? tranId : "";
}

/** Validates the SSLCommerz success callback payload (tran_id and val_id). */
export function parsePaymentSuccessPayload(body: unknown): PaymentSuccessPayload {
  const data = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;

  const tranId = typeof data.tran_id === "string" ? data.tran_id.trim() : "";
  const valId = typeof data.val_id === "string" ? data.val_id.trim() : "";

  if (!TRAN_ID_PATTERN.test(tranId)) {
    throw new AppError(400, "Invalid payment callback: tran_id is missing or invalid.");
  }
  if (!valId) {
    throw new AppError(400, "Invalid payment callback: val_id is missing.");
  }

  return { tranId, valId };
}
