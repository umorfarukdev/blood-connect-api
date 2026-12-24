import { Router } from "express";
import {
  createDonationRequestHandler,
  deleteDonationRequestHandler,
  getDonationRequestByIdHandler,
  getDonationRequestsHandler,
  getDonationRequestStatsHandler,
  getMyDonationRequestsHandler,
  updateDonationRequestHandler,
} from "./donation-request.controller.ts";
import { requireActiveUser, requireAuth } from "../../middlewares/require-auth.ts";

const router = Router();

router.post("/", requireAuth, requireActiveUser, createDonationRequestHandler);
router.get("/", getDonationRequestsHandler);
// "stats" and "my-requests" must be declared before "/:id" so they are not parsed as an id.
router.get("/stats", requireAuth, getDonationRequestStatsHandler);
router.get("/my-requests", requireAuth, getMyDonationRequestsHandler);
router.get("/:id", getDonationRequestByIdHandler);
router.patch("/:id", requireAuth, requireActiveUser, updateDonationRequestHandler);
router.delete("/:id", requireAuth, requireActiveUser, deleteDonationRequestHandler);

export default router;
