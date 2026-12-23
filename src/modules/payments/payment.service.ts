import { db } from "../../config/db.ts";
import { AppError } from "../../lib/app-error.ts";
import type { CreatePaymentInput } from "./payment.validation.ts";
import type { PaymentDocument, PaymentResponse } from "./payment.types.ts";

/*
 * Payments service.
 *
 * createPayment already works: it stores a contribution as "unpaid".
 *
 * TODO(PAYMENTS): implement the SSLCommerz flow here when the feature lands:
 * - initiatePayment: build and sign the session request with credentials from
 *   api/.env, persist a pending payment record server-side, return the
 *   gateway URL/params for the client to redirect to.
 * - getPaymentStatus: read the stored payment, enforcing ownership (the
 *   payer must be the authenticated user) before returning anything.
 * - verifyPaymentCallback: validate the gateway IPN/callback signature and
 *   amount server-side before marking a record paid — never trust a
 *   client-side "payment successful" redirect.
 *
 * Secrets stay in api/.env only; log transaction ids, never credentials.
 */

const NOT_IMPLEMENTED = "Payment processing is not implemented yet.";

// Reuses the existing MongoDB connection from config/db.ts (no new client).
function collection() {
  return db.collection<PaymentDocument>("payments");
}

function toResponse(doc: PaymentDocument): PaymentResponse {
  return {
    _id: doc._id?.toString() ?? "",
    userId: doc.userId.toString(),
    userName: doc.userName,
    amount: doc.amount,
    currency: doc.currency,
    provider: doc.provider,
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/**
 * Saves a payment record. The status is always "unpaid" here — only the
 * verified gateway callback may later change it (never a client request).
 */
export async function createPayment(input: CreatePaymentInput): Promise<PaymentResponse> {
  const now = new Date();
  const doc: PaymentDocument = {
    ...input,
    currency: "BDT",
    status: "unpaid",
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection().insertOne(doc);
  return toResponse({ ...doc, _id: result.insertedId });
}

export async function initiatePayment(): Promise<void> {
  throw new AppError(501, NOT_IMPLEMENTED);
}

export async function getPaymentStatus(): Promise<void> {
  throw new AppError(501, NOT_IMPLEMENTED);
}

export async function verifyPaymentCallback(): Promise<void> {
  throw new AppError(501, NOT_IMPLEMENTED);
}
