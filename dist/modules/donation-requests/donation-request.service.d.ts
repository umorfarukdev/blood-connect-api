import { ObjectId } from "mongodb";
import type { CreateDonationRequestInput, DonationRequestListQuery, MyDonationRequestsQuery, UpdateDonationRequestInput } from "./donation-request.validation.ts";
import type { DonationRequestListResult, DonationRequestResponse } from "./donation-request.types.ts";
type AuthUserLike = {
    id: string;
    role: "admin" | "volunteer" | "donor";
    status: "active" | "blocked";
    name: string;
    email: string;
};
type Viewer = AuthUserLike | undefined;
export declare function createDonationRequest(input: CreateDonationRequestInput, authUser: AuthUserLike): Promise<DonationRequestResponse>;
export declare function getDonationRequests(query: DonationRequestListQuery, viewer?: Viewer): Promise<DonationRequestListResult>;
export declare function getDonationRequestById(id: ObjectId, viewer: AuthUserLike): Promise<DonationRequestResponse>;
export declare function getMyDonationRequests(query: MyDonationRequestsQuery): Promise<DonationRequestListResult>;
export declare function updateDonationRequest(id: ObjectId, patch: UpdateDonationRequestInput, authUser: AuthUserLike): Promise<DonationRequestResponse>;
export declare function deleteDonationRequest(id: ObjectId, authUser: AuthUserLike): Promise<DonationRequestResponse>;
export type StatsPeriod = "daily" | "weekly" | "monthly";
export interface DonationRequestStats {
    period: StatsPeriod;
    total: number;
    byStatus: {
        pending: number;
        inprogress: number;
        done: number;
        canceled: number;
    };
    series: Array<{
        label: string;
        total: number;
        pending: number;
        inprogress: number;
        done: number;
        canceled: number;
    }>;
}
export declare function getDonationRequestStats(period: StatsPeriod): Promise<DonationRequestStats>;
export {};
