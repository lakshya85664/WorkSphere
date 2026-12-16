
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";

import { env } from "../config/env";
import { prisma } from "../config/database";
import { verifyAccessToken } from "../utils/tokens";

let io: Server | null = null;

export function initializeSocketServer(server: HttpServer) {
  io = new Server(server, {
    cors: {
      origin: env.FRONTEND_URL,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (typeof token !== "string" || !token.trim()) {
        return next(new Error("Authentication required"));
      }

      const decoded = verifyAccessToken(token);

      socket.data.userId = decoded.sub;
      next();
    } catch {
      next(new Error("Invalid or expired access token"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("organization:join", async (payload: unknown) => {
      try {
        if (
          !payload ||
          typeof payload !== "object" ||
          !("organizationId" in payload) ||
          typeof payload.organizationId !== "string"
        ) {
          socket.emit("organization:error", {
            message: "A valid organization ID is required.",
          });
          return;
        }

        const organizationId = payload.organizationId;

        const membership = await prisma.membership.findFirst({
          where: {
            userId: socket.data.userId,
            organizationId,
            isActive: true,
            organization: { isActive: true },
            user: { isActive: true },
          },
          select: { id: true },
        });

        if (!membership) {
          socket.emit("organization:error", {
            message: "You do not have access to this organization.",
          });
          return;
        }

        const room = `organization:${organizationId}`;

        // Leave other organization rooms before joining this one.
        for (const joinedRoom of socket.rooms) {
          if (joinedRoom.startsWith("organization:")) {
            await socket.leave(joinedRoom);
          }
        }

        await socket.join(room);

        socket.emit("organization:joined", {
          organizationId,
        });
      } catch (error) {
        console.error("Socket organization join failed:", error);

        socket.emit("organization:error", {
          message: "Unable to join organization updates.",
        });
      }
    });
  });

  console.log("Socket.IO server initialized.");

  return io;
}

export function emitToOrganization(
  organizationId: string,
  event: string,
  payload: unknown
) {
  io?.to(`organization:${organizationId}`).emit(event, payload);
}

export async function closeSocketServer() {
  if (!io) return;

  await new Promise<void>((resolve) => {
    io!.close(() => resolve());
  });

  io = null;
}
