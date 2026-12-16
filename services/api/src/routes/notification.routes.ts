
import { Router } from "express";
import {
  getNotifications,
  getUnreadCount,
  markAllAsRead,
  markAsRead,
  removeNotification
} from "../controllers/notification.controller";
import { authenticate } from "../middleware/authenticate";
import { authorizeOrganization } from "../middleware/authorize";

// Preserve organizationId from the parent route.
const router = Router({ mergeParams: true });

router.use(authenticate);
router.use(authorizeOrganization());

router.get("/unread-count", getUnreadCount);
router.get("/", getNotifications);
router.patch("/read-all", markAllAsRead);
router.patch("/:notificationId/read", markAsRead);
router.delete("/:notificationId", removeNotification);

export default router;
