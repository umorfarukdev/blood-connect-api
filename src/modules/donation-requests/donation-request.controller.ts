import type { Request, Response } from "express";
import { asyncHandler } from "../../middlewares/async-handler.ts";
import {
  parseCreateDonationRequest,
  parseDonationRequestListQuery,
  parseMongoIdParam,
  parseMyDonationRequestsQuery,
  parseOptionalRequesterIdQuery,
  parseRoleQuery,
  parseUpdateDonationRequest,
} from "./donation-request.validation.ts";
import {
  createDonationRequest,
  deleteDonationRequest,
  getDonationRequestById,
  getDonationRequests,
  getMyDonationRequests,
  updateDonationRequest,
} from "./donation-request.service.ts";

/*
 * Authorization note (JWT is intentionally NOT implemented yet):
 * - Identity fields (requesterId/requesterName/requesterEmail) currently come
 *   from validated request data for storage/filtering only.
 * - `status` on create is always forced to "pending" by the server.
 * - The `requesterId` and `role` query params are validated here (see
 *   donation-request.validation.ts) and drive the pre-JWT ownership/role
 *   enforcement inside the service. When JWT middleware is added (see
 *   donation-request.routes.ts), both must be read from the verified token
 *   instead of the query, and body-supplied identity must be ignored.
 */

export const createDonationRequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = parseCreateDonationRequest(req.body);
    const role = parseRoleQuery(req.query);
    const data = await createDonationRequest(input, role);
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
    const query = parseMyDonationRequestsQuery(req.query);
    const result = await getMyDonationRequests(query);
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
    const id = parseMongoIdParam(req.params.id);
    const patch = parseUpdateDonationRequest(req.body);
    const ownerRequesterId = parseOptionalRequesterIdQuery(req.query);
    const role = parseRoleQuery(req.query);
    const data = await updateDonationRequest(id, patch, ownerRequesterId, role);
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
    const ownerRequesterId = parseOptionalRequesterIdQuery(req.query);
    const role = parseRoleQuery(req.query);
    const data = await deleteDonationRequest(id, ownerRequesterId, role);
    res.status(200).json({
      success: true,
      message: "Donation request deleted successfully.",
      data,
    });
  },
);
