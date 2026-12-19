import type { Filter, ObjectId } from "mongodb";
import { db } from "../../config/db.ts";
import { AppError } from "../../lib/app-error.ts";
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
): Promise<DonationRequestResponse> {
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
  if (query.district !== undefined) filter.district = query.district;
  if (query.upazila !== undefined) filter.upazila = query.upazila;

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
): Promise<DonationRequestResponse> {
  // TODO(JWT): once JWT exists, add an ownership filter here, e.g.
  // { _id: id, requesterId: verifiedUserObjectId } (or an admin check),
  // so users can only update their own requests.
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
): Promise<DonationRequestResponse> {
  // TODO(JWT): add the same ownership filter here as in updateDonationRequest.
  const deleted = await collection().findOneAndDelete({ _id: id });

  if (!deleted) {
    throw new AppError(404, "Donation request not found.");
  }
  return toResponse(deleted);
}
