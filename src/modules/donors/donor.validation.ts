import { AppError } from "../../lib/app-error.ts";
import { BLOOD_GROUPS, type BloodGroup } from "../donation-requests/donation-request.types.ts";

const MAX_LIMIT = 100;

type FieldErrors = Record<string, string>;

export interface DonorListQuery {
  bloodGroup?: BloodGroup;
  district?: string;
  upazila?: string;
  page: number;
  limit: number;
}

function asRecord(value: unknown, message: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new AppError(400, message);
  }
  return value as Record<string, unknown>;
}

function readQueryString(
  value: unknown,
  field: string,
  errors: FieldErrors,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    errors[field] = `${field} must be a single value.`;
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function readPagination(
  query: Record<string, unknown>,
  errors: FieldErrors,
): { page: number; limit: number } {
  let page = 1;
  let limit = 10;

  const pageRaw = readQueryString(query.page, "page", errors);
  if (pageRaw !== undefined) {
    if (!/^\d+$/.test(pageRaw) || Number(pageRaw) < 1) {
      errors.page = "page must be a positive integer.";
    } else {
      page = Number(pageRaw);
    }
  }

  const limitRaw = readQueryString(query.limit, "limit", errors);
  if (limitRaw !== undefined) {
    if (!/^\d+$/.test(limitRaw) || Number(limitRaw) < 1) {
      errors.limit = "limit must be a positive integer.";
    } else {
      limit = Math.min(Number(limitRaw), MAX_LIMIT);
    }
  }

  return { page, limit };
}

function throwIfErrors(errors: FieldErrors): void {
  if (Object.keys(errors).length > 0) {
    throw new AppError(400, "Validation failed.", errors);
  }
}

/** Validates GET /donors query params (blood group, district, upazila, pagination). */
export function parseDonorListQuery(query: unknown): DonorListQuery {
  const data = asRecord(query, "Query must be an object.");
  const errors: FieldErrors = {};

  const bloodGroupRaw = readQueryString(data.bloodGroup, "bloodGroup", errors);
  let bloodGroup: BloodGroup | undefined;
  if (bloodGroupRaw !== undefined) {
    // Accept any letter case from the client, store the canonical form.
    const normalized = bloodGroupRaw.toUpperCase();
    if ((BLOOD_GROUPS as readonly string[]).includes(normalized)) {
      bloodGroup = normalized as BloodGroup;
    } else {
      errors.bloodGroup = `bloodGroup must be one of: ${BLOOD_GROUPS.join(", ")}.`;
    }
  }

  const district = readQueryString(data.district, "district", errors);
  if (district !== undefined && district.length > 100) {
    errors.district = "district must be at most 100 characters.";
  }

  const upazila = readQueryString(data.upazila, "upazila", errors);
  if (upazila !== undefined && upazila.length > 100) {
    errors.upazila = "upazila must be at most 100 characters.";
  }

  const { page, limit } = readPagination(data, errors);

  throwIfErrors(errors);

  return { bloodGroup, district, upazila, page, limit };
}
