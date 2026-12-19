import type { Request, Response } from "express";
import { db } from "../../config/db.ts";
import { verifyAuth } from "../../middlewares/require-auth.ts";

/**
 * PATCH /api/v1/profile
 * Update the authenticated user's profile fields.
 * Only name, bloodGroup, district, and upazila can be updated.
 * Email is permanently read-only and will be ignored if sent.
 *
 * The authenticated user's ID is derived from the verified JWT/Better Auth session,
 * NOT from the request body. This ensures a user can only update their own profile.
 *
 * Request body fields (optional):
 *   - name: optional string
 *   - bloodGroup: optional string (one of A+, A-, B+, B-, AB+, AB-, O+, O-)
 *   - district: optional string
 *   - upazila: optional string
 */
export async function updateProfileHandler(req: Request, res: Response) {
  try {
    // Use the verified user ID from the auth middleware, not from the client
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: No authenticated user found.",
      });
    }

    // Determine the name, bloodGroup, district, and upazila from the request body
    const name = req.body.name;
    const bloodGroup = req.body.bloodGroup;
    const district = req.body.district;
    const upazila = req.body.upazila;

    // Build the update object, excluding email (permanently read-only)
    const update: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (name !== undefined && name.trim()) update.name = name.trim();
    if (bloodGroup && bloodGroup.trim()) update.bloodGroup = bloodGroup.trim();
    if (district && district.trim()) update.district = district.trim();
    if (upazila && upazila.trim()) update.upazila = upazila.trim();

    // Update the authenticated user's profile in MongoDB
    // The query uses the verified userId (from JWT), not client-supplied userId
    const result = await db.collection("users").updateOne(
      { _id: userId },
      { $set: update },
      { upsert: false }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "User profile not found.",
      });
    }

    // Fetch the updated user document
    const user = await db.collection("users").findOne({ _id: userId });

    return res.status(200).json({
      success: true,
      data: user,
      message: "Profile updated successfully.",
    });
  } catch (err) {
    console.error("Profile update error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to update profile. Please try again.",
    });
  }
}