import type { Filter } from "mongodb";
import { db } from "../../config/db.ts";
import { escapeRegExp } from "../../lib/escape-regexp.ts";
import { BLOOD_GROUPS, type BloodGroup } from "../donation-requests/donation-request.types.ts";
import type { DonorListQuery } from "./donor.validation.ts";
import type { DonorListResult, DonorResponse, DonorUserDocument } from "./donor.types.ts";

// Donors live in the Better Auth "user" collection in the same database.
// Reuses the existing MongoDB connection from config/db.ts (no new client).
function collection() {
  return db.collection<DonorUserDocument>("user");
}

function isBloodGroup(value: string): value is BloodGroup {
  return (BLOOD_GROUPS as readonly string[]).includes(value);
}

/**
 * Maps a user document to the public donor shape, or null when a required
 * public field is missing/invalid. Only the whitelisted fields below ever
 * leave the server — email and all authentication data stay in the database.
 */
function toResponse(doc: DonorUserDocument): DonorResponse | null {
  const bloodGroup = doc.bloodGroup?.trim().toUpperCase() ?? "";
  const district = doc.district?.trim() ?? "";
  const upazila = doc.upazila?.trim() ?? "";
  if (
    !doc._id ||
    doc.name.trim() === "" ||
    !isBloodGroup(bloodGroup) ||
    district === "" ||
    upazila === ""
  ) {
    return null;
  }
  return { id: doc._id.toString(), name: doc.name, bloodGroup, district, upazila };
}

export async function getDonors(query: DonorListQuery): Promise<DonorListResult> {
  // Public search shows ACTIVE donors only: role "donor", status "active",
  // not banned via the Better Auth Admin Plugin, and a complete public
  // profile (blood group, district, upazila).
  // This is enforced here in the query itself, never by the frontend.
  // `banned: { $ne: true }` also matches documents without the field yet.
  const filter: Filter<DonorUserDocument> = {
    role: "donor",
    status: "active",
    banned: { $ne: true },
    bloodGroup: { $exists: true, $type: "string", $ne: "" },
    district: { $exists: true, $type: "string", $ne: "" },
    upazila: { $exists: true, $type: "string", $ne: "" },
  };

  if (query.bloodGroup !== undefined) {
    filter.bloodGroup = query.bloodGroup;
  }
  // District/upazila are stored as plain names (the frontend dropdowns use
  // the bangladesh-geocode dataset), so match the whole value
  // case-insensitively to also cover older free-text records.
  if (query.district !== undefined) {
    filter.district = { $regex: `^${escapeRegExp(query.district)}$`, $options: "i" };
  }
  if (query.upazila !== undefined) {
    filter.upazila = { $regex: `^${escapeRegExp(query.upazila)}$`, $options: "i" };
  }

  const total = await collection().countDocuments(filter);
  const docs = await collection()
    .find(filter, {
      // Projection whitelist: email/password/auth fields are never fetched.
      projection: { name: 1, bloodGroup: 1, district: 1, upazila: 1 },
    })
    .sort({ name: 1 })
    .skip((query.page - 1) * query.limit)
    .limit(query.limit)
    .toArray();

  const items = docs.flatMap((doc) => {
    const donor = toResponse(doc);
    return donor === null ? [] : [donor];
  });

  return {
    items,
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.ceil(total / query.limit),
  };
}
