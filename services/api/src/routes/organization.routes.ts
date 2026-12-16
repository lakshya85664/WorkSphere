
import { Router } from "express";

import {
  create,
  list,
  getById,
  update
} from "../controllers/organization.controller";

import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router();

// All organization routes require authentication.
router.use(authenticate);

// Create an organization.
router.post("/", create);

// List organizations belonging to the authenticated user.
router.get("/", list);

// Get organization details.
// Membership is verified before the controller runs.
router.get(
  "/:organizationId",
  authorizeOrganization(),
  getById
);

// Update organization details.
// Only OWNER and ADMIN can update.
router.patch(
  "/:organizationId",
  authorizeOrganization("OWNER", "ADMIN"),
  update
);

export default router;
