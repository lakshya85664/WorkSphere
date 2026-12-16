import { randomBytes } from "crypto";

import { prisma } from "../config/database";
import { encryptSecret } from "../utils/encryption";
import {
  validateAllowedWebhookUrl,
} from "../utils/webhook-security";

export class WebhookError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "WebhookError";
  }
}

type CreateWebhookInput = {
  organizationId: string;
  membershipId: string;
  integrationId?: string;
  name: string;
  url: string;
  events: string[];
};

const publicWebhookSelect = {
  id: true,
  organizationId: true,
  integrationId: true,
  name: true,
  url: true,
  events: true,
  isActive: true,
  createdByMembershipId: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function verifyMembership(
  organizationId: string,
  membershipId: string
) {
  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      organizationId,
      isActive: true,
      organization: {
        isActive: true,
      },
      user: {
        isActive: true,
      },
    },
  });

  if (!membership) {
    throw new WebhookError(
      "Organization membership not found.",
      403
    );
  }
}

function validateWebhookUrl(value: string) {
  try {
    return validateAllowedWebhookUrl(value);
  } catch (error) {
    throw new WebhookError(
      error instanceof Error
        ? error.message
        : "Invalid webhook destination."
    );
  }
}

export async function createWebhook(
  input: CreateWebhookInput
) {
  await verifyMembership(
    input.organizationId,
    input.membershipId
  );

  if (!input.name.trim()) {
    throw new WebhookError(
      "Webhook name is required."
    );
  }

  if (!input.events.length) {
    throw new WebhookError(
      "At least one webhook event is required."
    );
  }

  const url = validateWebhookUrl(input.url);

  if (input.integrationId) {
    const integration =
      await prisma.integration.findFirst({
        where: {
          id: input.integrationId,
          organizationId: input.organizationId,
        },
      });

    if (!integration) {
      throw new WebhookError(
        "Integration not found.",
        404
      );
    }
  }

  const secret = randomBytes(32).toString("hex");

  const webhook = await prisma.webhook.create({
    data: {
      organizationId: input.organizationId,
      integrationId: input.integrationId ?? null,
      name: input.name.trim(),
      url,
      events: [...new Set(input.events)],
      secretEncrypted: encryptSecret(secret),
      createdByMembershipId: input.membershipId,
    },
    select: publicWebhookSelect,
  });

  return {
    webhook,
    signingSecret: secret,
  };
}

export async function listWebhooks(
  organizationId: string,
  membershipId: string
) {
  await verifyMembership(
    organizationId,
    membershipId
  );

  return prisma.webhook.findMany({
    where: {
      organizationId,
    },
    orderBy: {
      createdAt: "desc",
    },
    select: publicWebhookSelect,
  });
}

export async function updateWebhook(
  organizationId: string,
  membershipId: string,
  webhookId: string,
  input: {
    name?: string;
    url?: string;
    events?: string[];
    isActive?: boolean;
  }
) {
  await verifyMembership(
    organizationId,
    membershipId
  );

  const existing = await prisma.webhook.findFirst({
    where: {
      id: webhookId,
      organizationId,
    },
  });

  if (!existing) {
    throw new WebhookError(
      "Webhook not found.",
      404
    );
  }

  if (
    input.name !== undefined &&
    !input.name.trim()
  ) {
    throw new WebhookError(
      "Webhook name is required."
    );
  }

  if (
    input.events &&
    input.events.length === 0
  ) {
    throw new WebhookError(
      "At least one webhook event is required."
    );
  }

  return prisma.webhook.update({
    where: {
      id: webhookId,
    },

    data: {
      ...(input.name !== undefined && {
        name: input.name.trim(),
      }),

      ...(input.url !== undefined && {
        url: validateWebhookUrl(input.url),
      }),

      ...(input.events !== undefined && {
        events: [...new Set(input.events)],
      }),

      ...(input.isActive !== undefined && {
        isActive: input.isActive,
      }),
    },

    select: publicWebhookSelect,
  });
}

export async function deleteWebhook(
  organizationId: string,
  membershipId: string,
  webhookId: string
) {
  await verifyMembership(
    organizationId,
    membershipId
  );

  const existing = await prisma.webhook.findFirst({
    where: {
      id: webhookId,
      organizationId,
    },
  });

  if (!existing) {
    throw new WebhookError(
      "Webhook not found.",
      404
    );
  }

  await prisma.webhook.delete({
    where: {
      id: webhookId,
    },
  });

  return {
    deleted: true,
  };
}