import { Router } from "express";
import {
  createDonationRequestHandler,
  deleteDonationRequestHandler,
  getDonationRequestByIdHandler,
  getDonationRequestsHandler,
  getMyDonationRequestsHandler,
  updateDonationRequestHandler,
} from "./donation-request.controller.ts";

const router = Router();

// TODO(JWT): JWT is not implemented yet. When it is ready, create the auth
// middleware (e.g. src/middlewares/require-auth.ts) and attach it before the
// protected handlers below, e.g.:
//   router.post("/", requireAuth, createDonationRequestHandler);
// Until then these routes are intentionally unauthenticated.

router.post("/", createDonationRequestHandler);
router.get("/", getDonationRequestsHandler);
// "my-requests" must be declared before "/:id" so it is not parsed as an id.
router.get("/my-requests", getMyDonationRequestsHandler);
router.get("/:id", getDonationRequestByIdHandler);
router.patch("/:id", updateDonationRequestHandler);
router.delete("/:id", deleteDonationRequestHandler);

export default router;
