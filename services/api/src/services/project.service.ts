
import { ActivityAction, ProjectStatus, Prisma } from "@prisma/client";
import { prisma } from "../config/database";
import { AuthError } from "./auth.service";

export interface CreateProjectInput {
  name: string;
  description?: string;
  status?: ProjectStatus;
  startDate?: string | null;
  dueDate?: string | null;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
  status?: ProjectStatus;
  startDate?: string | null;
  dueDate?: string | null;
}

const projectInclude = {
  _count: {
    select: {
      milestones: true,
      tasks: true
    }
  },
  createdBy: {
    select: {
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  }
} satisfies Prisma.ProjectInclude;

export const createProject = async (
  organizationId: string,
  actorMembershipId: string,
  input: CreateProjectInput
) => {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        organizationId,
        name: input.name,
        description: input.description,
        status: input.status ?? "PLANNING",
        startDate: input.startDate ? new Date(input.startDate) : null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        createdByMembershipId: actorMembershipId
      },
      include: projectInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.CREATED,
        entityType: "PROJECT",
        entityId: project.id,
        description: `Project "${project.name}" created`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "PROJECT_CREATED",
        resourceType: "PROJECT",
        resourceId: project.id
      }
    });

    return project;
  });
};

export const listProjects = async (
  organizationId: string,
  status?: ProjectStatus
) => {
  return prisma.project.findMany({
    where: {
      organizationId,
      status: status ?? { not: "ARCHIVED" }
    },
    include: projectInclude,
    orderBy: {
      createdAt: "desc"
    }
  });
};

export const getProjectById = async (
  organizationId: string,
  projectId: string
) => {
  return prisma.project.findFirst({
    where: {
      id: projectId,
      organizationId
    },
    include: {
      ...projectInclude,
      milestones: {
        orderBy: {
          createdAt: "asc"
        }
      }
    }
  });
};

export const updateProject = async (
  organizationId: string,
  projectId: string,
  actorMembershipId: string,
  input: UpdateProjectInput
) => {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.project.findFirst({
      where: { id: projectId, organizationId }
    });

    if (!existing) {
      throw new AuthError("Project not found", 404);
    }

    const updated = await tx.project.update({
      where: { id: projectId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.startDate !== undefined
          ? { startDate: input.startDate ? new Date(input.startDate) : null }
          : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: input.dueDate ? new Date(input.dueDate) : null }
          : {})
      },
      include: projectInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.UPDATED,
        entityType: "PROJECT",
        entityId: projectId,
        description: `Project "${updated.name}" updated`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "PROJECT_UPDATED",
        resourceType: "PROJECT",
        resourceId: projectId
      }
    });

    return updated;
  });
};

export const archiveProject = async (
  organizationId: string,
  projectId: string,
  actorMembershipId: string
) => {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.project.findFirst({
      where: { id: projectId, organizationId }
    });

    if (!existing) {
      throw new AuthError("Project not found", 404);
    }

    if (existing.status === "ARCHIVED") {
      throw new AuthError("Project is already archived", 400);
    }

    const updated = await tx.project.update({
      where: { id: projectId },
      data: { status: "ARCHIVED" },
      include: projectInclude
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: ActivityAction.UPDATED,
        entityType: "PROJECT",
        entityId: projectId,
        description: `Project "${updated.name}" archived`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "PROJECT_ARCHIVED",
        resourceType: "PROJECT",
        resourceId: projectId
      }
    });

    return updated;
  });
};
