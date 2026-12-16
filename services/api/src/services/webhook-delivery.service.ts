import {
  createHmac,
  randomUUID,
} from "crypto";

import { prisma } from "../config/database";
import { decryptSecret } from "../utils/encryption";

import {
  validateAllowedWebhookUrl,
} from "../utils/webhook-security";

import {
  webhookDeliveriesTotal,
} from "../observability/metrics";

import {
  logger,
} from "../observability/logger";

const MAX_ATTEMPTS = 5;
const REQUEST_TIMEOUT_MS = 10000;

export class WebhookDeliveryError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "WebhookDeliveryError";
  }
}

type PublishWebhookEventInput = {
  organizationId: string;
  eventType: string;
  payload: Record<string, unknown>;
};

function createSignature(
  payload: string,
  secret: string
) {
  return createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
}

async function deliverWebhook(
  webhook: {
    id: string;
    organizationId: string;
    url: string;
    secretEncrypted: string | null;
  },
  eventType: string,
  payload: Record<string, unknown>
) {
  if (!webhook.secretEncrypted) {
    throw new WebhookDeliveryError(
      "Webhook signing secret is not configured."
    );
  }

  const approvedUrl = validateAllowedWebhookUrl(
    webhook.url
  );

  const deliveryPayload = JSON.stringify({
    id: randomUUID(),
    type: eventType,
    occurredAt: new Date().toISOString(),
    data: payload,
  });

  const signingSecret = decryptSecret(
    webhook.secretEncrypted
  );

  const signature = createSignature(
    deliveryPayload,
    signingSecret
  );

  const delivery =
    await prisma.webhookDelivery.create({
      data: {
        organizationId: webhook.organizationId,
        webhookId: webhook.id,
        eventType,
        payload: JSON.parse(deliveryPayload),
        status: "PENDING",
      },
    });

  let attempts = 0;
  let lastError: string | null = null;
  let responseStatus: number | null = null;

  while (attempts < MAX_ATTEMPTS) {
    attempts++;

    try {
      const response = await fetch(
        approvedUrl,
        {
          method: "POST",

          redirect: "error",

          headers: {
            "Content-Type": "application/json",
            "X-WorkSphere-Event": eventType,
            "X-WorkSphere-Delivery": delivery.id,
            "X-WorkSphere-Signature":
              `sha256=${signature}`,
          },

          body: deliveryPayload,

          signal: AbortSignal.timeout(
            REQUEST_TIMEOUT_MS
          ),
        }
      );

      responseStatus = response.status;

      // Do not download or store response bodies.
      await response.body?.cancel().catch(
        () => undefined
      );

      if (response.ok) {
        await prisma.webhookDelivery.update({
          where: {
            id: delivery.id,
          },

          data: {
            status: "DELIVERED",
            attempts,
            responseStatus,
            responseBody: null,
            deliveredAt: new Date(),
            nextAttemptAt: null,
            errorMessage: null,
          },
        });

        webhookDeliveriesTotal.inc({
          outcome: "delivered",
        });

        logger.info(
          {
            deliveryId: delivery.id,
            attempts,
            responseStatus,
          },
          "Webhook delivered successfully"
        );

        return {
          deliveryId: delivery.id,
          status: "DELIVERED",
          attempts,
        };
      }

      lastError =
        `Webhook returned HTTP ${response.status}`;
    } catch {
      lastError =
        "Webhook request failed or timed out.";
    }

    logger.warn(
      {
        deliveryId: delivery.id,
        attempts,
        maxAttempts: MAX_ATTEMPTS,
      },
      "Webhook delivery attempt failed"
    );

    if (attempts < MAX_ATTEMPTS) {
      const delayMs = Math.min(
        1000 * 2 ** (attempts - 1),
        30000
      );

      await new Promise((resolve) =>
        setTimeout(resolve, delayMs)
      );
    }
  }

  await prisma.webhookDelivery.update({
    where: {
      id: delivery.id,
    },

    data: {
      status: "FAILED",
      attempts,
      responseStatus,
      responseBody: null,
      errorMessage: lastError,
      nextAttemptAt: null,
    },
  });

  webhookDeliveriesTotal.inc({
    outcome: "failed",
  });

  logger.error(
    {
      deliveryId: delivery.id,
      attempts,
      responseStatus,
    },
    "Webhook delivery failed permanently"
  );

  return {
    deliveryId: delivery.id,
    status: "FAILED",
    attempts,
    error: lastError,
  };
}

export async function publishWebhookEvent(
  input: PublishWebhookEventInput
) {
  const webhooks = await prisma.webhook.findMany({
    where: {
      organizationId: input.organizationId,
      isActive: true,

      events: {
        has: input.eventType,
      },
    },
  });

  const results = await Promise.allSettled(
    webhooks.map((webhook) =>
      deliverWebhook(
        webhook,
        input.eventType,
        input.payload
      )
    )
  );

  return results.map((result) => {
    if (result.status === "fulfilled") {
      return result.value;
    }

    webhookDeliveriesTotal.inc({
      outcome: "error",
    });

    logger.warn(
      "Webhook delivery rejected or unavailable"
    );

    return {
      status: "ERROR",
      error: "Webhook delivery could not be completed.",
    };
  });
}

export async function listWebhookDeliveries(
  organizationId: string,
  membershipId: string,
  limit = 50
) {
  const membership =
    await prisma.membership.findFirst({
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
    throw new WebhookDeliveryError(
      "Organization membership not found.",
      403
    );
  }

  const safeLimit = Number.isFinite(limit)
    ? Math.min(
        Math.max(Math.floor(limit), 1),
        100
      )
    : 50;

  return prisma.webhookDelivery.findMany({
    where: {
      organizationId,
    },

    orderBy: {
      createdAt: "desc",
    },

    take: safeLimit,
  });
}