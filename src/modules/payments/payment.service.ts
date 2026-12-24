import SSLCommerzPayment from "sslcommerz-lts";
import { randomUUID } from "crypto";
import { db } from "../../config/db.ts";
import { AppError } from "../../lib/app-error.ts";
import type { InitPaymentInput } from "./payment.validation.ts";
import type {
  FundingRecordResponse,
  NewPaymentInput,
  PaymentDocument,
  PaymentResponse,
} from "./payment.types.ts";

/*
 * Payments service.
 *
 * Owns DB operations and SSLCommerz integration. Routes/controllers stay thin.
 * Secrets stay in env only; logs avoid credentials.
 *
 * Trust model: the client is never trusted for identity, status, tranId,
 * currency or verification. Payments only become "paid" after the official
 * SSLCommerz validation API confirms the transaction AND the validated
 * gateway data matches the local record (tran_id + amount + currency).
 */

const NOT_IMPLEMENTED = "Payment processing is not implemented yet.";

// Reuses the existing MongoDB connection from config/db.ts (no new client).
function collection() {
  return db.collection<PaymentDocument>("payments");
}

let indexesReady: Promise<void> | null = null;

/**
 * Ensures the unique index on `tranId` so a transaction id can never be
 * stored twice (concurrent/duplicate callbacks rely on this). Retried on
 * the next call if creation fails, and never blocks payment creation.
 */
function ensurePaymentIndexes(): Promise<void> {
  if (!indexesReady) {
    indexesReady = collection()
      .createIndexes([
        {
          key: { tranId: 1 },
          unique: true,
          name: "payments_tranId_unique",
          partialFilterExpression: { tranId: { $exists: true } },
        },
      ])
      .then(() => undefined)
      .catch((error: unknown) => {
        indexesReady = null; // retry on next call
        console.error("[payment] failed to ensure payment indexes:", error);
      });
  }
  return indexesReady;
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
    ...(doc.tranId ? { tranId: doc.tranId } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function getSSLCommerzInstance() {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePass = process.env.SSLCOMMERZ_STORE_PASS;
  const isLive = process.env.SSLCOMMERZ_STORE_IS_LIVE === "true";

  if (!storeId || !storePass) {
    throw new AppError(500, "Payment gateway is not configured.");
  }

  return new SSLCommerzPayment(storeId, storePass, isLive);
}

/**
 * Saves a payment record. Identity comes from the authenticated DB user
 * (passed in by the controller); status is always "pending" and currency
 * always "BDT" here - only the verified gateway callback may later change
 * them (never a client request).
 */
export async function createPayment(input: NewPaymentInput): Promise<PaymentResponse> {
  await ensurePaymentIndexes();
  const now = new Date();
  const doc: PaymentDocument = {
    userId: input.userId,
    userName: input.userName,
    ...(input.userEmail ? { userEmail: input.userEmail } : {}),
    amount: input.amount,
    currency: "BDT",
    provider: input.provider,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection().insertOne(doc);
  return toResponse({ ...doc, _id: result.insertedId });
}

/** Saves a pending payment record created during SSLCommerz init. */
export async function createInitPayment(input: {
  userId: string;
  userName: string;
  userEmail?: string;
  amount: number;
  tranId: string;
}): Promise<PaymentResponse> {
  await ensurePaymentIndexes();
  const now = new Date();
  const doc: PaymentDocument = {
    userId: input.userId,
    userName: input.userName,
    ...(input.userEmail ? { userEmail: input.userEmail } : {}),
    amount: input.amount,
    currency: "BDT",
    provider: "sslcommerz",
    status: "pending",
    tranId: input.tranId,
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection().insertOne(doc);
  return toResponse({ ...doc, _id: result.insertedId });
}

/**
 * Returns paid funding records for the funding table (newest first).
 * Projects only the safe fields - userId, userEmail, tranId and status
 * internals never leave the server through this endpoint.
 */
export async function getPayments(): Promise<FundingRecordResponse[]> {
  const docs = await collection()
    .find(
      { status: "paid" },
      { projection: { userName: 1, amount: 1, currency: 1, provider: 1, createdAt: 1 } },
    )
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map((doc) => ({
    _id: doc._id?.toString() ?? "",
    userName: doc.userName,
    amount: doc.amount,
    currency: doc.currency,
    provider: doc.provider,
    createdAt: doc.createdAt.toISOString(),
  }));
}

/**
 * Records a failed/cancelled callback by transaction id.
 * Atomic and safe: a payment that is already "paid" is never overwritten
 * (duplicate or late failure callbacks are no-ops).
 */
export async function updatePaymentStatusByTranId(
  tranId: string,
  status: "failed" | "cancelled",
): Promise<void> {
  if (!tranId) return;
  await collection().updateOne(
    { tranId, status: { $ne: "paid" } },
    { $set: { status, updatedAt: new Date() } },
  );
}

/** Creates a SSLCommerz session and returns the gateway URL + raw response. */
export async function initiateSslCommerzPayment(input: InitPaymentInput): Promise<{
  tranId: string;
  gatewayUrl: string;
  raw: unknown;
}> {
  const tranId = `txn_${randomUUID()}`;
  const serverBase = (process.env.SERVER_HOST_URL || "http://localhost:5000").replace(/\/+$/, "");

  const saved = await createInitPayment({
    userId: input.userId,
    userName: input.name,
    userEmail: input.email,
    amount: input.amount,
    tranId,
  });
  console.log("[payment/init] saved payment record:", saved._id, saved.tranId);

  const data = {
    total_amount: input.amount,
    currency: input.currency,
    tran_id: tranId,
    success_url: `${serverBase}/api/v1/payment/success`,
    fail_url: `${serverBase}/api/v1/payment/failure`,
    cancel_url: `${serverBase}/api/v1/payment/cancel`,
    ipn_url: `${serverBase}/api/v1/payment/ipn`,
    shipping_method: "Courier",
    product_name: input.organizationName,
    product_category: "Donation",
    product_profile: "general",
    cus_name: input.name,
    cus_email: input.email,
    cus_add1: "Dhaka",
    cus_add2: "Dhaka",
    cus_city: "Dhaka",
    cus_state: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    cus_phone: "01711111111",
    cus_fax: "01711111111",
    ship_name: input.name,
    ship_add1: "Dhaka",
    ship_add2: "Dhaka",
    ship_city: "Dhaka",
    ship_state: "Dhaka",
    ship_postcode: 1000,
    ship_country: "Bangladesh",
  };

  console.log("[payment/init] starting SSLCommerz init", {
    storeId: process.env.SSLCOMMERZ_STORE_ID ? "(set)" : "(missing)",
    storePass: process.env.SSLCOMMERZ_STORE_PASS ? "(set)" : "(missing)",
    isLive: process.env.SSLCOMMERZ_STORE_IS_LIVE === "true",
  });

  const apiResponse = (await getSSLCommerzInstance().init(data)) as { GatewayPageURL?: string };
  const gatewayUrl = apiResponse?.GatewayPageURL;

  // Log only safe fields - the raw gateway response carries a sessionkey
  // and must never be printed or returned to clients.
  console.log("[payment/init] gateway response:", {
    hasGatewayPageURL: typeof gatewayUrl === "string" && gatewayUrl !== "",
  });

  if (typeof gatewayUrl !== "string" || !gatewayUrl) {
    throw new AppError(502, "Payment gateway did not return a checkout URL.");
  }

  return { tranId, gatewayUrl, raw: apiResponse };
}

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

// Server-generated transaction ids look like "txn_<uuid>".
const TRAN_ID_PATTERN = /^txn_[a-zA-Z0-9_-]+$/;

function invalidVerification(tranId: string, reason: string): PaymentVerificationResult {
  return { isValid: false, reason, tranId, alreadyPaid: false };
}

function normalizeAmount(value: unknown): number | null {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100) / 100;
}

/** Calls the official SSLCommerz validation API (never the callback payload). */
async function callGatewayValidation(valId: string): Promise<GatewayValidationResult | null> {
  const validatePromise = (
    getSSLCommerzInstance() as unknown as {
      validate: (data: { val_id: string }) => Promise<GatewayValidationResult>;
    }
  ).validate({ val_id: valId });

  // Bound the wait so callbacks/IPNs never hang when the gateway is slow
  // or unreachable (the library's fetch has no timeout of its own).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), 15_000);
  });

  try {
    const response = await Promise.race([validatePromise, timeout]);
    if (!response || response instanceof Error) {
      console.error("[payment] gateway validation failed or timed out.");
      return null;
    }
    console.log("[payment] gateway validation response:", {
      status: response.status,
      tran_id: response.tran_id,
      amount: response.amount,
      currency: response.currency,
    });
    return response;
  } catch (error) {
    // Log the message only - never the full error object, which could
    // embed the validation URL (it carries store credentials as query).
    console.error(
      "[payment] gateway validation request failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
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
export async function applyValidatedGatewayResult(
  gateway: GatewayValidationResult,
  expectedTranId?: string,
): Promise<PaymentVerificationResult> {
  const status = typeof gateway.status === "string" ? gateway.status.trim().toUpperCase() : "";
  if (status !== "VALID" && status !== "VALIDATED") {
    return invalidVerification(expectedTranId ?? "", "gateway validation status is not VALID");
  }

  const gatewayTranId = typeof gateway.tran_id === "string" ? gateway.tran_id.trim() : "";
  if (!TRAN_ID_PATTERN.test(gatewayTranId)) {
    return invalidVerification(expectedTranId ?? "", "validated gateway tran_id is missing or invalid");
  }
  if (expectedTranId && expectedTranId !== gatewayTranId) {
    return invalidVerification(gatewayTranId, "tran_id mismatch between callback and gateway validation");
  }

  const local = await collection().findOne({ tranId: gatewayTranId });
  if (!local) {
    return invalidVerification(gatewayTranId, "no local payment for the validated tran_id");
  }

  const gatewayAmount = normalizeAmount(gateway.amount);
  const localAmount = normalizeAmount(local.amount);
  if (gatewayAmount === null || localAmount === null || gatewayAmount !== localAmount) {
    return invalidVerification(gatewayTranId, "amount mismatch between gateway and local record");
  }

  const gatewayCurrency = typeof gateway.currency === "string" ? gateway.currency.trim().toUpperCase() : "";
  const localCurrency = typeof local.currency === "string" ? local.currency.trim().toUpperCase() : "";
  if (!gatewayCurrency || gatewayCurrency !== localCurrency) {
    return invalidVerification(gatewayTranId, "currency mismatch between gateway and local record");
  }

  if (local.status === "paid") {
    // Duplicate success callback/IPN: already counted, do nothing.
    return { isValid: true, tranId: gatewayTranId, alreadyPaid: true };
  }

  // Atomic flip to paid: only one concurrent callback can win this update.
  const now = new Date();
  const update = await collection().updateOne(
    { tranId: gatewayTranId, status: { $ne: "paid" } },
    { $set: { status: "paid", paidAt: now, updatedAt: now } },
  );
  if (update.modifiedCount === 0) {
    const current = await collection().findOne({ tranId: gatewayTranId, status: "paid" });
    if (current) {
      return { isValid: true, tranId: gatewayTranId, alreadyPaid: true };
    }
    return invalidVerification(gatewayTranId, "payment record could not be updated");
  }

  return { isValid: true, tranId: gatewayTranId, alreadyPaid: false };
}

/**
 * Full secure verification: asks the official SSLCommerz validation API
 * about `val_id`, then applies the local-record checks above. The callback
 * payload itself is never trusted as proof of payment.
 */
export async function verifyAndMarkPaid(payload: {
  tranId?: string;
  valId: string;
}): Promise<PaymentVerificationResult> {
  const gateway = await callGatewayValidation(payload.valId);
  if (!gateway) {
    return invalidVerification(payload.tranId ?? "", "gateway validation request failed");
  }
  return applyValidatedGatewayResult(gateway, payload.tranId);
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
export type PaymentStatsPeriod = "daily" | "weekly" | "monthly";

export interface PaymentStats {
  period: PaymentStatsPeriod;
  totalPaidAmount: number;
  totalPaidCount: number;
  series: Array<{ label: string; amount: number; count: number }>;
}

function pPeriodStart(period: PaymentStatsPeriod): Date {
  const now = new Date();
  const start = new Date(now);
  if (period === "daily") {
    start.setUTCDate(now.getUTCDate() - 6);
    start.setUTCHours(0, 0, 0, 0);
  } else if (period === "weekly") {
    start.setUTCDate(now.getUTCDate() - 7 * 7);
    start.setUTCHours(0, 0, 0, 0);
  } else {
    start.setUTCMonth(now.getUTCMonth() - 5, 1);
    start.setUTCHours(0, 0, 0, 0);
  }
  return start;
}

function pBucketKey(date: Date, period: PaymentStatsPeriod): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  if (period === "monthly") return `${y}-${m}`;
  return `${y}-${m}-${d}`;
}

function pBucketLabel(key: string, period: PaymentStatsPeriod): string {
  if (period === "monthly") {
    const [y, m] = key.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
  }
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function pBuildBuckets(period: PaymentStatsPeriod): string[] {
  const keys: string[] = [];
  const now = new Date();
  if (period === "daily") {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      d.setUTCDate(d.getUTCDate() - i);
      keys.push(pBucketKey(d, period));
    }
  } else if (period === "weekly") {
    for (let i = 7; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const day = d.getUTCDay();
      const diffToMonday = (day + 6) % 7;
      d.setUTCDate(d.getUTCDate() - diffToMonday - i * 7);
      keys.push(pBucketKey(d, period));
    }
  } else {
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      keys.push(pBucketKey(d, period));
    }
  }
  return keys;
}

export async function getPaymentStats(period: PaymentStatsPeriod): Promise<PaymentStats> {
  const start = pPeriodStart(period);
  // Only successfully verified/paid payments count.
  const paidDocs = await collection().find({ status: "paid" }).toArray();
  const totalPaidAmount = paidDocs.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
  const totalPaidCount = paidDocs.length;

  const buckets = pBuildBuckets(period);
  const map = new Map<string, { amount: number; count: number }>();
  for (const k of buckets) map.set(k, { amount: 0, count: 0 });

  for (const doc of paidDocs) {
    const paidAtRaw = (doc as unknown as { paidAt?: Date }).paidAt;
    const paidAt = paidAtRaw instanceof Date ? paidAtRaw : (doc.createdAt instanceof Date ? doc.createdAt : new Date(String(doc.createdAt)));
    if (paidAt < start) continue;
    let key: string;
    if (period === "weekly") {
      const d = new Date(Date.UTC(paidAt.getUTCFullYear(), paidAt.getUTCMonth(), paidAt.getUTCDate()));
      const day = d.getUTCDay();
      const diffToMonday = (day + 6) % 7;
      d.setUTCDate(d.getUTCDate() - diffToMonday);
      key = pBucketKey(d, period);
    } else {
      key = pBucketKey(paidAt, period);
    }
    const entry = map.get(key);
    if (!entry) continue;
    entry.amount += Number(doc.amount) || 0;
    entry.count += 1;
  }

  const series = buckets.map((key) => ({ label: pBucketLabel(key, period), ...(map.get(key) ?? { amount: 0, count: 0 }) }));
  return { period, totalPaidAmount, totalPaidCount, series };
}
