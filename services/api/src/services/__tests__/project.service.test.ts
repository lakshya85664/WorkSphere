
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityAction } from "@prisma/client";
import { prisma } from "../../config/database";
import { AuthError } from "../auth.service";
import {
  archiveProject,
  createProject,
  getProjectById,
  listProjects,
  updateProject
} from "../project.service";

vi.mock("../../config/database", () => ({
  prisma: {
    $transaction: vi.fn(),
    project: {
      findMany: vi.fn(),
      findFirst: vi.fn()
    }
  }
}));

const tx = {
  project: {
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

const sampleProject = {
  id: "project-1",
  organizationId: "org-1",
  name: "WorkSphere",
  status: "ACTIVE"
};

describe("Project service", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(prisma.$transaction).mockImplementation(
      async (callback: any) => callback(tx)
    );

    tx.project.create.mockResolvedValue(sampleProject as any);
    tx.project.findFirst.mockResolvedValue(sampleProject as any);
    tx.project.update.mockResolvedValue(sampleProject as any);
    tx.activityLog.create.mockResolvedValue({});
    tx.auditLog.create.mockResolvedValue({});
  });

  it("creates a project with default PLANNING status", async () => {
    const result = await createProject("org-1", "member-1", {
      name: "WorkSphere"
    });

    expect(result).toEqual(sampleProject);
    expect(tx.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: "org-1",
          name: "WorkSphere",
          status: "PLANNING",
          createdByMembershipId: "member-1"
        })
      })
    );
    expect(tx.activityLog.create).toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "PROJECT_CREATED",
          resourceId: "project-1"
        })
      })
    );
  });

  it("creates a project with supplied dates and status", async () => {
    await createProject("org-1", "member-1", {
      name: "Delivery",
      status: "ACTIVE",
      startDate: "2026-12-15T00:00:00.000Z",
      dueDate: "2027-03-31T00:00:00.000Z"
    });

    expect(tx.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "ACTIVE",
          startDate: new Date("2026-12-15T00:00:00.000Z"),
          dueDate: new Date("2027-03-31T00:00:00.000Z")
        })
      })
    );
  });

  it("lists projects within the organization and excludes archived projects by default", async () => {
    vi.mocked(prisma.project.findMany).mockResolvedValue([
      sampleProject
    ] as any);

    const result = await listProjects("org-1");

    expect(result).toHaveLength(1);
    expect(prisma.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: "org-1",
          status: { not: "ARCHIVED" }
        },
        orderBy: { createdAt: "desc" }
      })
    );
  });

  it("filters projects by an explicitly supplied status", async () => {
    vi.mocked(prisma.project.findMany).mockResolvedValue([] as any);

    await listProjects("org-1", "ARCHIVED");

    expect(prisma.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: "org-1",
          status: "ARCHIVED"
        }
      })
    );
  });

  it("gets a project scoped to its organization", async () => {
    vi.mocked(prisma.project.findFirst).mockResolvedValue(
      sampleProject as any
    );

    const result = await getProjectById("org-1", "project-1");

    expect(result).toEqual(sampleProject);
    expect(prisma.project.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "project-1",
          organizationId: "org-1"
        },
        include: expect.objectContaining({
          milestones: expect.any(Object)
        })
      })
    );
  });

  it("updates a project and records activity and audit logs", async () => {
    const updatedProject = {
      ...sampleProject,
      description: "Updated description"
    };
    tx.project.update.mockResolvedValue(updatedProject as any);

    const result = await updateProject(
      "org-1",
      "project-1",
      "member-1",
      { description: "Updated description" }
    );

    expect(result).toEqual(updatedProject);
    expect(tx.project.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "project-1" },
        data: { description: "Updated description" }
      })
    );
    expect(tx.activityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: ActivityAction.UPDATED,
          entityId: "project-1"
        })
      })
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "PROJECT_UPDATED",
          resourceId: "project-1"
        })
      })
    );
  });

  it("rejects updating a project that does not exist in the organization", async () => {
    tx.project.findFirst.mockResolvedValue(null);

    await expect(
      updateProject("org-1", "missing-project", "member-1", {
        name: "Updated"
      })
    ).rejects.toMatchObject({
      message: "Project not found",
      statusCode: 404
    });

    expect(tx.project.update).not.toHaveBeenCalled();
  });

  it("archives a project and records the audit event", async () => {
    tx.project.update.mockResolvedValue({
      ...sampleProject,
      status: "ARCHIVED"
    } as any);

    const result = await archiveProject(
      "org-1",
      "project-1",
      "member-1"
    );

    expect(result.status).toBe("ARCHIVED");
    expect(tx.project.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "project-1" },
        data: { status: "ARCHIVED" }
      })
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "PROJECT_ARCHIVED"
        })
      })
    );
  });

  it("rejects archiving a project that does not exist", async () => {
    tx.project.findFirst.mockResolvedValue(null);

    await expect(
      archiveProject("org-1", "missing-project", "member-1")
    ).rejects.toMatchObject({
      message: "Project not found",
      statusCode: 404
    });
  });

  it("rejects archiving an already archived project", async () => {
    tx.project.findFirst.mockResolvedValue({
      ...sampleProject,
      status: "ARCHIVED"
    } as any);

    await expect(
      archiveProject("org-1", "project-1", "member-1")
    ).rejects.toMatchObject({
      message: "Project is already archived",
      statusCode: 400
    });

    expect(tx.project.update).not.toHaveBeenCalled();
  });
});
