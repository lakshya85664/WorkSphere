
import type { OrganizationRole } from "@prisma/client";

export {};

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        email: string;
      };

      membership?: {
        id: string;
        organizationId: string;
        role: OrganizationRole;
      };
    }
  }
}
