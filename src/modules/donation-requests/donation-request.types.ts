import type { ObjectId } from "mongodb";

// Same blood groups used by the web registration form.
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const DONATION_REQUEST_STATUSES = [
  "pending",
  "inprogress",
  "done",
  "canceled",
] as const;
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

/** Plain JSON shape returned by the API (ids and dates as strings). */
export interface DonationRequestResponse {
  _id: string;
  requesterId: string;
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
  status: DonationRequestStatus;
  donorName?: string;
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
