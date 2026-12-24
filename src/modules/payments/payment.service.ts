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
