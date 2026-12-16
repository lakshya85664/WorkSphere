
import { Router } from "express";
import {
  create,
  list,
  getById,
  update,
  remove
} from "../controllers/task.controller";
import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router();

router.use(authenticate);

// View tasks: all active organization members.
router.get(
  "/organizations/:organizationId/projects/:projectId/tasks",
  authorizeOrganization(),
  list
);

router.get(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId",
  authorizeOrganization(),
  getById
);

// Manage tasks: OWNER, ADMIN, PROJECT_MANAGER.
router.post(
  "/organizations/:organizationId/projects/:projectId/tasks",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  create
);

router.patch(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  update
);

router.delete(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  remove
);

export default router;
