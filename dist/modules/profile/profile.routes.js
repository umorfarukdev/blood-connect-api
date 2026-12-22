import { Router } from "express";
import { updateProfileHandler } from "./profile.controller.js";
import { verifyAuth } from "../../middlewares/require-auth.js";
const router = Router();
router.patch("/", verifyAuth, updateProfileHandler);
export default router;
