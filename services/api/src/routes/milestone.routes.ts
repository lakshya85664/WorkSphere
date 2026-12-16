
import { Router } from "express";

import {
  create,
  list,
  update,
  complete
} from "../controllers/milestone.controller";

import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router();

router.use(authenticate);

// View milestones: all organization members.
router.get(
  "/organizations/:organizationId/projects/:projectId/milestones",
  authorizeOrganization(),
  list
);

// Manage milestones: OWNER, ADMIN, PROJECT_MANAGER.
router.post(
  "/organizations/:organizationId/projects/:projectId/milestones",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  create
);

router.patch(
  "/organizations/:organizationId/projects/:projectId/milestones/:milestoneId",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  update
);

router.patch(
  "/organizations/:organizationId/projects/:projectId/milestones/:milestoneId/complete",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  complete
);

export default router;
