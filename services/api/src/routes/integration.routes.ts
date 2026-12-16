import { Router } from "express";
import {
  create,
  list,
  update,
  remove,
} from "../controllers/integration.controller";
import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(authorizeOrganization());

router.get("/", list);

router.post(
  "/",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  create
);

router.patch(
  "/:integrationId",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  update
);

router.delete(
  "/:integrationId",
  authorizeOrganization("OWNER", "ADMIN"),
  remove
);

export default router;