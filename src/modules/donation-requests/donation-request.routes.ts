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
import { requireActiveUser, requireAuth, optionalAuth, requireRole } from "../../middlewares/require-auth.ts";

const router = Router();

// Donors and volunteers (and admins) may create their own requests. Blocked users
// are rejected by requireActiveUser; the service also binds identity from JWT.
router.post("/", requireAuth, requireActiveUser, requireRole("admin", "donor", "volunteer"), createDonationRequestHandler);
// Public route: anonymous callers see only the pending list (enforced in the
// controller); a valid Bearer JWT (optionalAuth) unlocks every status.
router.get("/", optionalAuth, getDonationRequestsHandler);
// "stats" and "my-requests" must be declared before "/:id" so they are not parsed as an id.
router.get("/stats", requireAuth, requireRole("admin", "volunteer"), getDonationRequestStatsHandler);
router.get("/my-requests", requireAuth, getMyDonationRequestsHandler);
router.get("/:id", requireAuth, getDonationRequestByIdHandler);
router.patch("/:id", requireAuth, requireActiveUser, updateDonationRequestHandler);
router.delete("/:id", requireAuth, requireActiveUser, deleteDonationRequestHandler);

export default router;
