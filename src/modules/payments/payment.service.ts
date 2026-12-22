import { AppError } from "../../lib/app-error.ts";

/*
 * Payments service — intentionally empty scaffold.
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

export async function initiatePayment(): Promise<void> {
  throw new AppError(501, NOT_IMPLEMENTED);
}

export async function getPaymentStatus(): Promise<void> {
  throw new AppError(501, NOT_IMPLEMENTED);
}

export async function verifyPaymentCallback(): Promise<void> {
  throw new AppError(501, NOT_IMPLEMENTED);
}
