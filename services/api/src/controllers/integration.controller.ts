import { Request, Response, NextFunction } from "express";
import {
  createIntegration,
  listIntegrations,
  updateIntegration,
  deleteIntegration,
  IntegrationError,
} from "../services/integration.service";

function getContext(req: Request) {
  if (!req.membership) {
    throw new IntegrationError("Organization context required.", 403);
  }

  return {
    organizationId: req.membership.organizationId,
    membershipId: req.membership.id,
  };
}

function handleError(
  error: unknown,
  next: NextFunction
) {
  if (error instanceof IntegrationError) {
    return {
      status: error.statusCode,
      message: error.message,
    };
  }

  next(error);
  return null;
}

export async function create(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const context = getContext(req);

    const integration = await createIntegration({
      ...context,
      name: req.body.name,
      provider: req.body.provider,
      baseUrl: req.body.baseUrl,
      configuration: req.body.configuration,
    });

    return res.status(201).json({
      success: true,
      data: { integration },
    });
  } catch (error) {
    const result = handleError(error, next);
    if (result) return res.status(result.status).json({
      success: false,
      message: result.message,
    });
  }
}

export async function list(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const context = getContext(req);
    const integrations = await listIntegrations(
      context.organizationId,
      context.membershipId
    );

    return res.json({
      success: true,
      data: { integrations },
    });
  } catch (error) {
    const result = handleError(error, next);
    if (result) return res.status(result.status).json({
      success: false,
      message: result.message,
    });
  }
}

export async function update(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const context = getContext(req);

    const integration = await updateIntegration(
      context.organizationId,
      context.membershipId,
      String(req.params.integrationId),
      req.body
    );

    return res.json({
      success: true,
      data: { integration },
    });
  } catch (error) {
    const result = handleError(error, next);
    if (result) return res.status(result.status).json({
      success: false,
      message: result.message,
    });
  }
}

export async function remove(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const context = getContext(req);

    await deleteIntegration(
      context.organizationId,
      context.membershipId,
      String(req.params.integrationId),
    );

    return res.json({
      success: true,
      message: "Integration deleted successfully.",
    });
  } catch (error) {
    const result = handleError(error, next);
    if (result) return res.status(result.status).json({
      success: false,
      message: result.message,
    });
  }
}