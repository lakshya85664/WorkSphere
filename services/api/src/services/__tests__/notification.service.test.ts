
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    membership: {
      findFirst: vi.fn()
    },
    notification: {
    create: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn()
    }
  }
}));

vi.mock("../../config/database", () => ({
  prisma: prismaMock
}));

import {
  createNotification,
  listNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification
} from "../notification.service";

const ORGANIZATION_ID = "org-1";
const MEMBER_ID = "membership-1";
const OTHER_MEMBER_ID = "membership-2";
const NOTIFICATION_ID = "notification-1";

const membership = { id: MEMBER_ID };

const notification = {
  id: NOTIFICATION_ID,
  organizationId: ORGANIZATION_ID,
  recipientMembershipId: MEMBER_ID,
  type: "GENERAL",
  title: "Test notification",
  message: "This is a test notification.",
  link: null,
  readAt: null,
  createdAt: new Date()
};

describe("Notification service", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock.membership.findFirst.mockResolvedValue(membership);
    prismaMock.notification.create.mockResolvedValue(notification);
    prismaMock.notification.findMany.mockResolvedValue([notification]);
    prismaMock.notification.findFirst.mockResolvedValue({
        id: NOTIFICATION_ID
        });
    prismaMock.notification.count.mockResolvedValue(1);
    prismaMock.notification.update.mockResolvedValue({
      ...notification,
      readAt: new Date()
    });
    prismaMock.notification.updateMany.mockResolvedValue({
      count: 2
    });
    prismaMock.notification.delete.mockResolvedValue(notification);
  });

  describe("createNotification", () => {
    it("creates a notification for an active organization member", async () => {
      const result = await createNotification({
        organizationId: ORGANIZATION_ID,
        recipientMembershipId: MEMBER_ID,
        title: "Test notification",
        message: "This is a test notification."
      });

      expect(result).toEqual(notification);

      expect(prismaMock.membership.findFirst).toHaveBeenCalledWith({
        where: {
          id: MEMBER_ID,
          organizationId: ORGANIZATION_ID,
          isActive: true,
          organization: { isActive: true }
        },
        select: { id: true }
      });

      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: {
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: MEMBER_ID,
          type: "GENERAL",
          title: "Test notification",
          message: "This is a test notification.",
          link: null
        }
      });
    });

    it("supports custom notification type and link", async () => {
      await createNotification({
        organizationId: ORGANIZATION_ID,
        recipientMembershipId: MEMBER_ID,
        type: "TASK_ASSIGNED",
        title: "Task assigned",
        message: "A task was assigned to you.",
        link: "/tasks/task-1"
      });

      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: "TASK_ASSIGNED",
          link: "/tasks/task-1"
        })
      });
    });

    it("rejects an inactive or invalid recipient", async () => {
      prismaMock.membership.findFirst.mockResolvedValue(null);

      await expect(
        createNotification({
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: MEMBER_ID,
          title: "Test",
          message: "Test message"
        })
      ).rejects.toThrow(
        "Notification recipient is not an active organization member."
      );

      expect(prismaMock.notification.create).not.toHaveBeenCalled();
    });
  });

  describe("listNotifications", () => {
    it("lists notifications for the requested member and organization", async () => {
      const result = await listNotifications({
        organizationId: ORGANIZATION_ID,
        recipientMembershipId: MEMBER_ID
      });

      expect(result).toEqual([notification]);

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith({
        where: {
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: MEMBER_ID
        },
        orderBy: { createdAt: "desc" },
        take: 20
      });
    });

    it("filters unread notifications", async () => {
      await listNotifications({
        organizationId: ORGANIZATION_ID,
        recipientMembershipId: MEMBER_ID,
        unreadOnly: true
      });

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId: ORGANIZATION_ID,
            recipientMembershipId: MEMBER_ID,
            readAt: null
          }
        })
      );
    });

    it("supports cursor pagination", async () => {
      await listNotifications({
        organizationId: ORGANIZATION_ID,
        recipientMembershipId: MEMBER_ID,
        cursor: "notification-cursor",
        limit: 10
      });

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith({
        where: {
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: MEMBER_ID
        },
        orderBy: { createdAt: "desc" },
        take: 10,
        skip: 1,
        cursor: { id: "notification-cursor" }
      });
    });

    it("caps the requested page size at 100", async () => {
      await listNotifications({
        organizationId: ORGANIZATION_ID,
        recipientMembershipId: MEMBER_ID,
        limit: 500
      });

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 100 })
      );
    });

    it("enforces a minimum page size of 1", async () => {
      await listNotifications({
        organizationId: ORGANIZATION_ID,
        recipientMembershipId: MEMBER_ID,
        limit: 0
      });

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 1 })
      );
    });
  });

  describe("getUnreadNotificationCount", () => {
    it("returns the unread notification count for a member", async () => {
      const result = await getUnreadNotificationCount(
        ORGANIZATION_ID,
        MEMBER_ID
      );

      expect(result).toBe(1);

      expect(prismaMock.notification.count).toHaveBeenCalledWith({
        where: {
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: MEMBER_ID,
          readAt: null
        }
      });
    });
  });

  describe("markNotificationAsRead", () => {
    it("marks the recipient's notification as read", async () => {
      const result = await markNotificationAsRead(
        ORGANIZATION_ID,
        MEMBER_ID,
        NOTIFICATION_ID
      );

      expect(result.readAt).toBeInstanceOf(Date);

      expect(prismaMock.notification.update).toHaveBeenCalledWith({
        where: { id: NOTIFICATION_ID },
        data: { readAt: expect.any(Date) }
      });
    });

    it("rejects a notification belonging to another member", async () => {
      prismaMock.notification.findFirst.mockResolvedValue(null);

      await expect(
        markNotificationAsRead(
          ORGANIZATION_ID,
          OTHER_MEMBER_ID,
          NOTIFICATION_ID
        )
      ).rejects.toThrow("Notification not found.");

      expect(prismaMock.notification.update).not.toHaveBeenCalled();
    });

    it("rejects a notification outside the requested organization", async () => {
      prismaMock.notification.findFirst.mockResolvedValue(null);

      await expect(
        markNotificationAsRead(
          "another-org",
          MEMBER_ID,
          NOTIFICATION_ID
        )
      ).rejects.toThrow("Notification not found.");
    });
  });

  describe("markAllNotificationsAsRead", () => {
    it("marks all unread notifications as read for the member", async () => {
      const result = await markAllNotificationsAsRead(
        ORGANIZATION_ID,
        MEMBER_ID
      );

      expect(result.count).toBe(2);

      expect(prismaMock.notification.updateMany).toHaveBeenCalledWith({
        where: {
          organizationId: ORGANIZATION_ID,
          recipientMembershipId: MEMBER_ID,
          readAt: null
        },
        data: { readAt: expect.any(Date) }
      });
    });
  });

  describe("deleteNotification", () => {
    it("deletes the recipient's notification", async () => {
      const result = await deleteNotification(
        ORGANIZATION_ID,
        MEMBER_ID,
        NOTIFICATION_ID
      );

      expect(result).toEqual(notification);

      expect(prismaMock.notification.delete).toHaveBeenCalledWith({
        where: { id: NOTIFICATION_ID }
      });
    });

    it("prevents deletion of another member's notification", async () => {
      prismaMock.notification.findFirst.mockResolvedValue(null);

      await expect(
        deleteNotification(
          ORGANIZATION_ID,
          OTHER_MEMBER_ID,
          NOTIFICATION_ID
        )
      ).rejects.toThrow("Notification not found.");

      expect(prismaMock.notification.delete).not.toHaveBeenCalled();
    });
  });
});
