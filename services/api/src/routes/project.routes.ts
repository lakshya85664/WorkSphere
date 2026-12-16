
import { Router } from "express";

import {
  create,
  list,
  getById,
  update,
  archive
} from "../controllers/project.controller";

import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router();

router.use(authenticate);

// View projects: all organization members.
router.get(
  "/organizations/:organizationId/projects",
  authorizeOrganization(),
  list
);

router.get(
  "/organizations/:organizationId/projects/:projectId",
  authorizeOrganization(),
  getById
);

// Manage projects: OWNER, ADMIN, PROJECT_MANAGER.
router.post(
  "/organizations/:organizationId/projects",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  create
);

router.patch(
  "/organizations/:organizationId/projects/:projectId",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  update
);

router.patch(
  "/organizations/:organizationId/projects/:projectId/archive",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  archive
);

export default router;
