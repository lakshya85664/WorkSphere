
import { prisma } from "../config/database";
import type { OrganizationRole } from "@prisma/client";
import type { Prisma } from "@prisma/client";

export interface CreateOrganizationInput {
  name: string;
  description?: string;
  logoUrl?: string;
}

export interface UpdateOrganizationInput {
  name?: string;
  description?: string | null;
  logoUrl?: string | null;
}

const createSlug = (name: string): string => {
  const slug = name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");

  return slug || "organization";
};

const generateUniqueSlug = async (
  name: string,
  tx: Prisma.TransactionClient
): Promise<string> => {
  const baseSlug = createSlug(name);

  let slug = baseSlug;
  let counter = 1;

  while (
    await tx.organization.findUnique({
      where: { slug },
      select: { id: true }
    })
  ) {
    counter += 1;
    slug = `${baseSlug}-${counter}`;
  }

  return slug;
};

// Create an organization and assign its creator as OWNER.
export const createOrganization = async (
  userId: string,
  input: CreateOrganizationInput
) => {
  return prisma.$transaction(async (tx) => {
    const slug = await generateUniqueSlug(input.name, tx);

    const organization = await tx.organization.create({
      data: {
        name: input.name.trim(),
        slug,
        description: input.description?.trim() || null,
        logoUrl: input.logoUrl || null
      }
    });

    const membership = await tx.membership.create({
      data: {
        organizationId: organization.id,
        userId,
        role: "OWNER"
      }
    });

    await tx.activityLog.create({
      data: {
        organizationId: organization.id,
        actorMembershipId: membership.id,
        action: "CREATED",
        entityType: "Organization",
        entityId: organization.id,
        description: `Organization "${organization.name}" was created.`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId: organization.id,
        actorMembershipId: membership.id,
        action: "ORGANIZATION_CREATED",
        resourceType: "Organization",
        resourceId: organization.id
      }
    });

    return {
      organization,
      membership
    };
  });
};

// List all active organizations belonging to a user.
export const getUserOrganizations = async (userId: string) => {
  return prisma.organization.findMany({
    where: {
      isActive: true,
      memberships: {
        some: {
          userId,
          isActive: true
        }
      }
    },
    include: {
      memberships: {
        where: {
          userId,
          isActive: true
        },
        select: {
          id: true,
          role: true,
          joinedAt: true
        }
      },
      _count: {
        select: {
          memberships: {
            where: {
              isActive: true
            }
          },
          projects: true
        }
      }
    },
    orderBy: {
      createdAt: "desc"
    }
  });
};

// Get one organization by its ID.
export const getOrganizationById = async (
  organizationId: string
) => {
  return prisma.organization.findFirst({
    where: {
      id: organizationId,
      isActive: true
    },
    include: {
      _count: {
        select: {
          memberships: {
            where: {
              isActive: true
            }
          },
          projects: true
        }
      }
    }
  });
};

// Update organization details and record the change.
export const updateOrganization = async (
  organizationId: string,
  actorMembershipId: string,
  input: UpdateOrganizationInput
) => {
  return prisma.$transaction(async (tx) => {
    const organization = await tx.organization.update({
      where: {
        id: organizationId
      },
      data: {
        ...(input.name !== undefined && {
          name: input.name.trim()
        }),
        ...(input.description !== undefined && {
          description: input.description?.trim() || null
        }),
        ...(input.logoUrl !== undefined && {
          logoUrl: input.logoUrl
        })
      }
    });

    await tx.activityLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "UPDATED",
        entityType: "Organization",
        entityId: organizationId,
        description: `Organization "${organization.name}" was updated.`
      }
    });

    await tx.auditLog.create({
      data: {
        organizationId,
        actorMembershipId,
        action: "ORGANIZATION_UPDATED",
        resourceType: "Organization",
        resourceId: organizationId
      }
    });

    return organization;
  });
};
