import type { Request, Response } from "express";
import { asyncHandler } from "../../middlewares/async-handler.ts";
import { AppError } from "../../lib/app-error.ts";
import {
  parseCreateDonationRequest,
  parseDonationRequestListQuery,
  parseMongoIdParam,
  parseMyDonationRequestsQuery,
  parseUpdateDonationRequest,
} from "./donation-request.validation.ts";
import {
  createDonationRequest,
  deleteDonationRequest,
  getDonationRequestById,
  getDonationRequests,
  getDonationRequestStats,
  getMyDonationRequests,
  updateDonationRequest,
  type StatsPeriod,
} from "./donation-request.service.ts";

function getAuthUser(req: Request) {
  const user = req.authUser;
  if (!user) {
    throw new AppError(401, "Authentication required. Please sign in.");
  }
  return user;
}

export const createDonationRequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const authUser = getAuthUser(req);
    // Identity comes from the verified Better Auth session, never from the client.
    const input = parseCreateDonationRequest(req.body, {
      requesterId: authUser.id,
      requesterName: authUser.name,
      requesterEmail: authUser.email,
    });
    const data = await createDonationRequest(input, authUser.role);
    res.status(201).json({
      success: true,
      message: "Donation request created successfully.",
      data,
    });
  },
);

export const getDonationRequestsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = parseDonationRequestListQuery(req.query);
    const result = await getDonationRequests(query);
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
  },
);

export const getMyDonationRequestsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const authUser = getAuthUser(req);
    const query = parseMyDonationRequestsQuery(req.query);
    const result = await getMyDonationRequests({
      ...query,
      requesterId: authUser.id,
      requesterEmail: authUser.email,
    });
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
  },
);

export const getDonationRequestByIdHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const id = parseMongoIdParam(req.params.id);
    const data = await getDonationRequestById(id);
    res.status(200).json({ success: true, data });
  },
);

export const updateDonationRequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const authUser = getAuthUser(req);
    const id = parseMongoIdParam(req.params.id);
    const patch = parseUpdateDonationRequest(req.body);
    const data = await updateDonationRequest(id, patch, authUser);
    res.status(200).json({
      success: true,
      message: "Donation request updated successfully.",
      data,
    });
  },
);

export const deleteDonationRequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const id = parseMongoIdParam(req.params.id);
    const authUser = getAuthUser(req);
    const data = await deleteDonationRequest(id, authUser);
    res.status(200).json({
      success: true,
      message: "Donation request deleted successfully.",
      data,
    });
  },
);

export const getDonationRequestStatsHandler = asyncHandler(async (req: Request, res: Response) => {
  const user = getAuthUser(req);
  if (user.role !== "admin" && user.role !== "volunteer") {
    throw new AppError(403, "You do not have permission to view dashboard statistics.");
  }
  const raw = typeof req.query.period === "string" ? req.query.period : "monthly";
  const period: StatsPeriod = raw === "daily" || raw === "weekly" || raw === "monthly" ? raw : "monthly";
  const data = await getDonationRequestStats(period);
  res.status(200).json({ success: true, data });
});
