import { prisma } from "../config/database";

export type CreateNotificationInput = {
  organizationId: string;
  recipientMembershipId: string;
  type?: string;
  title: string;
  message: string;
  link?: string | null;
};

type ListNotificationsInput = {
  organizationId: string;
  recipientMembershipId: string;
  unreadOnly?: boolean;
  limit?: number;
  cursor?: string;
};

export async function createNotification(
  input: CreateNotificationInput
) {
  const membership = await prisma.membership.findFirst({
    where: {
      id: input.recipientMembershipId,
      organizationId: input.organizationId,
      isActive: true,
      organization: { isActive: true }
    },
    select: { id: true }
  });

  if (!membership) {
    throw new Error("Notification recipient is not an active organization member.");
  }

  return prisma.notification.create({
    data: {
      organizationId: input.organizationId,
      recipientMembershipId: input.recipientMembershipId,
      type: input.type ?? "GENERAL",
      title: input.title,
      message: input.message,
      link: input.link ?? null
    }
  });
}

export async function listNotifications(
  input: ListNotificationsInput
) {
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);

  const notifications = await prisma.notification.findMany({
    where: {
      organizationId: input.organizationId,
      recipientMembershipId: input.recipientMembershipId,
      ...(input.unreadOnly ? { readAt: null } : {})
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    ...(input.cursor
      ? {
          skip: 1,
          cursor: { id: input.cursor }
        }
      : {})
  });

  return notifications;
}

export async function getUnreadNotificationCount(
  organizationId: string,
  recipientMembershipId: string
) {
  return prisma.notification.count({
    where: {
      organizationId,
      recipientMembershipId,
      readAt: null
    }
  });
}

export async function markNotificationAsRead(
  organizationId: string,
  recipientMembershipId: string,
  notificationId: string
) {
  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      organizationId,
      recipientMembershipId
    },
    select: { id: true }
  });

  if (!notification) {
    throw new Error("Notification not found.");
  }

  return prisma.notification.update({
    where: { id: notification.id },
    data: { readAt: new Date() }
  });
}

export async function markAllNotificationsAsRead(
  organizationId: string,
  recipientMembershipId: string
) {
  return prisma.notification.updateMany({
    where: {
      organizationId,
      recipientMembershipId,
      readAt: null
    },
    data: { readAt: new Date() }
  });
}

export async function deleteNotification(
  organizationId: string,
  recipientMembershipId: string,
  notificationId: string
) {
  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      organizationId,
      recipientMembershipId
    },
    select: { id: true }
  });

  if (!notification) {
    throw new Error("Notification not found.");
  }

  return prisma.notification.delete({
    where: { id: notification.id }
  });
}