
import { createHmac, randomUUID } from "crypto";
import { prisma } from "../config/database";
import { decryptSecret } from "../utils/encryption";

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

function createSignature(payload: string, secret: string) {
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

  const deliveryPayload = JSON.stringify({
    id: randomUUID(),
    type: eventType,
    occurredAt: new Date().toISOString(),
    data: payload,
  });

  const signingSecret = decryptSecret(webhook.secretEncrypted);

const signature = createSignature(
  deliveryPayload,
  signingSecret
);

  const delivery = await prisma.webhookDelivery.create({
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
  let responseBody: string | null = null;

  while (attempts < MAX_ATTEMPTS) {
    attempts++;

    try {
      const response = await fetch(webhook.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-WorkSphere-Event": eventType,
          "X-WorkSphere-Delivery": delivery.id,
          "X-WorkSphere-Signature": `sha256=${signature}`,
        },
        body: deliveryPayload,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      responseStatus = response.status;
      responseBody = (await response.text()).slice(0, 2000);

      if (response.ok) {
        await prisma.webhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: "DELIVERED",
            attempts,
            responseStatus,
            responseBody,
            deliveredAt: new Date(),
            nextAttemptAt: null,
            errorMessage: null,
          },
        });

        return {
          deliveryId: delivery.id,
          status: "DELIVERED",
          attempts,
        };
      }

      lastError = `Webhook returned HTTP ${response.status}`;
    } catch (error) {
      lastError =
        error instanceof Error ? error.message : "Delivery failed";
    }

    if (attempts < MAX_ATTEMPTS) {
      const delayMs = Math.min(
        1000 * 2 ** (attempts - 1),
        30000
      );

      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  await prisma.webhookDelivery.update({
    where: { id: delivery.id },
    data: {
      status: "FAILED",
      attempts,
      responseStatus,
      responseBody,
      errorMessage: lastError,
      nextAttemptAt: null,
    },
  });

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

  return results.map((result) =>
    result.status === "fulfilled"
      ? result.value
      : {
          status: "ERROR",
          error:
            result.reason instanceof Error
              ? result.reason.message
              : "Unknown delivery error",
        }
  );
}

export async function listWebhookDeliveries(
  organizationId: string,
  membershipId: string,
  limit = 50
) {
  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      organizationId,
    },
  });

  if (!membership) {
    throw new WebhookDeliveryError(
      "Organization membership not found.",
      403
    );
  }

  return prisma.webhookDelivery.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 100),
  });
}
