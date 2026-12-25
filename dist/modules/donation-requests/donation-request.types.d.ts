import type { ObjectId } from "mongodb";
export declare const BLOOD_GROUPS: readonly ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
export type BloodGroup = (typeof BLOOD_GROUPS)[number];
export declare const DONATION_REQUEST_STATUSES: readonly ["pending", "inprogress", "done", "canceled"];
export type DonationRequestStatus = (typeof DONATION_REQUEST_STATUSES)[number];
/** Shape stored in MongoDB (collection: donationRequests). */
export interface DonationRequestDocument {
    _id?: ObjectId;
    requesterId: ObjectId;
    requesterName: string;
    requesterEmail: string;
    recipientName: string;
    bloodGroup: BloodGroup;
    district: string;
    upazila: string;
    hospitalName: string;
    fullAddress: string;
    /** Date only, format YYYY-MM-DD. */
    donationDate: string;
    /** Time only, format HH:mm (24-hour). */
    donationTime: string;
    requestMessage: string;
    status: DonationRequestStatus;
    /** Donor who accepted the request (set when status becomes inprogress). */
    donorName?: string;
    donorEmail?: string;
    createdAt: Date;
    updatedAt: Date;
}
/**
 * Plain JSON shape returned by the API (ids and dates as strings).
 *
 * Sensitive identity fields are only present for authorized viewers
 * (admin/volunteer, the request owner, or the assigned donor). Public
 * responses omit them to avoid leaking private user data.
 */
export interface DonationRequestResponse {
    _id: string;
    /** Omitted from public responses. */
    requesterId?: string;
    /** Omitted from public responses. */
    requesterName?: string;
    /** Omitted from public responses. */
    requesterEmail?: string;
    recipientName: string;
    bloodGroup: BloodGroup;
    district: string;
    upazila: string;
    hospitalName: string;
    fullAddress: string;
    donationDate: string;
    donationTime: string;
    requestMessage: string;
    status: DonationRequestStatus;
    donorName?: string;
    /** Omitted from public responses. */
    donorEmail?: string;
    createdAt: string;
    updatedAt: string;
}
export interface DonationRequestListResult {
    items: DonationRequestResponse[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}
