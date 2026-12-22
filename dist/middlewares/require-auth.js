import { ObjectId } from "mongodb";
export function verifyAuth(req, res, next) {
    const { userId } = req.body;
    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Unauthenticated",
        });
    }
    if (!ObjectId.isValid(userId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid user ID.",
        });
    }
    req.userId = userId;
    next();
}
