import type { InitPaymentInput } from "./payment.validation.ts";
import type { FundingRecordResponse, NewPaymentInput, PaymentResponse } from "./payment.types.ts";
/**
 * Saves a payment record. Identity comes from the authenticated DB user
 * (passed in by the controller); status is always "pending" and currency
 * always "BDT" here - only the verified gateway callback may later change
 * them (never a client request).
 */
export declare function createPayment(input: NewPaymentInput): Promise<PaymentResponse>;
/** Saves a pending payment record created during SSLCommerz init. */
export declare function createInitPayment(input: {
    userId: string;
    userName: string;
    userEmail?: string;
    amount: number;
    tranId: string;
}): Promise<PaymentResponse>;
/**
 * Returns paid funding records for the funding table (newest first).
 * Projects only the safe fields - userId, userEmail, tranId and status
 * internals never leave the server through this endpoint.
 */
export declare function getPayments(): Promise<FundingRecordResponse[]>;
/**
 * Records a failed/cancelled callback by transaction id.
 * Atomic and safe: a payment that is already "paid" is never overwritten
 * (duplicate or late failure callbacks are no-ops).
 */
export declare function updatePaymentStatusByTranId(tranId: string, status: "failed" | "cancelled"): Promise<void>;
/** Creates a SSLCommerz session and returns the gateway URL + raw response. */
export declare function initiateSslCommerzPayment(input: InitPaymentInput): Promise<{
    tranId: string;
    gatewayUrl: string;
    raw: unknown;
}>;
/** Relevant fields of an official SSLCommerz validation-API response. */
interface GatewayValidationResult {
    status?: string;
    tran_id?: string;
    amount?: string | number;
    currency?: string;
}
/** Outcome of the shared local-vs-gateway verification. */
export interface PaymentVerificationResult {
    isValid: boolean;
    /** Machine-readable reason when invalid (logged, never sent to users). */
    reason?: string;
    /** Transaction id to surface/redirect with. */
    tranId: string;
    /** True when the payment was already PAID (duplicate callback). */
    alreadyPaid: boolean;
}
/**
 * Validates SSLCommerz transaction data against the local record and
 * marks it PAID atomically. Shared by the success callback and the IPN
 * so verification logic is never duplicated.
 *
 * Checks (all must pass):
 *  1. gateway validation status is VALID/VALIDATED,
 *  2. validated gateway tran_id matches the callback tran_id (if given),
 *  3. a local payment exists for that tran_id,
 *  4. validated amount equals the locally stored amount,
 *  5. validated currency equals the locally stored currency.
 *
 * Idempotent: an already-PAID payment is reported as `alreadyPaid` and
 * never reprocessed or counted twice; the paid update itself only matches
 * non-paid records, so concurrent callbacks cannot double-count.
 */
export declare function applyValidatedGatewayResult(gateway: GatewayValidationResult, expectedTranId?: string): Promise<PaymentVerificationResult>;
/**
 * Full secure verification: asks the official SSLCommerz validation API
 * about `val_id`, then applies the local-record checks above. The callback
 * payload itself is never trusted as proof of payment.
 */
export declare function verifyAndMarkPaid(payload: {
    tranId?: string;
    valId: string;
}): Promise<PaymentVerificationResult>;
export declare function initiatePayment(): Promise<void>;
export declare function getPaymentStatus(): Promise<void>;
export declare function verifyPaymentCallback(): Promise<void>;
export type PaymentStatsPeriod = "daily" | "weekly" | "monthly";
export interface PaymentStats {
    period: PaymentStatsPeriod;
    totalPaidAmount: number;
    totalPaidCount: number;
    series: Array<{
        label: string;
        amount: number;
        count: number;
    }>;
}
export declare function getPaymentStats(period: PaymentStatsPeriod): Promise<PaymentStats>;
export {};
