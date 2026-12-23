import { Router } from "express";
import SSLCommerzPayment from "sslcommerz-lts";
import "dotenv/config";
import { createPaymentHandler } from "./payment.controller.ts";
import { randomUUID } from "crypto";

const paymentsRouter = Router();

// TODO(JWT): attach verifyAuth before these handlers once real payment
// logic lands (initiation must run as the authenticated user). They are
// intentionally open while they only return 501.

// Save a funding contribution. The server always stores it as "unpaid" —
// the status field in the body (if any) is ignored. Not wired to the
// frontend yet; the funding page still uses mock data until then.
paymentsRouter.post("/", createPaymentHandler);

// Specific paths are declared before "/:id" so they are not parsed as an id.
paymentsRouter.post("/init", (req, res) => {
  console.log("[payment/init] received body:", req.body);

  const body = (req.body ?? {}) as {
    amount?: unknown;
    currency?: unknown;
    organizationName?: unknown;
    userId?: unknown;
    name?: unknown;
    email?: unknown;
  };

  const amount = Number(body.amount);
  const totalAmount = Number.isFinite(amount) && amount > 0 ? amount : 100;
  const currency = typeof body.currency === "string" && body.currency.trim() ? body.currency.trim() : "BDT";
  const customerName = typeof body.name === "string" && body.name.trim() ? body.name.trim() : "Customer Name";
  const customerEmail =
    typeof body.email === "string" && body.email.trim() ? body.email.trim() : "customer@example.com";
  const productName =
    typeof body.organizationName === "string" && body.organizationName.trim()
      ? body.organizationName.trim()
      : "BloodConnect Funding";

  const data = {
    total_amount: totalAmount,
    currency,
    tran_id: `txn_${randomUUID()}`, // use unique tran_id for each api call
    success_url: "http://localhost:3000/payment/success",
    fail_url: "http://localhost:3000/payment/failure",
    cancel_url: "http://localhost:3000/payment/cancel",
    ipn_url: "http://localhost:3000/ipn",
    shipping_method: "Courier",
    product_name: productName,
    product_category: "Donation",
    product_profile: "general",
    cus_name: customerName,
    cus_email: customerEmail,
    cus_add1: "Dhaka",
    cus_add2: "Dhaka",
    cus_city: "Dhaka",
    cus_state: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    cus_phone: "01711111111",
    cus_fax: "01711111111",
    ship_name: customerName,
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

  const sslcz = new SSLCommerzPayment(
    process.env.SSLCOMMERZ_STORE_ID,
    process.env.SSLCOMMERZ_STORE_PASS,
    process.env.SSLCOMMERZ_STORE_IS_LIVE === "true",
  );

  sslcz
    .init(data)
    .then((apiResponse) => {
      // Redirect the user to payment gateway
      const gatewayPageURL = apiResponse.GatewayPageURL;
      console.log("[payment/init] SSLCommerz response:", apiResponse);
      console.log("[payment/init] GatewayPageURL:", gatewayPageURL);
      res.send({ success: true, url: gatewayPageURL, res: apiResponse });
    })
    .catch((error) => {
      console.error("[payment/init] SSLCommerz init error:", error);
      res.status(500).send({
        success: false,
        message: "SSLCommerz init failed",
        error: error instanceof Error ? error.message : String(error),
      });
    });
});

export default paymentsRouter;
