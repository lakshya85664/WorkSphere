import { randomUUID } from "node:crypto";

export interface ResilienceOptions {
  dependency: string;
  timeoutMs: number;
  failureThreshold: number;
  cooldownMs: number;
}

export interface ResilienceResult<T> {
  correlationId: string;
  status: "success" | "degraded";
  source: "primary" | "fallback";
  data: T;
  reason?: string;
  durationMs: number;
}

export interface IncidentTrace {
  correlationId: string;
  dependency: string;
  event: string;
  timestamp: string;
}

export class DependencyResilience {
  private failures = 0;
  private openedAt: number | null = null;
  private enabled = true;
  private probeRunning = false;

  private readonly traces: IncidentTrace[] = [];

  constructor(
    private readonly options: ResilienceOptions
  ) {
    if (
      !Number.isFinite(options.timeoutMs) ||
      options.timeoutMs <= 0 ||
      !Number.isInteger(options.failureThreshold) ||
      options.failureThreshold < 1 ||
      !Number.isFinite(options.cooldownMs) ||
      options.cooldownMs < 0
    ) {
      throw new Error("Invalid resilience configuration");
    }
  }

  private trace(
    correlationId: string,
    event: string
  ) {
    this.traces.push({
      correlationId,
      dependency: this.options.dependency,
      event,
      timestamp: new Date().toISOString(),
    });

    if (this.traces.length > 1000) {
      this.traces.shift();
    }
  }

  getTraces() {
    return this.traces.map((trace) => ({
      ...trace,
    }));
  }

  disable() {
    this.enabled = false;
    this.trace(randomUUID(), "CAPABILITY_DISABLED");
  }

  enable() {
    this.enabled = true;
    this.trace(randomUUID(), "CAPABILITY_ENABLED");
  }

  reset() {
    this.failures = 0;
    this.openedAt = null;

    this.trace(randomUUID(), "CIRCUIT_RESET");
  }

  getState() {
    if (this.openedAt === null) {
      return "CLOSED";
    }

    if (
      Date.now() - this.openedAt >=
      this.options.cooldownMs
    ) {
      return "HALF_OPEN";
    }

    return "OPEN";
  }

  async execute<T>(
    operation: (
      signal: AbortSignal
    ) => Promise<T>,

    fallback: () => T
  ): Promise<ResilienceResult<T>> {
    const correlationId = randomUUID();
    const started = Date.now();

    const degraded = (
      reason: string
    ): ResilienceResult<T> => {
      this.trace(
        correlationId,
        `FALLBACK_${reason}`
      );

      return {
        correlationId,
        status: "degraded",
        source: "fallback",
        data: fallback(),
        reason,
        durationMs: Date.now() - started,
      };
    };

    if (!this.enabled) {
      return degraded("DISABLED");
    }

    const state = this.getState();

    if (state === "OPEN") {
      return degraded("CIRCUIT_OPEN");
    }

    const isProbe = state === "HALF_OPEN";

    if (isProbe && this.probeRunning) {
      return degraded("PROBE_IN_PROGRESS");
    }

    if (isProbe) {
      this.probeRunning = true;
    }

    const controller = new AbortController();

    let timer:
      | ReturnType<typeof setTimeout>
      | undefined;

    this.trace(
      correlationId,
      "PRIMARY_STARTED"
    );

    try {
      const result = await Promise.race([
        Promise.resolve().then(() =>
          operation(controller.signal)
        ),

        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(
              new Error("DEPENDENCY_TIMEOUT")
            );

            controller.abort();
          }, this.options.timeoutMs);
        }),
      ]);

      this.failures = 0;
      this.openedAt = null;

      this.trace(
        correlationId,
        "PRIMARY_SUCCEEDED"
      );

      return {
        correlationId,
        status: "success",
        source: "primary",
        data: result,
        durationMs: Date.now() - started,
      };
    } catch (error) {
      this.failures += 1;

      const reason =
        error instanceof Error &&
        error.message === "DEPENDENCY_TIMEOUT"
          ? "TIMEOUT"
          : "DEPENDENCY_FAILURE";

      this.trace(
        correlationId,
        reason
      );

      if (
        isProbe ||
        this.failures >=
          this.options.failureThreshold
      ) {
        this.openedAt = Date.now();

        this.trace(
          correlationId,
          "CIRCUIT_OPENED"
        );
      }

      return degraded(reason);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }

      if (isProbe) {
        this.probeRunning = false;
      }
    }
  }
}