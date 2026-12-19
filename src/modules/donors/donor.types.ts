import type { ObjectId } from "mongodb";
import type { BloodGroup } from "../donation-requests/donation-request.types.ts";

export type { BloodGroup };

/**
 * Subset of the Better Auth user document (collection: "user").
 * Only public donor fields are read here — email, password hash and other
 * account/auth data are never selected or returned by this module.
 */
export interface DonorUserDocument {
  _id?: ObjectId;
  name: string;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
  role?: string;
  status?: string;
  // Better Auth Admin Plugin field: banned users must never appear as donors.
  banned?: boolean;
}

/** Public donor shape returned by the API (never includes private account data). */
export interface DonorResponse {
  id: string;
  name: string;
  bloodGroup: BloodGroup;
  district: string;
  upazila: string;
}

export interface DonorListResult {
  items: DonorResponse[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
