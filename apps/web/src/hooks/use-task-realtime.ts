
"use client";

import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";

import { getAccessToken } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { useOrganization } from "@/context/organization-context";

export interface TaskRealtimeEvent {
  eventId: string;
  organizationId: string;
  actorMembershipId: string;
  taskId: string;
  eventType: "TASK_CREATED" | "TASK_UPDATED" | "TASK_DELETED";
  occurredAt: string;
}

interface UseTaskRealtimeOptions {
  onTaskEvent: (event: TaskRealtimeEvent) => void;
}

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000";

export function useTaskRealtime({
  onTaskEvent,
}: UseTaskRealtimeOptions) {
  const { user } = useAuth();
  const { selectedOrganization } = useOrganization();

  const callbackRef = useRef(onTaskEvent);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    callbackRef.current = onTaskEvent;
  }, [onTaskEvent]);

  const organizationId = selectedOrganization?.id;

  useEffect(() => {
    if (!user || !organizationId) return;

    const token = getAccessToken();

    if (!token) {
      console.warn("Socket.IO not started: access token unavailable.");
      return;
    }

    const socket = io(SOCKET_URL, {
      auth: { token },
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("organization:join", { organizationId });
    });

    socket.on("organization:joined", (payload: {
      organizationId: string;
    }) => {
      if (payload.organizationId === organizationId) {
        console.info("Joined real-time organization room.");
      }
    });

    socket.on("organization:error", (payload: {
      message: string;
    }) => {
      console.warn("Organization real-time access:", payload.message);
    });

    socket.on("task:event", (event: TaskRealtimeEvent) => {
      if (event.organizationId !== organizationId) return;

      callbackRef.current(event);
    });

    socket.on("connect_error", (error) => {
      console.warn("Socket.IO connection error:", error.message);
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();

      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [user, organizationId]);

  return {
    connected: socketRef.current?.connected ?? false,
  };
}
