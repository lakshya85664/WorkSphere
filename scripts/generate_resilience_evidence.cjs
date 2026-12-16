const fs = require("node:fs");
const path = require("node:path");

const {
  ResilientEmailAdapter,
  ResilientAssistantAdapter,
} = require(
  "../services/api/dist/resilience/resilient-adapters.js"
);

const evidenceDir = path.join(
  __dirname,
  "..",
  "docs",
  "incidents",
  "evidence"
);

fs.mkdirSync(evidenceDir, {
  recursive: true,
});

function saveEvidence(filename, evidence) {
  const passed = Object.values(
    evidence.checks
  ).every(Boolean);

  evidence.result = passed ? "PASS" : "FAIL";

  fs.writeFileSync(
    path.join(evidenceDir, filename),
    JSON.stringify(evidence, null, 2)
  );

  console.log("\n" + "=".repeat(65));
  console.log(evidence.incident.toUpperCase());
  console.log("=".repeat(65));

  for (const [name, result] of Object.entries(
    evidence.checks
  )) {
    console.log(
      `${result ? "PASS" : "FAIL"}: ${name}`
    );
  }

  console.log(`Evidence: ${filename}`);
  console.log(`Overall: ${evidence.result}`);

  return evidence;
}

async function emailIncident() {
  let providerAvailable = true;
  let providerCalls = 0;

  const adapter = new ResilientEmailAdapter(
    async () => {
      providerCalls++;

      if (!providerAvailable) {
        throw new Error(
          "Simulated email provider outage"
        );
      }

      return {
        delivered: true,
        message: "Fixture delivery successful",
      };
    }
  );

  const message = {
    recipient: "fixture@example.test",
    subject: "WorkSphere notification",
    body: "Assessment 15 incident fixture",
  };

  const baseline = await adapter.send(message);

  providerAvailable = false;

  const failure1 = await adapter.send(message);
  const failure2 = await adapter.send(message);

  const circuitState =
    adapter.resilience.getState();

  const callsBeforeBlockedRequest =
    providerCalls;

  const blocked = await adapter.send(message);

  const callsAfterBlockedRequest =
    providerCalls;

  providerAvailable = true;

  adapter.resilience.reset();

  const recovered = await adapter.send(message);

  return saveEvidence(
    "email_provider_incident.json",
    {
      assessment: 15,
      incident: "External email provider failure",
      timestamp: new Date().toISOString(),

      environment: "Deterministic provider fixture",
      realEmailSent: false,

      rootCause:
        "Simulated external provider unavailability",

      impact:
        "Email delivery cannot be confirmed",

      containment:
        "Fallback response and circuit breaker",

      recovery:
        "Provider restored and circuit reset",

      baseline,
      failure1,
      failure2,
      circuitState,
      blocked,
      recovered,

      checks: {
        baseline_success:
          baseline.status === "success",

        failure_detected:
          failure1.status === "degraded",

        failed_delivery_not_reported_as_success:
          failure1.data.delivered === false &&
          failure2.data.delivered === false,

        circuit_opened:
          circuitState === "OPEN",

        repeated_provider_call_blocked:
          blocked.reason === "CIRCUIT_OPEN" &&
          callsBeforeBlockedRequest ===
            callsAfterBlockedRequest,

        recovery_successful:
          recovered.status === "success" &&
          recovered.data.delivered === true,

        circuit_closed_after_recovery:
          adapter.resilience.getState() ===
          "CLOSED",
      },

      traces: adapter.resilience.getTraces(),
    }
  );
}

async function aiIncident() {
  let providerAvailable = true;
  let providerCalls = 0;

  const adapter =
    new ResilientAssistantAdapter(
      async () => {
        providerCalls++;

        if (!providerAvailable) {
          throw new Error(
            "Simulated AI provider outage"
          );
        }

        return {
          answer: "Fixture project summary",
          available: true,
          sources: ["fixture-task-1"],
        };
      }
    );

  const prompt = "Summarize project tasks";

  const baseline = await adapter.ask(prompt);

  providerAvailable = false;

  const failure1 = await adapter.ask(prompt);
  const failure2 = await adapter.ask(prompt);

  const circuitState =
    adapter.resilience.getState();

  const callsBeforeBlockedRequest =
    providerCalls;

  const blocked = await adapter.ask(prompt);

  const circuitBlocked =
    providerCalls === callsBeforeBlockedRequest;

  adapter.resilience.disable();

  const callsBeforeDisabledRequest =
    providerCalls;

  const disabled = await adapter.ask(prompt);

  const disabledBlocked =
    providerCalls === callsBeforeDisabledRequest;

  providerAvailable = true;

  adapter.resilience.enable();
  adapter.resilience.reset();

  const recovered = await adapter.ask(prompt);

  const traces = adapter.resilience.getTraces();

  return saveEvidence(
    "ai_provider_incident.json",
    {
      assessment: 15,
      incident: "AI provider outage and recovery",
      timestamp: new Date().toISOString(),

      environment: "Deterministic provider fixture",
      liveModelUsed: false,

      rootCause:
        "Simulated AI provider unavailability",

      impact:
        "AI-generated project summary unavailable",

      containment:
        "Circuit breaker, fallback and disable switch",

      recovery:
        "Provider restored and capability re-enabled",

      baseline,
      failure1,
      failure2,
      circuitState,
      blocked,
      disabled,
      recovered,

      checks: {
        baseline_success:
          baseline.data.available === true,

        outage_detected:
          failure1.status === "degraded",

        fallback_marked_unavailable:
          failure1.data.available === false &&
          failure2.data.available === false,

        no_fabricated_fallback_sources:
          failure1.data.sources.length === 0,

        circuit_opened:
          circuitState === "OPEN",

        repeated_provider_call_blocked:
          blocked.reason === "CIRCUIT_OPEN" &&
          circuitBlocked,

        capability_disabled:
          disabled.reason === "DISABLED" &&
          disabledBlocked,

        recovery_successful:
          recovered.status === "success" &&
          recovered.data.available === true,

        recovery_sources_present:
          recovered.data.sources.length > 0,

        circuit_closed_after_recovery:
          adapter.resilience.getState() ===
          "CLOSED",

        correlation_trace_present:
          traces.some(
            (trace) =>
              trace.correlationId ===
                failure1.correlationId &&
              trace.event === "DEPENDENCY_FAILURE"
          ),

        disable_event_recorded:
          traces.some(
            (trace) =>
              trace.event === "CAPABILITY_DISABLED"
          ),
      },

      traces,
    }
  );
}

async function main() {
  console.log("=".repeat(65));
  console.log(
    "WORKSPHERE - RESILIENCE INCIDENT EVIDENCE"
  );
  console.log("=".repeat(65));

  const results = [
    await emailIncident(),
    await aiIncident(),
  ];

  const summary = {
    assessment: 15,
    timestamp: new Date().toISOString(),

    executionMode:
      "Deterministic provider simulations",

    totalIncidents: results.length,

    passed: results.filter(
      (item) => item.result === "PASS"
    ).length,

    failed: results.filter(
      (item) => item.result === "FAIL"
    ).length,

    totalChecks: results.reduce(
      (sum, item) =>
        sum + Object.keys(item.checks).length,
      0
    ),

    passedChecks: results.reduce(
      (sum, item) =>
        sum +
        Object.values(item.checks)
          .filter(Boolean).length,
      0
    ),

    incidents: results.map((item) => ({
      incident: item.incident,
      result: item.result,
    })),
  };

  fs.writeFileSync(
    path.join(
      evidenceDir,
      "provider_incident_summary.json"
    ),
    JSON.stringify(summary, null, 2)
  );

  console.log("\n" + "=".repeat(65));
  console.log("FINAL PROVIDER INCIDENT SUMMARY");
  console.log("=".repeat(65));

  console.log(JSON.stringify(summary, null, 2));

  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});