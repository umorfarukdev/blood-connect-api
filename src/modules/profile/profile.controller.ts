import type { Request, Response } from "express";
import { db } from "../../config/db.ts";

/**
 * PATCH /api/v1/profile
 * Update the authenticated user's profile fields.
 * Only name, bloodGroup, district, and upazila can be updated.
 * Email is permanently read-only and will be ignored if sent.
 *
 * The request body should include:
 *   - userId: the Better Auth user ID (string)
 *   - name: optional string
 *   - bloodGroup: optional string (one of A+, A-, B+, B-, AB+, AB-, O+, O-)
 *   - district: optional string
 *   - upazila: optional string
 */
export async function updateProfileHandler(req: Request, res: Response) {
  try {
    const { userId, name, bloodGroup, district, upazila } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User ID is required.",
      });
    }

    // Build the update object, excluding email (permanently read-only)
    const update: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (name !== undefined && name.trim()) update.name = name.trim();
    if (bloodGroup && bloodGroup.trim()) update.bloodGroup = bloodGroup.trim();
    if (district && district.trim()) update.district = district.trim();
    if (upazila && upazila.trim()) update.upazila = upazila.trim();

    // Update the user's profile in MongoDB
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