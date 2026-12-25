import { type BloodGroup } from "../donation-requests/donation-request.types.ts";
export interface DonorListQuery {
    bloodGroup?: BloodGroup;
    district?: string;
    upazila?: string;
    page: number;
    limit: number;
}
/** Validates GET /donors query params (blood group, district, upazila, pagination). */
export declare function parseDonorListQuery(query: unknown): DonorListQuery;
