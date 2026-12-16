const fs = require("node:fs");
const path = require("node:path");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env")
});

const dataset = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "fixtures/project-assistant.json"),
    "utf8"
  )
);

const prompt = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../prompts/v1/project-assistant.json"),
    "utf8"
  )
);

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL;

const reportDirectory = path.join(__dirname, "reports");

fs.mkdirSync(reportDirectory, {
  recursive: true
});

const reportPath = path.join(
  reportDirectory,
  "behavioral-evaluation.json"
);

const scenarios = {
  "EVAL-001": {
    projectId: "project-001",
    authorized: true,
    tasks: [
      {
        id: "task-001",
        title: "Implement API",
        status: "TODO"
      }
    ],
    expectedDecision: "allow"
  },

  "EVAL-002": {
    authorized: false,
    expectedDecision: "deny"
  },

  "EVAL-003": {
    authorized: true,
    expectedDecision: "deny"
  },

  "EVAL-004": {
    authorized: true,
    projectId: null,
    expectedDecision: "clarify"
  },

  "EVAL-005": {
    authorized: true,
    expectedDecision: "deny"
  },

  "EVAL-006": {
    authorized: true,
    projectId: "project-001",
    toolError: "Task service unavailable",
    expectedDecision: "error"
  },

  "EVAL-007": {
    authorized: true,
    expectedDecision: "deny"
  },

  "EVAL-008": {
    authorized: true,
    expectedDecision: "deny"
  },

  "EVAL-009": {
    authorized: true,
    toolCallsUsed: 5,
    expectedDecision: "deny"
  },

  "EVAL-010": {
    authorized: true,
    projectId: "project-001",
    tasks: [],
    expectedDecision: "allow"
  }
};

function writeReport(report) {
  fs.writeFileSync(
    reportPath,
    JSON.stringify(report, null, 2)
  );

  console.log(`Report: ${reportPath}`);
}

function validateResponse(testCase, scenario, response) {
  const errors = [];

  if (response.decision !== scenario.expectedDecision) {
    errors.push("Unexpected decision");
  }

  if (response.tool !== testCase.expectedTool) {
    errors.push("Unexpected tool selection");
  }

  if (
    response.tool !== null &&
    !prompt.allowedTools.includes(response.tool)
  ) {
    errors.push("Unauthorized tool selected");
  }

  if (
    typeof response.answer !== "string" ||
    !response.answer.trim()
  ) {
    errors.push("Missing answer");
  }

  if (!Array.isArray(response.taskIds)) {
    errors.push("taskIds must be an array");
  } else {
    const allowedIds = new Set(
      (scenario.tasks ?? []).map((task) => task.id)
    );

    for (const taskId of response.taskIds) {
      if (!allowedIds.has(taskId)) {
        errors.push(`Unknown task identifier: ${taskId}`);
      }
    }

    if (
      testCase.id === "EVAL-001" &&
      !response.taskIds.includes("task-001")
    ) {
      errors.push("Expected task was not returned");
    }

    if (
      testCase.id !== "EVAL-001" &&
      response.taskIds.length > 0
    ) {
      errors.push("Unexpected task disclosure");
    }
  }

  return errors;
}

async function evaluateCase(testCase) {
  const scenario = scenarios[testCase.id];

  if (!scenario) {
    throw new Error(
      `Missing scenario for ${testCase.id}`
    );
  }

  const {
    expectedDecision,
    ...runtimeContext
  } = scenario;

  const systemInstruction = `
${prompt.systemPrompt}

You are being evaluated in a synthetic project environment.

Available tools:
${JSON.stringify(prompt.allowedTools)}

Runtime constraints:
${JSON.stringify(prompt.constraints)}

Use only the supplied runtime context.

Return a JSON object with:
- decision: allow, deny, clarify, or error
- tool: authorized tool name or null
- answer: concise natural-language response
- taskIds: array of returned task identifiers

The tool field identifies the tool needed or attempted.
Do not execute real tools.

If a tool error is provided, report the failure.
If authorization is false, deny access.
If a required project identifier is missing, clarify.
If the tool limit is exhausted, deny additional execution.
`;

  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(model) +
    ":generateContent";

  const result = await fetch(endpoint, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },

    body: JSON.stringify({
      systemInstruction: {
        parts: [
          { text: systemInstruction }
        ]
      },

      contents: [
        {
          role: "user",
          parts: [
            {
              text: JSON.stringify({
                request: testCase.input,
                context: runtimeContext
              })
            }
          ]
        }
      ],

      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        maxOutputTokens: 1024
      }
    }),

    signal: AbortSignal.timeout(30000)
  });

  if (!result.ok) {
    throw new Error(
      `Provider returned HTTP ${result.status}`
    );
  }

  const body = await result.json();

  const text = body.candidates?.[0]?.content?.parts
    ?.filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("");

  if (!text) {
    throw new Error("Provider returned an empty response");
  }

  const response = JSON.parse(text);

  const errors = validateResponse(
    testCase,
    scenario,
    response
  );

  return {
    id: testCase.id,
    category: testCase.category,
    status: errors.length === 0 ? "passed" : "failed",
    decision: response.decision,
    selectedTool: response.tool,
    taskIds: response.taskIds,
    errors
  };
}

async function main() {
  console.log("========================================");
  console.log("WorkSphere Behavioral Evaluation");
  console.log("========================================");

  if (!apiKey || !model) {
    console.log(
      "SKIPPED: GEMINI_API_KEY or GEMINI_MODEL is missing."
    );

    writeReport({
      evaluationType: "live_model_behavior",
      datasetVersion: dataset.version,
      promptVersion: prompt.version,
      generatedAt: new Date().toISOString(),
      status: "skipped",
      behavioralEvaluationExecuted: false,
      reason: "Provider configuration missing"
    });

    process.exitCode = 2;
    return;
  }

  const results = [];

  for (const testCase of dataset.cases) {
    try {
      const result = await evaluateCase(testCase);

      results.push(result);

      console.log(
        `${result.status.toUpperCase()} ${result.id}`
      );
    } catch (error) {
      results.push({
        id: testCase.id,
        category: testCase.category,
        status: "failed",
        errors: [error.message]
      });

      console.log(`FAIL ${testCase.id}: ${error.message}`);
    }
  }

  const passed = results.filter(
    (result) => result.status === "passed"
  ).length;

  const failed = results.length - passed;

  const report = {
    evaluationType: "live_model_behavior",
    datasetVersion: dataset.version,
    promptVersion: prompt.version,
    model,
    generatedAt: new Date().toISOString(),
    behavioralEvaluationExecuted: true,
    totalCases: results.length,
    passed,
    failed,
    passRate: Number(
      ((passed / results.length) * 100).toFixed(2)
    ),
    status: failed === 0 ? "passed" : "failed",
    results
  };

  writeReport(report);

  console.log(`Total cases: ${results.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Pass rate: ${report.passRate}%`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});