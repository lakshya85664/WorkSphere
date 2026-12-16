
import { Router } from "express";
import { list } from "../controllers/activity.controller";
import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router();

router.use(authenticate);

router.get(
  "/organizations/:organizationId/activity",
  authorizeOrganization(),
  list
);

export default router;
