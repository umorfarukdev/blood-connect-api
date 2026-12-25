/// <reference path="../../types/sslcommerz-lts.d.ts" />
import SSLCommerzPayment from "sslcommerz-lts";
/** Gateways the funding checkout UI can pick. */
export const PAYMENT_PROVIDERS = ["sslcommerz", "stripe"];
/**
 * Lifecycle: a record is created as "pending" (legacy records created
 * before this may still say "unpaid"); only the gateway-verified callback
 * or IPN (never the client) may later move it to "paid". Failure/cancel
 * callbacks may set "failed"/"cancelled" but can never overwrite "paid".
 */
export const PAYMENT_STATUSES = ["pending", "unpaid", "paid", "failed", "cancelled"];
