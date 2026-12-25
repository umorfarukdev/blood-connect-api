import type { DonorListQuery } from "./donor.validation.ts";
import type { DonorListResult } from "./donor.types.ts";
export declare function getDonors(query: DonorListQuery): Promise<DonorListResult>;
