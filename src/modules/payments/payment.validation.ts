import { ObjectId } from "mongodb";
import { AppError } from "../../lib/app-error.ts";
import { PAYMENT_PROVIDERS, type PaymentProvider } from "./payment.types.ts";

const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

// Mirrors the funding form limits (web/src/app/lib/funding.ts) so the API
// rejects the same out-of-range amounts the UI already blocks.
const MIN_AMOUNT = 10;
const MAX_AMOUNT = 1_000_000;

const MAX_USER_NAME_LENGTH = 100;

type FieldErrors = Record<string, string>;

/** Whitelisted, validated fields for creating a payment record. */
export interface CreatePaymentInput {
  userId: ObjectId;
  userName: string;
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
 * fields - `status`, `currency`, `_id` and timestamps sent by the client
 * are ignored (the service always creates the record as "unpaid" / "BDT").
 *
 * TODO(JWT): identity (userId/userName) currently comes from the request
 * body because JWT is not implemented yet; after JWT lands it must be read
 * from the verified token instead and the body values ignored.
 */
export function parseCreatePayment(body: unknown): CreatePaymentInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError(400, "Request body must be a JSON object.");
  }
  const data = body as Record<string, unknown>;
  const errors: FieldErrors = {};

  let userId: ObjectId | undefined;
  if (typeof data.userId === "string" && OBJECT_ID_PATTERN.test(data.userId)) {
    userId = new ObjectId(data.userId);
  } else {
    errors.userId = "userId must be a valid MongoDB ObjectId.";
  }

  let userName = "";
  if (typeof data.userName === "string" && data.userName.trim() !== "") {
    userName = data.userName.trim();
    if (userName.length > MAX_USER_NAME_LENGTH) {
      errors.userName = `userName must be at most ${MAX_USER_NAME_LENGTH} characters.`;
    }
  } else {
    errors.userName = "userName is required and must be a non-empty string.";
  }

  let amount = 0;
  if (typeof data.amount !== "number" || !Number.isFinite(data.amount)) {
    errors.amount = "amount must be a number.";
  } else if (data.amount < MIN_AMOUNT || data.amount > MAX_AMOUNT) {
    errors.amount = `amount must be between ${MIN_AMOUNT} and ${MAX_AMOUNT}.`;
  } else {
    // Keep at most 2 decimal places (same precision the UI allows).
    amount = Math.round(data.amount * 100) / 100;
  }

  let provider: PaymentProvider | undefined;
  if (typeof data.provider !== "string" || !(PAYMENT_PROVIDERS as readonly string[]).includes(data.provider)) {
    errors.provider = `provider must be one of: ${PAYMENT_PROVIDERS.join(", ")}.`;
  } else {
    provider = data.provider as PaymentProvider;
  }

  throwIfErrors(errors);

  return {
    userId: userId as ObjectId,
    userName,
    amount,
    provider: provider as PaymentProvider,
  };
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
  const currency =
    typeof data.currency === "string" && data.currency.trim() ? data.currency.trim() : "BDT";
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
    currency,
    organizationName,
  };
}

/** Validated payload from SSLCommerz success callback. */
export interface PaymentSuccessPayload {
  tranId: string;
  valId: string;
}

/** Validates the SSLCommerz success callback payload (tran_id and val_id). */
export function parsePaymentSuccessPayload(body: unknown): PaymentSuccessPayload {
  const data = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;

  const tranId = typeof data.tran_id === "string" ? data.tran_id.trim() : "";
  const valId = typeof data.val_id === "string" ? data.val_id.trim() : "";

  if (!tranId || !/^txn_[a-zA-Z0-9-]+$/.test(tranId)) {
    throw new AppError(400, "Invalid payment callback: tran_id is missing or invalid.");
  }
  if (!valId) {
    throw new AppError(400, "Invalid payment callback: val_id is missing.");
  }

  return { tranId, valId };
}
