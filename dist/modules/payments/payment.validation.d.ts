import { type PaymentProvider } from "./payment.types.ts";
/**
 * Whitelisted, validated client fields for creating a payment record.
 * Identity (userId/userName/userEmail) is deliberately absent: it comes
 * from the verified auth context in the controller, never from the body.
 */
export interface CreatePaymentInput {
    amount: number;
    provider: PaymentProvider;
}
/**
 * Validates a POST body for saving a payment. Returns only whitelisted
 * fields - `userId`, `userName`, `status`, `tranId`, `currency`, `_id`
 * and timestamps sent by the client are all ignored (the service always
 * creates the record with server-side identity, "pending" status and
 * "BDT" currency).
 */
export declare function parseCreatePayment(body: unknown): CreatePaymentInput;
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
export declare function parseInitPayment(body: unknown): InitPaymentInput;
/** Validated payload from SSLCommerz success callback. */
export interface PaymentSuccessPayload {
    tranId: string;
    valId: string;
}
/**
 * Reads and validates only `tran_id` from a fail/cancel/IPN callback body.
 * Returns "" when missing or malformed (callers treat that as a no-op).
 */
export declare function parseCallbackTranId(body: unknown): string;
/** Validates the SSLCommerz success callback payload (tran_id and val_id). */
export declare function parsePaymentSuccessPayload(body: unknown): PaymentSuccessPayload;
