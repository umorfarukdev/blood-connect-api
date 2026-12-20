import { Router } from "express";
import { updateProfileHandler } from "./profile.controller.ts";
import { verifyAuth } from "../../middlewares/require-auth.ts";


const router = Router();

router.patch("/", verifyAuth, updateProfileHandler);

export default router;