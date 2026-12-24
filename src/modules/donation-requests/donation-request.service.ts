import { ObjectId, type Filter } from "mongodb";
import { db } from "../../config/db.ts";
import { AppError } from "../../lib/app-error.ts";
import { escapeRegExp } from "../../lib/escape-regexp.ts";
import type {
  CreateDonationRequestInput,
  DonationRequestListQuery,
  MyDonationRequestsQuery,
  UpdateDonationRequestInput,
} from "./donation-request.validation.ts";
import type {
  DonationRequestDocument,
  DonationRequestListResult,
  DonationRequestResponse,
} from "./donation-request.types.ts";

// Reuses the existing MongoDB connection from config/db.ts (no new client).
function collection() {
  return db.collection<DonationRequestDocument>("donationRequests");
}

function toResponse(doc: DonationRequestDocument): DonationRequestResponse {
  return {
    _id: doc._id?.toString() ?? "",
    requesterId: doc.requesterId.toString(),
    requesterName: doc.requesterName,
    requesterEmail: doc.requesterEmail,
    recipientName: doc.recipientName,
    bloodGroup: doc.bloodGroup,
    district: doc.district,
    upazila: doc.upazila,
    hospitalName: doc.hospitalName,
    fullAddress: doc.fullAddress,
    donationDate: doc.donationDate,
    donationTime: doc.donationTime,
    requestMessage: doc.requestMessage,
    status: doc.status,
    ...(doc.donorName ? { donorName: doc.donorName } : {}),
    ...(doc.donorEmail ? { donorEmail: doc.donorEmail } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function findWithPagination(
  filter: Filter<DonationRequestDocument>,
  page: number,
  limit: number,
): Promise<DonationRequestListResult> {
  const total = await collection().countDocuments(filter);
  const docs = await collection()
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return {
    items: docs.map(toResponse),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

export async function createDonationRequest(
  input: CreateDonationRequestInput,
  role?: string,
): Promise<DonationRequestResponse> {
  // Role-based access control (role comes from the validated query, pre-JWT):
  // volunteers manage status only and can never create donation requests.
  if (role === "volunteer") {
    throw new AppError(403, "Volunteers cannot create donation requests.");
  }

  const now = new Date();
  // Status is always set by the server here; any client-sent status is ignored.
  const doc: DonationRequestDocument = {
    ...input,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection().insertOne(doc);
  return toResponse({ ...doc, _id: result.insertedId });
}

export async function getDonationRequests(
  query: DonationRequestListQuery,
): Promise<DonationRequestListResult> {
  const filter: Filter<DonationRequestDocument> = {};
  if (query.status !== undefined) filter.status = query.status;
  if (query.bloodGroup !== undefined) filter.bloodGroup = query.bloodGroup;
  // District/upazila are stored as plain names; match case-insensitively so
  // older free-text values (eg. "dhaka") still filter correctly — the same
  // behaviour the public donor search already uses.
  if (query.district !== undefined) {
    filter.district = {
      $regex: `^${escapeRegExp(query.district)}$`,
      $options: "i",
    };
  }
  if (query.upazila !== undefined) {
    filter.upazila = {
      $regex: `^${escapeRegExp(query.upazila)}$`,
      $options: "i",
    };
  }

  return findWithPagination(filter, query.page, query.limit);
}

export async function getDonationRequestById(
  id: ObjectId,
): Promise<DonationRequestResponse> {
  const doc = await collection().findOne({ _id: id });
  if (!doc) {
    throw new AppError(404, "Donation request not found.");
  }
  return toResponse(doc);
}

export async function getMyDonationRequests(
  query: MyDonationRequestsQuery,
): Promise<DonationRequestListResult> {
  // Identity comes from the verified Better Auth session.
  if (!query.requesterId || !ObjectId.isValid(query.requesterId)) {
    throw new AppError(401, "Authenticated user id is invalid.");
  }
  const filter: Filter<DonationRequestDocument> = {
    requesterId: new ObjectId(query.requesterId),
  };
  return findWithPagination(filter, query.page, query.limit);
}

type AuthUserLike = {
  id: string;
  role: "admin" | "volunteer" | "donor";
  status: "active" | "blocked";
  name: string;
  email: string;
};

export async function updateDonationRequest(
  id: ObjectId,
  patch: UpdateDonationRequestInput,
  authUser: AuthUserLike,
): Promise<DonationRequestResponse> {
  const existing = await collection().findOne({ _id: id });
  if (!existing) {
    throw new AppError(404, "Donation request not found.");
  }

  const isAdmin = authUser.role === "admin";
  const isVolunteer = authUser.role === "volunteer";
  const isOwner = existing.requesterId.toString() === authUser.id;
  const isConfirming = patch.status === "inprogress" && existing.status === "pending";

  // Volunteers can only update donation status (and when confirming pending, donor info is recorded).
  if (isVolunteer) {
    const allowedKeys = isConfirming
      ? ["status", "donorName", "donorEmail"]
      : ["status"];
    const disallowed = Object.keys(patch).filter((key) => !allowedKeys.includes(key));
    if (disallowed.length > 0) {
      throw new AppError(403, "Volunteers can only update the donation status.");
    }
  } else if (!isAdmin) {
    // Donors: may only modify their own request, or confirm a pending request.
    if (!isOwner) {
      if (!isConfirming) {
        throw new AppError(403, "You can only modify your own donation request.");
      }
      // Donor confirming someone else's pending request: only allow status + donor identity.
      const confirmKeys = ["status", "donorName", "donorEmail"];
      const disallowed = Object.keys(patch).filter((key) => !confirmKeys.includes(key));
      if (disallowed.length > 0) {
        throw new AppError(403, "You can only confirm this donation request.");
      }
    }
  }

  // Completed/canceled requests are final (admins may still act on them).
  if (!isAdmin && (existing.status === "done" || existing.status === "canceled")) {
    throw new AppError(400, "Completed or canceled requests cannot be changed.");
  }

  // Validate status transitions when status is being changed.
  if (patch.status && patch.status !== existing.status) {
    const from = existing.status;
    const to = patch.status;
    const allowed =
      (from === "pending" && (to === "inprogress" || to === "canceled")) ||
      (from === "inprogress" && (to === "done" || to === "canceled"));
    if (!allowed) {
      throw new AppError(400, `Cannot change status from ${from} to ${to}.`);
    }
  }

  const nextPatch: UpdateDonationRequestInput = { ...patch };
  // When confirming a donation, record the authenticated donor identity from the server.
  if (isConfirming && !isAdmin) {
    nextPatch.donorName = authUser.name || nextPatch.donorName;
    nextPatch.donorEmail = authUser.email || nextPatch.donorEmail;
  }

  const updated = await collection().findOneAndUpdate(
    { _id: id },
    { $set: { ...nextPatch, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw new AppError(404, "Donation request not found.");
  }
  return toResponse(updated);
}

export async function deleteDonationRequest(
  id: ObjectId,
  authUser: AuthUserLike,
): Promise<DonationRequestResponse> {
  const existing = await collection().findOne({ _id: id });
  if (!existing) {
    throw new AppError(404, "Donation request not found.");
  }

  if (authUser.role === "volunteer") {
    throw new AppError(403, "Volunteers cannot delete donation requests.");
  }

  if (authUser.role !== "admin") {
    if (existing.requesterId.toString() !== authUser.id) {
      throw new AppError(403, "You can only delete your own donation request.");
    }
  }

  const deleted = await collection().findOneAndDelete({ _id: id });
  if (!deleted) {
    throw new AppError(404, "Donation request not found.");
  }
  return toResponse(deleted);
}
export type StatsPeriod = "daily" | "weekly" | "monthly";

export interface DonationRequestStats {
  period: StatsPeriod;
  total: number;
  byStatus: { pending: number; inprogress: number; done: number; canceled: number };
  series: Array<{ label: string; total: number; pending: number; inprogress: number; done: number; canceled: number }>;
}

function periodStart(period: StatsPeriod): Date {
  const now = new Date();
  const start = new Date(now);
  if (period === "daily") {
    start.setUTCDate(now.getUTCDate() - 6);
    start.setUTCHours(0, 0, 0, 0);
  } else if (period === "weekly") {
    start.setUTCDate(now.getUTCDate() - 7 * 7);
    start.setUTCHours(0, 0, 0, 0);
  } else {
    start.setUTCMonth(now.getUTCMonth() - 5, 1);
    start.setUTCHours(0, 0, 0, 0);
  }
  return start;
}

function bucketKey(date: Date, period: StatsPeriod): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  if (period === "monthly") return `${y}-${m}`;
  return `${y}-${m}-${d}`;
}

function bucketLabel(key: string, period: StatsPeriod): string {
  if (period === "monthly") {
    const [y, m] = key.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
  }
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function buildBuckets(period: StatsPeriod): string[] {
  const keys: string[] = [];
  const now = new Date();
  if (period === "daily") {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      d.setUTCDate(d.getUTCDate() - i);
      keys.push(bucketKey(d, period));
    }
  } else if (period === "weekly") {
    for (let i = 7; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const day = d.getUTCDay();
      const diffToMonday = (day + 6) % 7;
      d.setUTCDate(d.getUTCDate() - diffToMonday - i * 7);
      keys.push(bucketKey(d, period));
    }
  } else {
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      keys.push(bucketKey(d, period));
    }
  }
  return keys;
}

export async function getDonationRequestStats(period: StatsPeriod): Promise<DonationRequestStats> {
  const start = periodStart(period);
  const docs = await collection()
    .find({ createdAt: { $gte: start } }, { projection: { status: 1, createdAt: 1 } })
    .toArray();

  const allDocs = await collection().find({}, { projection: { status: 1 } }).toArray();
  const byStatus = { pending: 0, inprogress: 0, done: 0, canceled: 0 };
  for (const doc of allDocs) {
    const s = doc.status;
    if (s === "pending" || s === "inprogress" || s === "done" || s === "canceled") byStatus[s] += 1;
  }

  const buckets = buildBuckets(period);
  const map = new Map<string, { total: number; pending: number; inprogress: number; done: number; canceled: number }>();
  for (const k of buckets) map.set(k, { total: 0, pending: 0, inprogress: 0, done: 0, canceled: 0 });

  for (const doc of docs) {
    const createdAt = doc.createdAt instanceof Date ? doc.createdAt : new Date(String(doc.createdAt));
    let key: string;
    if (period === "weekly") {
      const d = new Date(Date.UTC(createdAt.getUTCFullYear(), createdAt.getUTCMonth(), createdAt.getUTCDate()));
      const day = d.getUTCDay();
      const diffToMonday = (day + 6) % 7;
      d.setUTCDate(d.getUTCDate() - diffToMonday);
      key = bucketKey(d, period);
    } else {
      key = bucketKey(createdAt, period);
    }
    const entry = map.get(key);
    if (!entry) continue;
    entry.total += 1;
    const s = doc.status;
    if (s === "pending" || s === "inprogress" || s === "done" || s === "canceled") entry[s] += 1;
  }

  const series = buckets.map((key) => ({
    label: bucketLabel(key, period),
    ...(map.get(key) ?? { total: 0, pending: 0, inprogress: 0, done: 0, canceled: 0 }),
  }));

  return { period, total: allDocs.length, byStatus, series };
}
