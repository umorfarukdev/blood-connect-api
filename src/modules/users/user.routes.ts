import { Router } from "express";
import { requireActiveUser, requireAuth, requireRole } from "../../middlewares/require-auth.ts";
import { updateUserStatusHandler } from "./user.controller.ts";

const router = Router();

// Admin-only: block/unblock a user (read-only access restriction is enforced elsewhere).
router.patch("/:id/status", requireAuth, requireActiveUser, requireRole("admin"), updateUserStatusHandler);

export default router;
