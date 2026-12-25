/// <reference path="../../types/sslcommerz-lts.d.ts" />

import SSLCommerzPayment from "sslcommerz-lts";
import type { ObjectId } from "mongodb";

/** Gateways the funding checkout UI can pick. */
export const PAYMENT_PROVIDERS = ["sslcommerz", "stripe"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

/**
 * Lifecycle: a record is created as "pending" (legacy records created
 * before this may still say "unpaid"); only the gateway-verified callback
 * or IPN (never the client) may later move it to "paid". Failure/cancel
 * callbacks may set "failed"/"cancelled" but can never overwrite "paid".
 */
export const PAYMENT_STATUSES = ["pending", "unpaid", "paid", "failed", "cancelled"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Shape stored in MongoDB (collection: payments). */
export interface PaymentDocument {
  _id?: ObjectId;
  /** Authenticated payer id (server-side only - never taken from the body). */
  userId: ObjectId | string;
  userName: string;
  /** Payer email from the DB user record. Never exposed in API responses. */
  userEmail?: string;
  /** Contribution amount in BDT. */
  amount: number;
  currency: string;
  provider: PaymentProvider;
  /** Server-set on create; clients can never supply or change it. */
  status: PaymentStatus;
  /** Server-generated on init; unique index prevents duplicates. */
  tranId?: string;
  /** Set atomically together with status "paid" (used by stats bucketing). */
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Server-built input for creating a payment. Identity always comes from
 * the verified auth context (DB record), never from the request body.
 */
export interface NewPaymentInput {
  userId: string;
  userName: string;
  userEmail?: string;
  amount: number;
  provider: PaymentProvider;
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

/**
 * Safe subset returned by GET /payment for the funding table.
 * Never includes userId, userEmail, tranId or other payment internals.
 */
export interface FundingRecordResponse {
  _id: string;
  userName: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  createdAt: string;
}
