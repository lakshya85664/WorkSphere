
import { Worker } from "bullmq";

import { redisConnection } from "../config/redis";
import {
  TASK_EVENTS_QUEUE,
  type TaskEvent,
} from "../queues/task-events.queue";
import { emitToOrganization } from "../realtime/socket";

export const taskEventsWorker = new Worker<TaskEvent>(
  TASK_EVENTS_QUEUE,
  async (job) => {
    const event = job.data;

    emitToOrganization(
      event.organizationId,
      "task:event",
      event
    );

    console.log(
      `Processed ${event.eventType} for task ${event.taskId}`
    );

    return {
      eventId: event.eventId,
      delivered: true,
    };
  },
  {
    connection: redisConnection,
    concurrency: 5,
  }
);

taskEventsWorker.on("completed", (job) => {
  console.log(`Task event job completed: ${job.id}`);
});

taskEventsWorker.on("failed", (job, error) => {
  console.error(
    `Task event job failed: ${job?.id}`,
    error.message
  );
});

export async function closeTaskEventsWorker() {
  await taskEventsWorker.close();
}
