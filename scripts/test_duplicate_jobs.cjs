const { Queue } = require("bullmq");
const { randomUUID } = require("node:crypto");

const connection = {
  host: "redis",
  port: 6379,
};

const queueName = "worksphere-task-events";

const originalJobId =
  "212986f0-e418-4133-95df-566577a32262";

async function main() {
  const queue = new Queue(queueName, {
    connection,
  });

  try {
    await queue.waitUntilReady();

    const original = await queue.getJob(
      originalJobId
    );

    if (!original) {
      throw new Error(
        "Original job no longer retained."
      );
    }

    if (
      original.data.taskId !==
      "cmxq10n4h0005lf37pldgkgro"
    ) {
      throw new Error(
        "Unexpected task. Test aborted."
      );
    }

    const before = {
      id: original.id,
      state: await original.getState(),
      attemptsMade: original.attemptsMade,
      finishedOn: original.finishedOn,
      data: original.data,
    };

    if (before.state !== "completed") {
      throw new Error(
        "Original job is not completed."
      );
    }

    const duplicate = await queue.add(
      original.name,
      original.data,
      {
        jobId: originalJobId,
      }
    );

    const stored = await queue.getJob(
      originalJobId
    );

    if (!stored) {
      throw new Error("Stored job not found.");
    }

    const after = {
      id: stored.id,
      state: await stored.getState(),
      attemptsMade: stored.attemptsMade,
      finishedOn: stored.finishedOn,
      data: stored.data,
    };

    const checks = {
      same_job_id:
        duplicate.id === originalJobId,

      original_job_remained_completed:
        after.state === "completed",

      no_additional_execution:
        before.attemptsMade ===
        after.attemptsMade,

      completion_timestamp_unchanged:
        before.finishedOn ===
        after.finishedOn,

      original_payload_preserved:
        JSON.stringify(before.data) ===
        JSON.stringify(after.data),
    };

    const passed = Object.values(
      checks
    ).every(Boolean);

    const evidence = {
      assessment: 15,
      incident: "Duplicate background job",
      correlationId: randomUUID(),
      timestamp: new Date().toISOString(),

      queue: queueName,
      jobId: originalJobId,

      before: {
        state: before.state,
        attemptsMade: before.attemptsMade,
        finishedOn: before.finishedOn,
      },

      after: {
        state: after.state,
        attemptsMade: after.attemptsMade,
        finishedOn: after.finishedOn,
      },

      checks,

      result: passed ? "PASS" : "FAIL",
    };

    console.log(
      JSON.stringify(evidence, null, 2)
    );

    if (!passed) {
      process.exitCode = 1;
    }
  } finally {
    await queue.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});