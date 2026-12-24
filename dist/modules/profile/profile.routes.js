import { Router } from "express";
import { getMyProfileHandler, updateProfileHandler } from "./profile.controller.js";
import { requireActiveUser, requireAuth } from "../../middlewares/require-auth.js";
const router = Router();
router.get("/me", requireAuth, getMyProfileHandler);
router.patch("/", requireAuth, requireActiveUser, updateProfileHandler);
export default router;
