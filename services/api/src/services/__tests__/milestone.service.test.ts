
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityAction } from "@prisma/client";
import { prisma } from "../../config/database";
import {
  completeMilestone,
  createMilestone,
  listMilestones,
  updateMilestone
} from "../milestone.service";

vi.mock("../../config/database", () => ({
  prisma: {
    $transaction: vi.fn(),
    project: {
      findFirst: vi.fn()
    },
    milestone: {
      findMany: vi.fn()
    }
  }
}));

const tx = {
  project: {
    findFirst: vi.fn()
  },
  milestone: {
    create: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn()
  },
  activityLog: {
    create: vi.fn()
  },
  auditLog: {
    create: vi.fn()
  }
};

const sampleMilestone = {
  id: "milestone-1",
  organizationId: "org-1",
  projectId: "project-1",
  name: "Backend Development",
  completedAt: null
};

describe("Milestone service", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(prisma.$transaction).mockImplementation(
      async (callback: any) => callback(tx)
    );

    tx.project.findFirst.mockResolvedValue({
      id: "project-1",
      status: "ACTIVE"
    } as any);

    tx.milestone.create.mockResolvedValue(sampleMilestone as any);
    tx.milestone.findFirst.mockResolvedValue(sampleMilestone as any);
    tx.milestone.update.mockResolvedValue(sampleMilestone as any);
    tx.activityLog.create.mockResolvedValue({});
    tx.auditLog.create.mockResolvedValue({});
  });

  it("creates a milestone for an active project", async () => {
    const result = await createMilestone(
      "org-1",
      "project-1",
      "member-1",
      {
        name: "Backend Development",
        description: "Implement backend APIs"
      }
    );

    expect(result).toEqual(sampleMilestone);
    expect(tx.project.findFirst).toHaveBeenCalledWith({
      where: {
        id: "project-1",
        organizationId: "org-1"
      }
    });
    expect(tx.milestone.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: "org-1",
          projectId: "project-1",
          name: "Backend Development"
        })
      })
    );
    expect(tx.activityLog.create).toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "MILESTONE_CREATED",
          resourceId: "milestone-1"
        })
      })
    );
  });

  it("rejects milestone creation when the project does not exist", async () => {
    tx.project.findFirst.mockResolvedValue(null);

    await expect(
      createMilestone("org-1", "missing-project", "member-1", {
        name: "Backend Development"
      })
    ).rejects.toMatchObject({
      message: "Project not found",
      statusCode: 404
    });

    expect(tx.milestone.create).not.toHaveBeenCalled();
  });

  it("rejects milestone creation for an archived project", async () => {
    tx.project.findFirst.mockResolvedValue({
      id: "project-1",
      status: "ARCHIVED"
    } as any);

    await expect(
      createMilestone("org-1", "project-1", "member-1", {
        name: "Backend Development"
      })
    ).rejects.toMatchObject({
      message: "Cannot modify milestones of an archived project",
      statusCode: 400
    });

    expect(tx.milestone.create).not.toHaveBeenCalled();
  });

  it("lists milestones scoped to the organization and project", async () => {
    vi.mocked(prisma.project.findFirst).mockResolvedValue({
      id: "project-1"
    } as any);

    vi.mocked(prisma.milestone.findMany).mockResolvedValue([
      sampleMilestone
    ] as any);

    const result = await listMilestones("org-1", "project-1");

    expect(result).toHaveLength(1);
    expect(prisma.project.findFirst).toHaveBeenCalledWith({
      where: {
        id: "project-1",
        organizationId: "org-1"
      },
      select: { id: true }
    });
    expect(prisma.milestone.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: "org-1",
          projectId: "project-1"
        },
        orderBy: { createdAt: "asc" }
      })
    );
  });

  it("rejects listing milestones for a project outside the organization", async () => {
    vi.mocked(prisma.project.findFirst).mockResolvedValue(null);

    await expect(
      listMilestones("org-1", "other-project")
    ).rejects.toMatchObject({
      message: "Project not found",
      statusCode: 404
    });

    expect(prisma.milestone.findMany).not.toHaveBeenCalled();
  });

  it("updates a milestone and records activity and audit logs", async () => {
    const updated = {
      ...sampleMilestone,
      description: "Updated description"
    };
    tx.milestone.update.mockResolvedValue(updated as any);

    const result = await updateMilestone(
      "org-1",
      "project-1",
      "milestone-1",
      "member-1",
      { description: "Updated description" }
    );

    expect(result).toEqual(updated);
    expect(tx.milestone.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "milestone-1" },
        data: { description: "Updated description" }
      })
    );
    expect(tx.activityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: ActivityAction.UPDATED,
          entityId: "milestone-1"
        })
      })
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "MILESTONE_UPDATED",
          resourceId: "milestone-1"
        })
      })
    );
  });

  it("rejects updating a milestone that does not exist in the project", async () => {
    tx.milestone.findFirst.mockResolvedValue(null);

    await expect(
      updateMilestone(
        "org-1",
        "project-1",
        "missing-milestone",
        "member-1",
        { name: "Updated" }
      )
    ).rejects.toMatchObject({
      message: "Milestone not found",
      statusCode: 404
    });

    expect(tx.milestone.update).not.toHaveBeenCalled();
  });

  it("rejects updating milestones of an archived project", async () => {
    tx.project.findFirst.mockResolvedValue({
      id: "project-1",
      status: "ARCHIVED"
    } as any);

    await expect(
      updateMilestone(
        "org-1",
        "project-1",
        "milestone-1",
        "member-1",
        { name: "Updated" }
      )
    ).rejects.toMatchObject({
      message: "Cannot modify milestones of an archived project",
      statusCode: 400
    });

    expect(tx.milestone.update).not.toHaveBeenCalled();
  });

  it("completes a milestone and records completion logs", async () => {
    const completed = {
      ...sampleMilestone,
      completedAt: new Date()
    };
    tx.milestone.update.mockResolvedValue(completed as any);

    const result = await completeMilestone(
      "org-1",
      "project-1",
      "milestone-1",
      "member-1"
    );

    expect(result.completedAt).toBeInstanceOf(Date);
    expect(tx.milestone.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "milestone-1" },
        data: {
          completedAt: expect.any(Date)
        }
      })
    );
    expect(tx.activityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: ActivityAction.COMPLETED,
          entityId: "milestone-1"
        })
      })
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "MILESTONE_COMPLETED"
        })
      })
    );
  });

  it("rejects completing an already completed milestone", async () => {
    tx.milestone.findFirst.mockResolvedValue({
      ...sampleMilestone,
      completedAt: new Date()
    } as any);

    await expect(
      completeMilestone(
        "org-1",
        "project-1",
        "milestone-1",
        "member-1"
      )
    ).rejects.toMatchObject({
      message: "Milestone is already completed",
      statusCode: 400
    });

    expect(tx.milestone.update).not.toHaveBeenCalled();
  });

  it("rejects completing a milestone for an archived project", async () => {
    tx.project.findFirst.mockResolvedValue({
      id: "project-1",
      status: "ARCHIVED"
    } as any);

    await expect(
      completeMilestone(
        "org-1",
        "project-1",
        "milestone-1",
        "member-1"
      )
    ).rejects.toMatchObject({
      message: "Cannot modify milestones of an archived project",
      statusCode: 400
    });

    expect(tx.milestone.update).not.toHaveBeenCalled();
  });
});
