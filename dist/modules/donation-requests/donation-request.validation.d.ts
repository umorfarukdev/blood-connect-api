import { ObjectId } from "mongodb";
import { type BloodGroup, type DonationRequestStatus } from "./donation-request.types.ts";
export interface CreateDonationRequestInput {
    requesterId: ObjectId;
    requesterName: string;
    requesterEmail: string;
    recipientName: string;
    bloodGroup: BloodGroup;
    district: string;
    upazila: string;
    hospitalName: string;
    fullAddress: string;
    donationDate: string;
    donationTime: string;
    requestMessage: string;
}
/** Editable fields only. Identity fields and role are never taken from PATCH. */
export interface UpdateDonationRequestInput {
    recipientName?: string;
    bloodGroup?: BloodGroup;
    district?: string;
    upazila?: string;
    hospitalName?: string;
    fullAddress?: string;
    donationDate?: string;
    donationTime?: string;
    requestMessage?: string;
    status?: DonationRequestStatus;
    donorName?: string;
    donorEmail?: string;
}
export interface DonationRequestListQuery {
    status?: DonationRequestStatus;
    bloodGroup?: BloodGroup;
    district?: string;
    upazila?: string;
    page: number;
    limit: number;
}
export interface MyDonationRequestsQuery {
    requesterId?: string;
    requesterEmail?: string;
    page: number;
    limit: number;
}
/** Parses a route param id. Throws 400 when it is not a real MongoDB ObjectId. */
export declare function parseMongoIdParam(value: unknown): ObjectId;
/**
 * Validates a POST body and returns only whitelisted fields.
 * `status`, `role` and identity fields sent by the client are ignored
 * (status is set to "pending" by the server). Requester identity comes
 * from the verified Better Auth JWT (req.authUser), never from the body.
 */
export declare function parseCreateDonationRequest(body: unknown, identity: {
    requesterId: string;
    requesterName: string;
    requesterEmail: string;
}): CreateDonationRequestInput;
/**
 * Validates a PATCH body. Only editable fields are accepted; identity
 * fields (requesterId/requesterName/requesterEmail), role, _id and
 * timestamps sent by the client are stripped, never applied.
 */
export declare function parseUpdateDonationRequest(body: unknown): UpdateDonationRequestInput;
export declare function parseDonationRequestListQuery(query: unknown): DonationRequestListQuery;
/**
 * Query for GET /my-requests. Identity comes from the verified session, not query params.
 */
export declare function parseMyDonationRequestsQuery(query: unknown): Pick<MyDonationRequestsQuery, "page" | "limit">;
