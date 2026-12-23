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
 * fields — `status`, `currency`, `_id` and timestamps sent by the client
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
