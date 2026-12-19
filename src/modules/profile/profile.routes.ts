import { Router } from "express";
import { updateProfileHandler } from "./profile.controller.ts";

const router = Router();

// PATCH /api/v1/profile - Update the authenticated user's profile
// Fields: name, bloodGroup, district, upazila
// Email is permanently read-only and cannot be modified via this route
router.patch("/", updateProfileHandler);

export default router;