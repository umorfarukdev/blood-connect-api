import { ObjectId } from "mongodb";
import { AppError } from "../../lib/app-error.js";
import { BLOOD_GROUPS, DONATION_REQUEST_STATUSES, } from "./donation-request.types.js";
const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_LIMIT = 100;
function asRecord(value, message) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new AppError(400, message);
    }
    return value;
}
function isValidObjectIdString(value) {
    return typeof value === "string" && OBJECT_ID_PATTERN.test(value);
}
/** Parses a route param id. Throws 400 when it is not a real MongoDB ObjectId. */
export function parseMongoIdParam(value) {
    if (!isValidObjectIdString(value)) {
        throw new AppError(400, "Invalid id: expected a valid MongoDB ObjectId.");
    }
    return new ObjectId(value);
}
function readRequiredString(data, field, errors, maxLength) {
    const value = data[field];
    if (typeof value !== "string" || value.trim() === "") {
        errors[field] = `${field} is required and must be a non-empty string.`;
        return "";
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
        errors[field] = `${field} must be at most ${maxLength} characters.`;
        return "";
    }
    return trimmed;
}
function readOptionalString(data, field, errors, maxLength) {
    const value = data[field];
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== "string") {
        errors[field] = `${field} must be a string.`;
        return undefined;
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
        errors[field] = `${field} must be at most ${maxLength} characters.`;
        return undefined;
    }
    return trimmed;
}
function readDonationDate(value, field, errors) {
    if (!DATE_PATTERN.test(value)) {
        errors[field] = `${field} must use YYYY-MM-DD format.`;
        return "";
    }
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
        errors[field] = `${field} must be a real calendar date.`;
        return "";
    }
    return value;
}
function readDonationTime(value, field, errors) {
    if (!TIME_PATTERN.test(value)) {
        errors[field] = `${field} must use HH:mm (24-hour) format.`;
        return "";
    }
    return value;
}
function readBloodGroup(value, field, errors) {
    if (typeof value !== "string" || !BLOOD_GROUPS.includes(value)) {
        errors[field] = `${field} must be one of: ${BLOOD_GROUPS.join(", ")}.`;
        return undefined;
    }
    return value;
}
function throwIfErrors(errors) {
    if (Object.keys(errors).length > 0) {
        throw new AppError(400, "Validation failed.", errors);
    }
}
/**
 * Validates a POST body and returns only whitelisted fields.
 * `status` and `role` sent by the client are ignored (status is set to
 * "pending" by the server). See the JWT note in the controller: after JWT
 * is added, requester identity must come from the verified token instead.
 */
export function parseCreateDonationRequest(body) {
    const data = asRecord(body, "Request body must be a JSON object.");
    const errors = {};
    let requesterId;
    if (isValidObjectIdString(data.requesterId)) {
        requesterId = new ObjectId(data.requesterId);
    }
    else {
        errors.requesterId = "requesterId must be a valid MongoDB ObjectId.";
    }
    const requesterEmail = readRequiredString(data, "requesterEmail", errors, 254);
    if (requesterEmail !== "" && !EMAIL_PATTERN.test(requesterEmail)) {
        errors.requesterEmail = "requesterEmail must be a valid email address.";
    }
    const bloodGroup = readBloodGroup(data.bloodGroup, "bloodGroup", errors);
    const donationDateRaw = readRequiredString(data, "donationDate", errors, 10);
    const donationTimeRaw = readRequiredString(data, "donationTime", errors, 5);
    const input = {
        requesterId: requesterId ?? new ObjectId(),
        requesterName: readRequiredString(data, "requesterName", errors, 100),
        requesterEmail: requesterEmail.toLowerCase(),
        recipientName: readRequiredString(data, "recipientName", errors, 100),
        bloodGroup: bloodGroup ?? "A+",
        district: readRequiredString(data, "district", errors, 100),
        upazila: readRequiredString(data, "upazila", errors, 100),
        hospitalName: readRequiredString(data, "hospitalName", errors, 200),
        fullAddress: readRequiredString(data, "fullAddress", errors, 500),
        donationDate: donationDateRaw === "" ? "" : readDonationDate(donationDateRaw, "donationDate", errors),
        donationTime: donationTimeRaw === "" ? "" : readDonationTime(donationTimeRaw, "donationTime", errors),
        requestMessage: readOptionalString(data, "requestMessage", errors, 2000) ?? "",
    };
    throwIfErrors(errors);
    return input;
}
/**
 * Validates a PATCH body. Only editable fields are accepted; identity
 * fields (requesterId/requesterName/requesterEmail), role, _id and
 * timestamps sent by the client are stripped, never applied.
 */
export function parseUpdateDonationRequest(body) {
    const data = asRecord(body, "Request body must be a JSON object.");
    const errors = {};
    const patch = {};
    const assignString = (field, maxLength) => {
        if (data[field] === undefined) {
            return;
        }
        const value = readOptionalString(data, field, errors, maxLength);
        if (value === undefined) {
            return;
        }
        if (field !== "requestMessage" && value === "") {
            errors[field] = `${field} must be a non-empty string.`;
            return;
        }
        if (field === "donationDate" && value !== "") {
            patch.donationDate = readDonationDate(value, field, errors);
            return;
        }
        if (field === "donationTime" && value !== "") {
            patch.donationTime = readDonationTime(value, field, errors);
            return;
        }
        patch[field] = value;
    };
    assignString("recipientName", 100);
    assignString("district", 100);
    assignString("upazila", 100);
    assignString("hospitalName", 200);
    assignString("fullAddress", 500);
    assignString("donationDate", 10);
    assignString("donationTime", 5);
    assignString("requestMessage", 2000);
    if (data.bloodGroup !== undefined) {
        const bloodGroup = readBloodGroup(data.bloodGroup, "bloodGroup", errors);
        if (bloodGroup !== undefined) {
            patch.bloodGroup = bloodGroup;
        }
    }
    if (data.status !== undefined) {
        if (typeof data.status !== "string" ||
            !DONATION_REQUEST_STATUSES.includes(data.status)) {
            errors.status = `status must be one of: ${DONATION_REQUEST_STATUSES.join(", ")}.`;
        }
        else {
            patch.status = data.status;
        }
    }
    // Optional donor info (used when a request moves to inprogress).
    if (data.donorName !== undefined) {
        if (typeof data.donorName !== "string" || data.donorName.trim() === "") {
            errors.donorName = "donorName must be a non-empty string.";
        }
        else if (data.donorName.trim().length > 100) {
            errors.donorName = "donorName must be at most 100 characters.";
        }
        else {
            patch.donorName = data.donorName.trim();
        }
    }
    if (data.donorEmail !== undefined) {
        if (typeof data.donorEmail !== "string" || !EMAIL_PATTERN.test(data.donorEmail.trim())) {
            errors.donorEmail = "donorEmail must be a valid email address.";
        }
        else {
            patch.donorEmail = data.donorEmail.trim().toLowerCase();
        }
    }
    throwIfErrors(errors);
    if (Object.keys(patch).length === 0) {
        throw new AppError(400, "No valid fields provided for update.");
    }
    return patch;
}
/** Optional ownership id for donor actions (pre-JWT). */
export function parseOptionalRequesterIdQuery(query) {
    const data = asRecord(query, "Query must be an object.");
    const raw = readQueryString(data.requesterId, "requesterId", {});
    if (raw === undefined)
        return undefined;
    if (!isValidObjectIdString(raw)) {
        throw new AppError(400, "requesterId must be a valid MongoDB ObjectId.");
    }
    return new ObjectId(raw);
}
/**
 * Optional pre-JWT role from the query, used for role-based enforcement in
 * the service. Validated against the known roles. After JWT is added this
 * must come from the verified token instead.
 */
export function parseRoleQuery(query) {
    const data = asRecord(query, "Query must be an object.");
    const raw = readQueryString(data.role, "role", {});
    if (raw === undefined)
        return undefined;
    const normalized = raw.toLowerCase();
    if (normalized !== "admin" && normalized !== "volunteer" && normalized !== "donor") {
        throw new AppError(400, "role must be one of: admin, volunteer, donor.");
    }
    return normalized;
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
export function parseDonationRequestListQuery(query) {
    const data = asRecord(query, "Query must be an object.");
    const errors = {};
    const statusRaw = readQueryString(data.status, "status", errors);
    let status;
    if (statusRaw !== undefined) {
        if (DONATION_REQUEST_STATUSES.includes(statusRaw)) {
            status = statusRaw;
        }
        else {
            errors.status = `status must be one of: ${DONATION_REQUEST_STATUSES.join(", ")}.`;
        }
    }
    const bloodGroupRaw = readQueryString(data.bloodGroup, "bloodGroup", errors);
    let bloodGroup;
    if (bloodGroupRaw !== undefined) {
        bloodGroup = readBloodGroup(bloodGroupRaw, "bloodGroup", errors);
    }
    const district = readQueryString(data.district, "district", errors);
    const upazila = readQueryString(data.upazila, "upazila", errors);
    const { page, limit } = readPagination(data, errors);
    throwIfErrors(errors);
    return { status, bloodGroup, district, upazila, page, limit };
}
/**
 * Query for GET /my-requests. Pre-JWT this filters by a client-supplied
 * requesterId or requesterEmail (filtering only, not authorization).
 * After JWT is added this must use the verified token user instead.
 */
export function parseMyDonationRequestsQuery(query) {
    const data = asRecord(query, "Query must be an object.");
    const errors = {};
    const requesterIdRaw = readQueryString(data.requesterId, "requesterId", errors);
    let requesterId;
    if (requesterIdRaw !== undefined) {
        if (isValidObjectIdString(requesterIdRaw)) {
            requesterId = new ObjectId(requesterIdRaw);
        }
        else {
            errors.requesterId = "requesterId must be a valid MongoDB ObjectId.";
        }
    }
    const requesterEmailRaw = readQueryString(data.requesterEmail, "requesterEmail", errors);
    let requesterEmail;
    if (requesterEmailRaw !== undefined) {
        if (EMAIL_PATTERN.test(requesterEmailRaw)) {
            requesterEmail = requesterEmailRaw.toLowerCase();
        }
        else {
            errors.requesterEmail = "requesterEmail must be a valid email address.";
        }
    }
    const { page, limit } = readPagination(data, errors);
    throwIfErrors(errors);
    if (requesterId === undefined && requesterEmail === undefined) {
        throw new AppError(400, "Provide requesterId or requesterEmail query parameter to fetch your requests.");
    }
    return { requesterId, requesterEmail, page, limit };
}
