import { Router } from "express";
import SSLCommerzPayment from "sslcommerz-lts";
import "dotenv/config";
import { createPaymentHandler } from "./payment.controller.ts";

const paymentsRouter = Router();

// TODO(JWT): attach verifyAuth before these handlers once real payment
// logic lands (initiation must run as the authenticated user). They are
// intentionally open while they only return 501.

// Save a funding contribution. The server always stores it as "unpaid" —
// the status field in the body (if any) is ignored. Not wired to the
// frontend yet; the funding page still uses mock data until then.
paymentsRouter.post("/", createPaymentHandler);

// Specific paths are declared before "/:id" so they are not parsed as an id.
paymentsRouter.get("/init", (req, res) => {
  const data = {
    total_amount: 100,
    currency: "BDT",
    tran_id: "REF123", // use unique tran_id for each api call
    success_url: "http://localhost:3030/success",
    fail_url: "http://localhost:3030/fail",
    cancel_url: "http://localhost:3030/cancel",
    ipn_url: "http://localhost:3030/ipn",
    shipping_method: "Courier",
    product_name: "Computer.",
    product_category: "Electronic",
    product_profile: "general",
    cus_name: "Customer Name",
    cus_email: "customer@example.com",
    cus_add1: "Dhaka",
    cus_add2: "Dhaka",
    cus_city: "Dhaka",
    cus_state: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    cus_phone: "01711111111",
    cus_fax: "01711111111",
    ship_name: "Customer Name",
    ship_add1: "Dhaka",
    ship_add2: "Dhaka",
    ship_city: "Dhaka",
    ship_state: "Dhaka",
    ship_postcode: 1000,
    ship_country: "Bangladesh",
  };
  const sslcz = new SSLCommerzPayment(
    process.env.SSLCOMMERZ_STORE_ID,
    process.env.SSLCOMMERZ_STORE_PASS,
    process.env.SSLCOMMERZ_STORE_IS_LIVE === "true",
  );

  sslcz.init(data).then((apiResponse) => {
    // Redirect the user to payment gateway
    const gatewayPageURL = apiResponse.GatewayPageURL;
    res.send({ success: true, url: gatewayPageURL, res: apiResponse });
    console.log("Redirecting to: ", gatewayPageURL);
  });
});

export default paymentsRouter;
