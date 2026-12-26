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

type AuthUserLike = {
  id: string;
  role: "admin" | "volunteer" | "donor";
  status: "active" | "blocked";
  name: string;
  email: string;
};

type Viewer = AuthUserLike | undefined;

function isPrivilegedViewer(viewer: Viewer): boolean {
  return viewer?.role === "admin" || viewer?.role === "volunteer";
}

function canViewPrivateFields(doc: DonationRequestDocument, viewer: Viewer): boolean {
  if (!viewer) return false;
  if (isPrivilegedViewer(viewer)) return true;
  const viewerId = viewer.id;
  if (doc.requesterId.toString() === viewerId) return true;
  if (
    typeof doc.donorEmail === "string" &&
    doc.donorEmail.trim().toLowerCase() === viewer.email.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

/** Full response for authorized viewers (owner / assigned donor / admin / volunteer). */
function toPrivateResponse(doc: DonationRequestDocument): DonationRequestResponse {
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

/**
 * Public-safe response: no requester/donor email and no private user IDs.
 * Used for unauthenticated listing so public callers cannot harvest PII.
 */
function toPublicResponse(doc: DonationRequestDocument): DonationRequestResponse {
  return {
    _id: doc._id?.toString() ?? "",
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
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toResponse(doc: DonationRequestDocument, viewer?: Viewer): DonationRequestResponse {
  return canViewPrivateFields(doc, viewer) ? toPrivateResponse(doc) : toPublicResponse(doc);
}

async function findWithPagination(
  filter: Filter<DonationRequestDocument>,
  page: number,
  limit: number,
  viewer?: Viewer,
): Promise<DonationRequestListResult> {
  const total = await collection().countDocuments(filter);
  const docs = await collection()
    .find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return {
    items: docs.map((doc) => toResponse(doc, viewer)),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

export async function createDonationRequest(
  input: CreateDonationRequestInput,
  authUser: AuthUserLike,
): Promise<DonationRequestResponse> {
  // Role/identity come from the verified JWT (loaded from MongoDB) — never from
  // client input. Donors, volunteers, and admins may create their own requests.
  // Blocked users are rejected by middleware; this is defense-in-depth.
  if (authUser.status === "blocked") {
    throw new AppError(403, "Your account is blocked. You cannot perform this action.");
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
  return toPrivateResponse({ ...doc, _id: result.insertedId });
}

export async function getDonationRequests(
  query: DonationRequestListQuery,
  viewer?: Viewer,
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

  return findWithPagination(filter, query.page, query.limit, viewer);
}

export async function getDonationRequestById(
  id: ObjectId,
  viewer: AuthUserLike,
): Promise<DonationRequestResponse> {
  const doc = await collection().findOne({ _id: id });
  if (!doc) {
    throw new AppError(404, "Donation request not found.");
  }

  // Owners/privileged/assigned donors get full details.
  if (canViewPrivateFields(doc, viewer)) {
    return toPrivateResponse(doc);
  }

  // Authenticated active donors may view pending requests so they can confirm.
  // Return public-safe fields only (no requester email/IDs or donor contact).
  if (viewer.status === "active" && doc.status === "pending") {
    return toPublicResponse(doc);
  }

  throw new AppError(403, "You do not have permission to view this donation request.");
}

export async function getMyDonationRequests(
  query: MyDonationRequestsQuery,
): Promise<DonationRequestListResult> {
  // Identity comes from the verified Better Auth JWT (req.authUser).
  if (!query.requesterId || !ObjectId.isValid(query.requesterId)) {
    throw new AppError(401, "Authenticated user id is invalid.");
  }
  const filter: Filter<DonationRequestDocument> = {
    requesterId: new ObjectId(query.requesterId),
  };
  const ownerViewer: Viewer = query.requesterId
    ? {
        id: query.requesterId,
        role: "donor",
        status: "active",
        name: "",
        email: (query.requesterEmail ?? "").toLowerCase(),
      }
    : undefined;
  return findWithPagination(filter, query.page, query.limit, ownerViewer);
}

// Note: role/status/identity come from req.authUser (database state via
// requireAuth), never from the request body.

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

  const patchKeys = Object.keys(patch);
  const statusChanging = patch.status !== undefined && patch.status !== existing.status;
  // pending → inprogress: a donor confirms their willingness to donate.
  const isConfirming =
    statusChanging && existing.status === "pending" && patch.status === "inprogress";
  // inprogress → done/canceled: only the assigned donor, a volunteer
  // (status manager) or an admin may perform it.
  const isCompleting =
    statusChanging &&
    existing.status === "inprogress" &&
    (patch.status === "done" || patch.status === "canceled");
  const isAssignedDonor =
    typeof existing.donorEmail === "string" &&
    existing.donorEmail.trim().toLowerCase() === authUser.email.trim().toLowerCase();
  const touchesDonorIdentity = patchKeys.includes("donorName") || patchKeys.includes("donorEmail");

  // --- 1. Field-level permissions (mass-assignment guard) ---
  if (isVolunteer && !isOwner) {
    // Volunteers can manage workflow status on others' requests, but cannot edit
    // recipient/requester/donor identity or other protected fields there.
    if (patchKeys.some((key) => key !== "status")) {
      throw new AppError(403, "Volunteers can only update the donation status.");
    }
  } else if (!isAdmin) {
    // Donors and volunteer-owners: edit own request, confirm a pending request,
    // or finish/cancel a donation they are personally assigned to. Nothing else.
    if (touchesDonorIdentity && !isConfirming) {
      throw new AppError(403, "Donor information can only be set when confirming a donation.");
    }
    if (!isOwner) {
      const mayAct = isConfirming || (isCompleting && isAssignedDonor);
      if (!mayAct) {
        throw new AppError(403, "You can only modify your own donation request.");
      }
      const allowedKeys = isConfirming ? ["status", "donorName", "donorEmail"] : ["status"];
      const disallowed = patchKeys.filter((key) => !allowedKeys.includes(key));
      if (disallowed.length > 0) {
        throw new AppError(
          403,
          isConfirming
            ? "You can only confirm this donation request."
            : "You can only update the donation status.",
        );
      }
    }
  }
  // Admins may edit any whitelisted field. parseUpdateDonationRequest has
  // already stripped requester identity, role, _id and timestamp fields.

  // Completed/canceled requests are final (admins may still act on them).
  if (!isAdmin && (existing.status === "done" || existing.status === "canceled")) {
    throw new AppError(400, "Completed or canceled requests cannot be changed.");
  }

  // --- 2. Authorization for completing/canceling an in-progress donation ---
  if (isCompleting && !isAdmin && !isVolunteer && !isAssignedDonor) {
    throw new AppError(403, "Only the assigned donor can update this donation status.");
  }

  // --- 3. Valid workflow transitions (enforced for every role, incl. admin) ---
  if (patch.status !== undefined && patch.status !== existing.status) {
    const from = existing.status;
    const to = patch.status;
    const allowed =
      (from === "pending" && to === "inprogress") ||
      (from === "inprogress" && (to === "done" || to === "canceled"));
    if (!allowed) {
      throw new AppError(400, `Cannot change status from ${from} to ${to}.`);
    }
  }

  const nextPatch: UpdateDonationRequestInput = { ...patch };
  // Assigned-donor identity is always taken from the verified auth user when
  // confirming — client-sent donorName/donorEmail are ignored, so a donor can
  // never claim someone else's identity. Volunteers confirm status only and
  // are never recorded as the donor.
  if (isConfirming && !isVolunteer) {
    nextPatch.donorName = authUser.name;
    nextPatch.donorEmail = authUser.email;
  }

  // --- 4. Atomic update. When the status changes, the previously read status
  // is part of the filter, so two donors racing on the same pending request
  // (or any concurrent transition) can never both succeed. ---
  const filter: Filter<DonationRequestDocument> = { _id: id };
  if (statusChanging) {
    filter.status = existing.status;
  }

  const updated = await collection().findOneAndUpdate(
    filter,
    { $set: { ...nextPatch, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) {
    const stillExists = await collection().findOne(
      { _id: id },
      { projection: { _id: 1 } },
    );
    if (!stillExists) {
      throw new AppError(404, "Donation request not found.");
    }
    throw new AppError(
      409,
      "This donation request was just updated by someone else. Please refresh and try again.",
    );
  }
  return toPrivateResponse(updated);
}

export async function deleteDonationRequest(
  id: ObjectId,
  authUser: AuthUserLike,
): Promise<DonationRequestResponse> {
  const existing = await collection().findOne({ _id: id });
  if (!existing) {
    throw new AppError(404, "Donation request not found.");
  }

  // Admins may delete any request. Donors/volunteers may delete only their own.
  if (authUser.role !== "admin") {
    if (existing.requesterId.toString() !== authUser.id) {
      throw new AppError(403, "You can only delete your own donation request.");
    }
  }

  const deleted = await collection().findOneAndDelete({ _id: id });
  if (!deleted) {
    throw new AppError(404, "Donation request not found.");
  }
  return toPrivateResponse(deleted);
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
