
import { Request, Response } from "express";
import {
  createWebhook,
  deleteWebhook,
  listWebhooks,
  updateWebhook,
  WebhookError,
} from "../services/webhook.service";

function getContext(req: Request) {
  if (!req.membership) {
    throw new WebhookError("Organization membership required.", 403);
  }

  return {
    organizationId: req.membership.organizationId,
    membershipId: req.membership.id,
  };
}

function handleError(error: unknown, res: Response) {
  if (error instanceof WebhookError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  console.error("Webhook controller error:", error);

  return res.status(500).json({
    success: false,
    message: "An unexpected webhook error occurred.",
  });
}

export async function create(req: Request, res: Response) {
  try {
    const context = getContext(req);

    const result = await createWebhook({
      ...context,
      integrationId: req.body.integrationId,
      name: req.body.name,
      url: req.body.url,
      events: req.body.events,
    });

    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return handleError(error, res);
  }
}

export async function list(req: Request, res: Response) {
  try {
    const context = getContext(req);
    const webhooks = await listWebhooks(
      context.organizationId,
      context.membershipId
    );

    return res.status(200).json({
      success: true,
      data: webhooks,
    });
  } catch (error) {
    return handleError(error, res);
  }
}

export async function update(req: Request, res: Response) {
  try {
    const context = getContext(req);

    const webhook = await updateWebhook(
      context.organizationId,
      context.membershipId,
      String(req.params.webhookId),
      {
        name: req.body.name,
        url: req.body.url,
        events: req.body.events,
        isActive: req.body.isActive,
      }
    );

    return res.status(200).json({
      success: true,
      data: webhook,
    });
  } catch (error) {
    return handleError(error, res);
  }
}

export async function remove(req: Request, res: Response) {
  try {
    const context = getContext(req);

    const result = await deleteWebhook(
      context.organizationId,
      context.membershipId,
      String(req.params.webhookId)
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return handleError(error, res);
  }
}
