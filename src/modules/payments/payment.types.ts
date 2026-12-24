import type { ObjectId } from "mongodb";

/** Gateways the funding checkout UI can pick. */
export const PAYMENT_PROVIDERS = ["sslcommerz", "stripe"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

/**
 * Lifecycle: a record is created as "unpaid"; only the verified gateway
 * callback/IPN (never the client) may later move it to "paid" or "failed".
 */
export const PAYMENT_STATUSES = ["unpaid", "paid", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Shape stored in MongoDB (collection: payments). */
export interface PaymentDocument {
  _id?: ObjectId;
  /** Payer. Pre-JWT this comes from the validated body - see TODO(JWT). */
  userId: ObjectId | string;
  userName: string;
  /** Contribution amount in BDT. */
  amount: number;
  currency: string;
  provider: PaymentProvider;
  /** Server-set on create; clients can never supply or change it. */
  status: PaymentStatus;
  tranId?: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Plain JSON shape returned by the API (ids and dates as strings). */
export interface PaymentResponse {
  _id: string;
  userId: string;
  userName: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  tranId?: string;
  createdAt: string;
  updatedAt: string;
}
