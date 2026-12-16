
import { Router } from "express";
import {
  create,
  list,
  update,
  remove
} from "../controllers/comment.controller";
import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router();

router.use(authenticate);

router.get(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId/comments",
  authorizeOrganization(),
  list
);

router.post(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId/comments",
  authorizeOrganization(),
  create
);

router.patch(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId/comments/:commentId",
  authorizeOrganization(),
  update
);

router.delete(
  "/organizations/:organizationId/projects/:projectId/tasks/:taskId/comments/:commentId",
  authorizeOrganization(),
  remove
);

export default router;
