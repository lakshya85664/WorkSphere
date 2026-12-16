
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import {
  createOrganization,
  getUserOrganizations,
  getOrganizationById,
  updateOrganization
} from "../services/organization.service";

import { AuthError } from "../services/auth.service";

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  logoUrl: z.string().url().max(2048).optional()
});

const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  logoUrl: z.string().url().max(2048).nullable().optional()
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" }
);

// Create an organization.
export const create = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const auth = req.auth;

    if (!auth?.userId) {
      throw new AuthError("Authentication required", 401);
    }

    const parsed = createOrganizationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid organization data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const result = await createOrganization(
      auth.userId,
      parsed.data
    );

    res.status(201).json({
      success: true,
      message: "Organization created successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};

// List organizations belonging to the authenticated user.
export const list = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const auth = req.auth;

    if (!auth?.userId) {
      throw new AuthError("Authentication required", 401);
    }

    const organizations = await getUserOrganizations(auth.userId);

    res.status(200).json({
      success: true,
      data: { organizations }
    });
  } catch (error) {
    next(error);
  }
};

// Get organization details.
export const getById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const organizationId = req.params.organizationId;

    if (typeof organizationId !== "string") {
      throw new AuthError("Invalid organization ID", 400);
    }

    const organization = await getOrganizationById(organizationId);

    if (!organization) {
      throw new AuthError("Organization not found", 404);
    }

    res.status(200).json({
      success: true,
      data: { organization }
    });
  } catch (error) {
    next(error);
  }
};

// Update organization details.
export const update = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const auth = req.auth;
    const membership = req.membership;
    const organizationId = req.params.organizationId;

    if (!auth?.userId || !membership) {
      throw new AuthError("Authentication required", 401);
    }

    if (typeof organizationId !== "string") {
      throw new AuthError("Invalid organization ID", 400);
    }

    const parsed = updateOrganizationSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid organization update data",
        errors: parsed.error.flatten()
      });
      return;
    }

    const organization = await updateOrganization(
      organizationId,
      membership.id,
      parsed.data
    );

    res.status(200).json({
      success: true,
      message: "Organization updated successfully",
      data: { organization }
    });
  } catch (error) {
    next(error);
  }
};
