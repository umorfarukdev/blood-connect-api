import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";
import { AppError } from "../../lib/app-error.ts";
import { asyncHandler } from "../../middlewares/async-handler.ts";

const ALLOWED_BLOOD_GROUPS = new Set(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]);

function readString(value: unknown, field: string, maxLength: number): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new AppError(400, `${field} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new AppError(400, `${field} cannot be empty.`);
  }
  if (trimmed.length > maxLength) {
    throw new AppError(400, `${field} must be at most ${maxLength} characters.`);
  }
  return trimmed;
}

function safeUser(user: Record<string, unknown>) {
  // Never expose passwords or sensitive auth data.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password, ...rest } = user;
  return rest;
}

export const getMyProfileHandler = asyncHandler(async (req: Request, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) {
    throw new AppError(401, "Authentication required. Please sign in.");
  }

  const user = await db.collection("user").findOne(
    { _id: new ObjectId(authUser.id) },
    {
      projection: {
        password: 0,
      },
    },
  );

  if (!user) {
    throw new AppError(404, "User profile not found.");
  }

  res.status(200).json({
    success: true,
    data: safeUser(user as unknown as Record<string, unknown>),
  });
});

export const updateProfileHandler = asyncHandler(async (req: Request, res: Response) => {
  const authUser = req.authUser;
  if (!authUser) {
    throw new AppError(401, "Authentication required. Please sign in.");
  }

  // Never trust a user ID supplied by the frontend; use the verified session identity.
  const body = (typeof req.body === "object" && req.body !== null ? req.body : {}) as Record<string, unknown>;

  // Reject attempts to change protected fields.
  const protectedFields = ["email", "role", "status", "banned", "banReason", "banExpires", "userId", "_id", "password", "emailVerified"];
  for (const field of protectedFields) {
    if (field in body) {
      throw new AppError(400, `${field} cannot be changed from profile settings.`);
    }
  }

  const update: Record<string, unknown> = {};

  const name = readString(body.name, "name", 100);
  if (name !== undefined) update.name = name;

  if (body.bloodGroup !== undefined) {
    if (typeof body.bloodGroup !== "string" || !ALLOWED_BLOOD_GROUPS.has(body.bloodGroup)) {
      throw new AppError(400, "bloodGroup must be a valid blood group.");
    }
    update.bloodGroup = body.bloodGroup;
  }

  const district = readString(body.district, "district", 100);
  if (district !== undefined) update.district = district;

  const upazila = readString(body.upazila, "upazila", 100);
  if (upazila !== undefined) update.upazila = upazila;

  if (body.image !== undefined) {
    if (typeof body.image !== "string") {
      throw new AppError(400, "image must be a string URL.");
    }
    const image = body.image.trim();
    if (!image) {
      throw new AppError(400, "image cannot be empty.");
    }
    if (image.length > 500) {
      throw new AppError(400, "image URL is too long.");
    }
    if (!/^https?:\/\/.+/i.test(image)) {
      throw new AppError(400, "image must be a valid URL.");
    }
    update.image = image;
  }

  if (Object.keys(update).length === 0) {
    throw new AppError(400, "No valid fields provided for update.");
  }

  update.updatedAt = new Date();

  const result = await db.collection("user").updateOne(
    { _id: new ObjectId(authUser.id) },
    { $set: update },
  );

  if (!result.matchedCount) {
    throw new AppError(404, "User profile not found.");
  }

  const user = await db.collection("user").findOne(
    { _id: new ObjectId(authUser.id) },
    { projection: { password: 0 } },
  );

  res.status(200).json({
    success: true,
    message: "Profile updated successfully.",
    data: safeUser((user ?? {}) as unknown as Record<string, unknown>),
  });
});
