import { Router } from "express";
import { updateProfileHandler } from "./profile.controller.ts";
import verifyAuth from "../../middlewares/require-auth.ts";

const router = Router();

// PATCH /api/v1/profile - Update the authenticated user's profile
// Fields: name, bloodGroup, district, upazila
// Email is permanently read-only and cannot be modified via this route
// Auth middleware verifies the user from JWT/Better Auth session
router.patch("/", verifyAuth, updateProfileHandler);

export default router;