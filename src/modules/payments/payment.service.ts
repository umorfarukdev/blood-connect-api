import SSLCommerzPayment from "sslcommerz-lts";
import { randomUUID } from "crypto";
import { db } from "../../config/db.ts";
import { AppError } from "../../lib/app-error.ts";
import type { CreatePaymentInput, InitPaymentInput, PaymentSuccessPayload } from "./payment.validation.ts";
import type { PaymentDocument, PaymentResponse } from "./payment.types.ts";

/*
 * Payments service.
 *
 * Owns DB operations and SSLCommerz integration. Routes/controllers stay thin.
 * Secrets stay in env only; logs avoid credentials.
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
 * Saves a payment record. The status is always "unpaid" here - only the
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

/** Saves an unpaid payment record created during SSLCommerz init. */
export async function createInitPayment(input: {
  userId: string;
  userName: string;
  amount: number;
  tranId: string;
}): Promise<PaymentResponse> {
  const now = new Date();
  const doc: PaymentDocument = {
    userId: input.userId,
    userName: input.userName,
    amount: input.amount,
    currency: "BDT",
    provider: "sslcommerz",
    status: "unpaid",
    tranId: input.tranId,
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection().insertOne(doc);
  return toResponse({ ...doc, _id: result.insertedId });
}

/** Returns paid funding/payment records for the funding page (newest first). */
export async function getPayments(): Promise<PaymentResponse[]> {
  const docs = await collection().find({ status: "paid" }).sort({ createdAt: -1 }).toArray();
  return docs.map(toResponse);
}

/** Updates a payment status by transaction id (used by SSLCommerz callbacks). */
export async function updatePaymentStatusByTranId(
  tranId: string,
  status: "paid" | "failed" | "unpaid",
): Promise<void> {
  if (!tranId) return;
  await collection().updateOne(
    { tranId },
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

  console.log("[payment/init] SSLCommerz response:", apiResponse);
  console.log("[payment/init] GatewayPageURL:", gatewayUrl);

  if (typeof gatewayUrl !== "string" || !gatewayUrl) {
    throw new AppError(502, "Payment gateway did not return a checkout URL.");
  }

  return { tranId, gatewayUrl, raw: apiResponse };
}

/** Validates SSLCommerz success callback and marks payment paid when valid. */
export async function verifySslCommerzSuccess(
  payload: PaymentSuccessPayload,
): Promise<{ isValid: boolean; tranId: string }> {
  const validationRes = await (
    getSSLCommerzInstance() as unknown as {
      validate: (data: { val_id: string }) => Promise<{ status?: string }>;
    }
  ).validate({ val_id: payload.valId });

  console.log("[payment/success] validation response:", validationRes);

  const isValid = validationRes.status === "VALID" || validationRes.status === "VALIDATED";
  if (isValid) {
    await updatePaymentStatusByTranId(payload.tranId, "paid");
  }

  return { isValid, tranId: payload.tranId };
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
