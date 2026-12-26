import { asyncHandler } from "../../middlewares/async-handler.js";
import { AppError } from "../../lib/app-error.js";
import { updateUserStatus } from "./user.service.js";
export const updateUserStatusHandler = asyncHandler(async (req, res) => {
    const actor = req.authUser;
    if (!actor) {
        throw new AppError(401, "Authentication required. Please sign in.");
    }
    const userId = typeof req.params.id === "string" ? req.params.id : "";
    const body = (typeof req.body === "object" && req.body !== null ? req.body : {});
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
