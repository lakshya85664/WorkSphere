import type { RequestHandler } from "express";
import {
  deleteNotification,
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead
} from "../services/notification.service";

function getContext(req: Parameters<RequestHandler>[0]) {
  if (!req.membership) {
    throw new Error("Organization membership context is missing.");
  }

  return {
    organizationId: req.membership.organizationId,
    recipientMembershipId: req.membership.id
  };
}

export const getNotifications: RequestHandler = async (req, res) => {
  const context = getContext(req);

  const unreadOnly = req.query.unreadOnly === "true";
  const limit = Number(req.query.limit ?? 20);
  const cursor =
    typeof req.query.cursor === "string" ? req.query.cursor : undefined;

  const notifications = await listNotifications({
    ...context,
    unreadOnly,
    limit: Number.isFinite(limit) ? limit : 20,
    cursor
  });

  res.json({
    success: true,
    data: { notifications, count: notifications.length }
  });
};

export const getUnreadCount: RequestHandler = async (req, res) => {
  const context = getContext(req);

  const count = await getUnreadNotificationCount(
    context.organizationId,
    context.recipientMembershipId
  );

  res.json({
    success: true,
    data: { count }
  });
};

export const markAsRead: RequestHandler = async (req, res) => {
  const context = getContext(req);
  const notificationId =
    typeof req.params.notificationId === "string"
        ? req.params.notificationId
        : req.params.notificationId?.[0];

    if (!notificationId) {
    res.status(400).json({
        success: false,
        message: "Notification ID is required."
    });
    return;
    }

  const notification = await markNotificationAsRead(
    context.organizationId,
    context.recipientMembershipId,
    notificationId
  );

  res.json({
    success: true,
    data: { notification }
  });
};

export const markAllAsRead: RequestHandler = async (req, res) => {
  const context = getContext(req);

  const result = await markAllNotificationsAsRead(
    context.organizationId,
    context.recipientMembershipId
  );

  res.json({
    success: true,
    data: { updatedCount: result.count }
  });
};

export const removeNotification: RequestHandler = async (req, res) => {
  const context = getContext(req);
  const notificationId =
    typeof req.params.notificationId === "string"
        ? req.params.notificationId
        : req.params.notificationId?.[0];

    if (!notificationId) {
    res.status(400).json({
        success: false,
        message: "Notification ID is required."
    });
    return;
    }

  const notification = await deleteNotification(
    context.organizationId,
    context.recipientMembershipId,
    notificationId
  );

  res.json({
    success: true,
    data: { notification }
  });
};