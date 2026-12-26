import type { Request, Response } from "express";
import { asyncHandler } from "../../middlewares/async-handler.ts";
import { AppError } from "../../lib/app-error.ts";
import { updateUserStatus } from "./user.service.ts";

export const updateUserStatusHandler = asyncHandler(async (req: Request, res: Response) => {
  const actor = req.authUser;
  if (!actor) {
    throw new AppError(401, "Authentication required. Please sign in.");
  }

  const userId = typeof req.params.id === "string" ? req.params.id : "";
  const body = (typeof req.body === "object" && req.body !== null ? req.body : {}) as Record<string, unknown>;
  const status = body.status;

  if (status !== "active" && status !== "blocked") {
    throw new AppError(400, "status must be 'active' or 'blocked'.");
  }

  const data = await updateUserStatus({
    actorId: actor.id,
    targetUserId: userId,
    status,
  });

  res.status(200).json({
    success: true,
    message: status === "blocked" ? "User has been blocked." : "User has been unblocked.",
    data,
  });
});
