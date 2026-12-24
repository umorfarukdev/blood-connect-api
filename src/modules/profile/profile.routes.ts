import { Router } from "express";
import { getMyProfileHandler, updateProfileHandler } from "./profile.controller.ts";
import { requireActiveUser, requireAuth } from "../../middlewares/require-auth.ts";

const router = Router();

router.get("/me", requireAuth, getMyProfileHandler);
router.patch("/", requireAuth, requireActiveUser, updateProfileHandler);

export default router;
