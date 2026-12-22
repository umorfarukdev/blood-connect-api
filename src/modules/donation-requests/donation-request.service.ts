import type { Filter, ObjectId } from "mongodb";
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
  // Pre-JWT: filter by the requested requesterId/email only.
  // After JWT is added, this filter must come from the verified token user.
  const filter: Filter<DonationRequestDocument> =
    query.requesterId !== undefined
      ? { requesterId: query.requesterId }
      : { requesterEmail: query.requesterEmail ?? "" };

  return findWithPagination(filter, query.page, query.limit);
}

export async function updateDonationRequest(
  id: ObjectId,
  patch: UpdateDonationRequestInput,
  ownerRequesterId?: ObjectId,
  role?: string,
): Promise<DonationRequestResponse> {
  // TODO(JWT): once JWT exists, derive owner and role from the verified token.
  // For now, when requesterId is provided (donor/dashboard actions), enforce ownership.
  const existing = await collection().findOne({ _id: id });
  if (!existing) {
    throw new AppError(404, "Donation request not found.");
  }

  // Role-based access control (role comes from the validated query, pre-JWT):
  // - Admins can do anything.
  // - Volunteers can only change the status (plus the donor info saved when
  //   confirming a pending request) — never recipient/request fields.
  // - Donors may only modify their own requests; without a requesterId the
  //   only allowed action is confirming a pending donation.
  const isAdmin = role === "admin";
  const isVolunteer = role === "volunteer";
  const isConfirming = patch.status === "inprogress" && existing.status === "pending";
  const confirmOnlyPatch = Object.keys(patch).every(
    (key) => key === "status" || key === "donorName" || key === "donorEmail",
  );

  if (isVolunteer && !isAdmin) {
    const volunteerKeys = isConfirming
      ? ["status", "donorName", "donorEmail"]
      : ["status"];
    const disallowed = Object.keys(patch).filter(
      (key) => !volunteerKeys.includes(key),
    );
    if (disallowed.length > 0) {
      throw new AppError(403, "Volunteers can only update the donation status.");
    }
  } else if (!isAdmin) {
    if (!ownerRequesterId) {
      if (!isConfirming || !confirmOnlyPatch) {
        throw new AppError(403, "requesterId is required for this action.");
      }
    } else if (existing.requesterId.toString() !== ownerRequesterId.toString()) {
      throw new AppError(403, "You can only modify your own donation request.");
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

  const updated = await collection().findOneAndUpdate(
    { _id: id },
    { $set: { ...patch, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) {
    throw new AppError(404, "Donation request not found.");
  }
  return toResponse(updated);
}

export async function deleteDonationRequest(
  id: ObjectId,
  ownerRequesterId?: ObjectId,
  role?: string,
): Promise<DonationRequestResponse> {
  // TODO(JWT): derive owner and role from verified token.
  const existing = await collection().findOne({ _id: id });
  if (!existing) {
    throw new AppError(404, "Donation request not found.");
  }

  // Role-based access control (role comes from the validated query, pre-JWT):
  // - Only admins can delete any request.
  // - Volunteers can never delete requests (enforced here, not just in the UI).
  // - Donors can only delete their own requests (requesterId required).
  const isAdmin = role === "admin";
  const isVolunteer = role === "volunteer";

  if (isVolunteer && !isAdmin) {
    throw new AppError(403, "Volunteers cannot delete donation requests.");
  }

  if (!isAdmin) {
    if (!ownerRequesterId) {
      throw new AppError(403, "requesterId is required to delete a donation request.");
    }
    if (existing.requesterId.toString() !== ownerRequesterId.toString()) {
      throw new AppError(403, "You can only delete your own donation request.");
    }
  }

  const deleted = await collection().findOneAndDelete({ _id: id });
  if (!deleted) {
    throw new AppError(404, "Donation request not found.");
  }
  return toResponse(deleted);
}
