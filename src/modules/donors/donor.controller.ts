import type { Request, Response } from "express";
import { asyncHandler } from "../../middlewares/async-handler.ts";
import { parseDonorListQuery } from "./donor.validation.ts";
import { getDonors } from "./donor.service.ts";

/*
 * Public donor search (intentionally unauthenticated for now):
 * - Only active donors (role "donor", status "active") are returned; this is
 *   enforced in the service query, not by the frontend.
 * - The service projects only name, bloodGroup, district and upazila, so no
 *   email, password hash, session, or other account data can leak here.
 * JWT is not implemented yet (see donation-requests module); when it exists,
 * this route can stay public only if the same field whitelist is kept.
 */
export const getDonorsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseDonorListQuery(req.query);
  const result = await getDonors(query);
  res.status(200).json({
    success: true,
    data: result.items,
    meta: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: result.totalPages,
    },
  });
});
