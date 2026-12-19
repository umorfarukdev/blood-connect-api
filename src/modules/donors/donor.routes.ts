import { Router } from "express";
import { getDonorsHandler } from "./donor.controller.ts";

const router = Router();

// Public donor search: GET /api/v1/donors?bloodGroup=&district=&upazila=
// Intentionally unauthenticated (JWT is not implemented yet); the service
// enforces active-donor-only + safe-field projection. No client-supplied
// role/status is ever read on this route.
router.get("/", getDonorsHandler);

export default router;
