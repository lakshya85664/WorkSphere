
import { Prisma } from "@prisma/client";
import { prisma } from "../config/database";

export class IntegrationError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "IntegrationError";
  }
}

type CreateIntegrationInput = {
  organizationId: string;
  membershipId: string;
  name: string;
  provider: string;
  baseUrl?: string;
  configuration?: Prisma.InputJsonValue;
};

type UpdateIntegrationInput = {
  name?: string;
  status?: "ACTIVE" | "INACTIVE";
  baseUrl?: string | null;
  configuration?: Prisma.InputJsonValue | null;
};

async function verifyOrganizationMembership(
  organizationId: string,
  membershipId: string
) {
  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      organizationId,
    },
  });

  if (!membership) {
    throw new IntegrationError("Organization membership not found.", 403);
  }
}

export async function createIntegration(
  input: CreateIntegrationInput
) {
  await verifyOrganizationMembership(
    input.organizationId,
    input.membershipId
  );

  if (!input.name.trim() || !input.provider.trim()) {
    throw new IntegrationError("Name and provider are required.");
  }

  return prisma.integration.create({
    data: {
      organizationId: input.organizationId,
      name: input.name.trim(),
      provider: input.provider.trim(),
      baseUrl: input.baseUrl || null,
      configuration: input.configuration ?? undefined,
      createdByMembershipId: input.membershipId,
    },
  });
}

export async function listIntegrations(
  organizationId: string,
  membershipId: string
) {
  await verifyOrganizationMembership(organizationId, membershipId);

  return prisma.integration.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
  });
}

export async function updateIntegration(
  organizationId: string,
  membershipId: string,
  integrationId: string,
  input: UpdateIntegrationInput
) {
  await verifyOrganizationMembership(organizationId, membershipId);

  const existing = await prisma.integration.findFirst({
    where: { id: integrationId, organizationId },
  });

  if (!existing) {
    throw new IntegrationError("Integration not found.", 404);
  }

  return prisma.integration.update({
    where: { id: integrationId },
    data: {
      ...(input.name !== undefined && { name: input.name.trim() }),
      ...(input.status !== undefined && { status: input.status }),
      ...(input.baseUrl !== undefined && { baseUrl: input.baseUrl }),
      ...(input.configuration !== undefined && {
        configuration:
            input.configuration === null
            ? Prisma.DbNull
            : input.configuration,
        }),
    },
  });
}

export async function deleteIntegration(
  organizationId: string,
  membershipId: string,
  integrationId: string
) {
  await verifyOrganizationMembership(organizationId, membershipId);

  const existing = await prisma.integration.findFirst({
    where: { id: integrationId, organizationId },
  });

  if (!existing) {
    throw new IntegrationError("Integration not found.", 404);
  }

  await prisma.integration.delete({
    where: { id: integrationId },
  });

  return { deleted: true };
}
