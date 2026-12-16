
import { Request, Response } from "express";
import {
  listWebhookDeliveries,
  WebhookDeliveryError,
} from "../services/webhook-delivery.service";

export async function listDeliveries(req: Request, res: Response) {
  try {
    if (!req.membership) {
      return res.status(403).json({
        success: false,
        message: "Organization membership required.",
      });
    }

    const rawLimit = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 50;

    const deliveries = await listWebhookDeliveries(
      req.membership.organizationId,
      req.membership.id,
      limit
    );

    return res.status(200).json({
      success: true,
      data: deliveries,
    });
  } catch (error) {
    if (error instanceof WebhookDeliveryError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Webhook delivery history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load webhook delivery history.",
    });
  }
}
