
import { randomUUID } from "node:crypto";
import { Queue } from "bullmq";
import { redisConnection } from "../config/redis";

export type TaskEventType = "TASK_CREATED" | "TASK_UPDATED" | "TASK_DELETED";

export interface TaskEvent {
  eventId: string;
  organizationId: string;
  actorMembershipId: string;
  taskId: string;
  eventType: TaskEventType;
  occurredAt: string;
}

export const TASK_EVENTS_QUEUE = "worksphere-task-events";

export const taskEventsQueue = new Queue<TaskEvent>(
  TASK_EVENTS_QUEUE,
  {
    connection: redisConnection,
    defaultJobOptions: {
      attempts: 5,
      backoff: {
        type: "exponential",
        delay: 1000,
      },
      removeOnComplete: {
        age: 86400,
        count: 1000,
      },
      removeOnFail: false,
    },
  }
);

export async function enqueueTaskEvent(
  input: Omit<TaskEvent, "eventId" | "occurredAt">
) {
  const event: TaskEvent = {
    ...input,
    eventId: randomUUID(),
    occurredAt: new Date().toISOString(),
  };

  await taskEventsQueue.add(input.eventType, event, {
    jobId: event.eventId,
  });

  return event;
}
