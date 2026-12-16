
import { Router } from "express";
import {
  create,
  list,
  update,
  remove,
} from "../controllers/webhook.controller";
import { listDeliveries } from "../controllers/webhook-delivery.controller";
import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(authorizeOrganization());

router.get("/", list);
router.get("/deliveries", listDeliveries);

router.post(
  "/",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  create
);

router.patch(
  "/:webhookId",
  authorizeOrganization("OWNER", "ADMIN", "PROJECT_MANAGER"),
  update
);

router.delete(
  "/:webhookId",
  authorizeOrganization("OWNER", "ADMIN"),
  remove
);

export default router;
