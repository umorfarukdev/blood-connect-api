import { AppError } from "../../lib/app-error.js";
import { BLOOD_GROUPS } from "../donation-requests/donation-request.types.js";
const MAX_LIMIT = 100;
function asRecord(value, message) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new AppError(400, message);
    }
    return value;
}
function readQueryString(value, field, errors) {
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
function readPagination(query, errors) {
    let page = 1;
    let limit = 10;
    const pageRaw = readQueryString(query.page, "page", errors);
    if (pageRaw !== undefined) {
        if (!/^\d+$/.test(pageRaw) || Number(pageRaw) < 1) {
            errors.page = "page must be a positive integer.";
        }
        else {
            page = Number(pageRaw);
        }
    }
    const limitRaw = readQueryString(query.limit, "limit", errors);
    if (limitRaw !== undefined) {
        if (!/^\d+$/.test(limitRaw) || Number(limitRaw) < 1) {
            errors.limit = "limit must be a positive integer.";
        }
        else {
            limit = Math.min(Number(limitRaw), MAX_LIMIT);
        }
    }
    return { page, limit };
}
function throwIfErrors(errors) {
    if (Object.keys(errors).length > 0) {
        throw new AppError(400, "Validation failed.", errors);
    }
}
/** Validates GET /donors query params (blood group, district, upazila, pagination). */
export function parseDonorListQuery(query) {
    const data = asRecord(query, "Query must be an object.");
    const errors = {};
    const bloodGroupRaw = readQueryString(data.bloodGroup, "bloodGroup", errors);
    let bloodGroup;
    if (bloodGroupRaw !== undefined) {
        // Accept any letter case from the client, store the canonical form.
        const normalized = bloodGroupRaw.toUpperCase();
        if (BLOOD_GROUPS.includes(normalized)) {
            bloodGroup = normalized;
        }
        else {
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
