import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";
import { AppError } from "../../lib/app-error.ts";

type UserStatus = "active" | "blocked";

type UserDoc = {
  _id?: ObjectId | string;
  name?: string;
  email?: string;
  role?: string;
  status?: string;
  banned?: boolean;
  banExpires?: Date | string | null;
};

function parseRoles(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => parseRoles(entry));
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean);
}

function isActiveAdmin(record: UserDoc): boolean {
  if (!parseRoles(record.role).includes("admin")) return false;
  const status = typeof record.status === "string" ? record.status.trim().toLowerCase() : "active";
  if (status === "blocked") return false;
  if (record.banned === true) {
    const expires = record.banExpires;
    const expiresAt =
      expires instanceof Date ? expires.getTime() : typeof expires === "string" ? Date.parse(expires) : NaN;
    if (!Number.isNaN(expiresAt) && expiresAt <= Date.now()) return true;
    return false;
  }
  return true;
}

export async function updateUserStatus(input: {
  actorId: string;
  targetUserId: string;
  status: UserStatus;
}): Promise<{ id: string; name: string; email: string; status: UserStatus }> {
  if (!ObjectId.isValid(input.targetUserId)) {
    throw new AppError(400, "Invalid user id.");
  }

  if (input.actorId === input.targetUserId && input.status === "blocked") {
    throw new AppError(400, "You cannot block your own account.");
  }

  const users = db.collection<UserDoc>("user");
  const target = await users.findOne({ _id: new ObjectId(input.targetUserId) });
  if (!target) {
    throw new AppError(404, "User not found.");
  }

  // Keep at least one active admin.
  if (isActiveAdmin(target) && input.status === "blocked") {
    const allAdmins = await users.find({ role: { $regex: /(^|,)admin(,|$)/i } }).toArray();
    const activeAdmins = allAdmins.filter((u) => isActiveAdmin(u));
    if (activeAdmins.length <= 1) {
      throw new AppError(403, "Cannot block the last active administrator. Promote another user to admin first.");
    }
  }

  await users.updateOne(
    { _id: new ObjectId(input.targetUserId) },
    {
      $set: {
        status: input.status,
        // Do NOT set Better Auth `banned=true` here: Better Auth blocks login for
        // banned users, but blocked users must still be able to sign in (read-only).
        // App-level status in MongoDB is the source of truth for read-only access.
        banned: false,
        banReason: null,
        banExpires: null,
        updatedAt: new Date(),
      },
    },
  );

  return {
    id: input.targetUserId,
    name: typeof target.name === "string" ? target.name : "",
    email: typeof target.email === "string" ? target.email : "",
    status: input.status,
  };
}
