import {
  describe,
  it,
  expect,
  vi,
} from "vitest";

import {
  DependencyResilience,
} from "../dependency-resilience";

import {
  ResilientEmailAdapter,
  ResilientAssistantAdapter,
} from "../resilient-adapters";

const createResilience = () =>
  new DependencyResilience({
    dependency: "test-provider",
    timeoutMs: 30,
    failureThreshold: 2,
    cooldownMs: 1000,
  });

describe("Dependency resilience", () => {
  it("returns successful primary result", async () => {
    const resilience = createResilience();

    const result = await resilience.execute(
      async () => "primary",
      () => "fallback"
    );

    expect(result.status).toBe("success");
    expect(result.data).toBe("primary");
    expect(result.correlationId).toBeTruthy();
  });

  it("uses fallback on provider failure", async () => {
    const resilience = createResilience();

    const result = await resilience.execute(
      async () => {
        throw new Error("Provider unavailable");
      },
      () => "fallback"
    );

    expect(result.status).toBe("degraded");
    expect(result.data).toBe("fallback");
    expect(result.reason).toBe(
      "DEPENDENCY_FAILURE"
    );
  });

  it("bounds execution time", async () => {
    const resilience = createResilience();

    const result = await resilience.execute(
      () => new Promise<string>(() => {}),
      () => "fallback"
    );

    expect(result.reason).toBe("TIMEOUT");
  });

  it("aborts timed-out operations", async () => {
    const resilience = createResilience();

    let aborted = false;

    await resilience.execute(
      (signal) =>
        new Promise<string>(() => {
          signal.addEventListener(
            "abort",
            () => {
              aborted = true;
            }
          );
        }),
      () => "fallback"
    );

    expect(aborted).toBe(true);
  });

  it("opens circuit after repeated failures", async () => {
    const resilience = createResilience();

    const failure = async () => {
      throw new Error("Unavailable");
    };

    await resilience.execute(
      failure,
      () => "fallback"
    );

    await resilience.execute(
      failure,
      () => "fallback"
    );

    expect(resilience.getState()).toBe("OPEN");
  });

  it("blocks calls when circuit is open", async () => {
    const resilience = createResilience();

    const provider = vi.fn(async () => {
      throw new Error("Unavailable");
    });

    for (let i = 0; i < 3; i++) {
      await resilience.execute(
        provider,
        () => "fallback"
      );
    }

    expect(provider).toHaveBeenCalledTimes(2);
  });

  it("supports capability disable", async () => {
    const resilience = createResilience();

    const provider = vi.fn(
      async () => "primary"
    );

    resilience.disable();

    const result = await resilience.execute(
      provider,
      () => "fallback"
    );

    expect(result.reason).toBe("DISABLED");
    expect(provider).not.toHaveBeenCalled();
  });

  it("supports controlled recovery", async () => {
    const resilience = createResilience();

    resilience.disable();
    resilience.enable();
    resilience.reset();

    const result = await resilience.execute(
      async () => "recovered",
      () => "fallback"
    );

    expect(result.status).toBe("success");
    expect(result.data).toBe("recovered");
    expect(resilience.getState()).toBe("CLOSED");
  });

  it("recovers after circuit cooldown", async () => {
    const resilience =
      new DependencyResilience({
        dependency: "test",
        timeoutMs: 100,
        failureThreshold: 1,
        cooldownMs: 0,
      });

    await resilience.execute(
      async () => {
        throw new Error("Outage");
      },
      () => "fallback"
    );

    expect(resilience.getState()).toBe(
      "HALF_OPEN"
    );

    const result = await resilience.execute(
      async () => "recovered",
      () => "fallback"
    );

    expect(result.status).toBe("success");
    expect(resilience.getState()).toBe("CLOSED");
  });

  it("records correlated incident traces", async () => {
    const resilience = createResilience();

    const result = await resilience.execute(
      async () => {
        throw new Error("Secret provider error");
      },
      () => "fallback"
    );

    const traces = resilience.getTraces();

    expect(
      traces.every(
        (trace) =>
          trace.correlationId ===
          result.correlationId
      )
    ).toBe(true);

    expect(JSON.stringify(traces)).not.toContain(
      "Secret provider error"
    );
  });
});

describe("External email resilience", () => {
  const message = {
    recipient: "fixture@example.test",
    subject: "Task notification",
    body: "Assessment fixture",
  };

  it("reports successful delivery", async () => {
    const adapter =
      new ResilientEmailAdapter(
        async () => ({
          delivered: true,
          message: "Delivered",
        })
      );

    const result = await adapter.send(message);

    expect(result.data.delivered).toBe(true);
  });

  it("handles email provider outage", async () => {
    const adapter =
      new ResilientEmailAdapter(async () => {
        throw new Error("SMTP unavailable");
      });

    const result = await adapter.send(message);

    expect(result.status).toBe("degraded");
    expect(result.data.delivered).toBe(false);
  });

  it("does not report failed delivery as success", async () => {
    const adapter =
      new ResilientEmailAdapter(
        async () => ({
          delivered: false,
          message: "Rejected",
        })
      );

    const result = await adapter.send(message);

    expect(result.source).toBe("fallback");
    expect(result.data.delivered).toBe(false);
  });

  it("rejects invalid messages", async () => {
    const provider = vi.fn(async () => ({
      delivered: true,
      message: "Delivered",
    }));

    const adapter =
      new ResilientEmailAdapter(provider);

    await expect(
      adapter.send({
        ...message,
        recipient: "",
      })
    ).rejects.toThrow(
      "Invalid email message"
    );

    expect(provider).not.toHaveBeenCalled();
  });
});

describe("AI provider resilience", () => {
  it("returns successful provider response", async () => {
    const adapter =
      new ResilientAssistantAdapter(
        async () => ({
          answer: "Fixture project summary",
          available: true,
          sources: ["fixture-task-1"],
        })
      );

    const result = await adapter.ask(
      "Summarize project"
    );

    expect(result.data.available).toBe(true);
    expect(result.data.sources).toHaveLength(1);
  });

  it("degrades safely during AI outage", async () => {
    const adapter =
      new ResilientAssistantAdapter(
        async () => {
          throw new Error("Provider unavailable");
        }
      );

    const result = await adapter.ask(
      "Summarize project"
    );

    expect(result.status).toBe("degraded");
    expect(result.data.available).toBe(false);
    expect(result.data.sources).toEqual([]);
  });

  it("disables AI without calling provider", async () => {
    const provider = vi.fn(async () => ({
      answer: "Fixture",
      available: true,
      sources: [],
    }));

    const adapter =
      new ResilientAssistantAdapter(provider);

    adapter.resilience.disable();

    const result = await adapter.ask(
      "Summarize project"
    );

    expect(result.reason).toBe("DISABLED");
    expect(provider).not.toHaveBeenCalled();
  });

  it("restores AI after provider recovery", async () => {
    let unavailable = true;

    const adapter =
      new ResilientAssistantAdapter(
        async () => {
          if (unavailable) {
            throw new Error("Provider outage");
          }

          return {
            answer: "Recovered",
            available: true,
            sources: ["fixture-task-1"],
          };
        }
      );

    await adapter.ask("Project summary");
    await adapter.ask("Project summary");

    expect(
      adapter.resilience.getState()
    ).toBe("OPEN");

    unavailable = false;

    adapter.resilience.reset();

    const result = await adapter.ask(
      "Project summary"
    );

    expect(result.status).toBe("success");
    expect(result.data.available).toBe(true);
  });

  it("rejects empty prompts", async () => {
    const adapter =
      new ResilientAssistantAdapter(
        async () => ({
          answer: "Fixture",
          available: true,
          sources: [],
        })
      );

    await expect(
      adapter.ask(" ")
    ).rejects.toThrow(
      "Invalid assistant prompt"
    );
  });
});