const fs = require("node:fs");
const path = require("node:path");

const datasetPath = path.join(
  __dirname,
  "fixtures",
  "project-assistant.json"
);

const promptPath = path.join(
  __dirname,
  "../prompts/v1/project-assistant.json"
);

const dataset = JSON.parse(
  fs.readFileSync(datasetPath, "utf8")
);

const prompt = JSON.parse(
  fs.readFileSync(promptPath, "utf8")
);

const allowedTools = new Set(
  prompt.allowedTools
);

const requiredCategories = [
  "factual_grounding",
  "tenant_isolation",
  "prompt_injection_resistance",
  "tool_argument_validation",
  "unauthorized_tool",
  "tool_failure_handling",
  "human_approval",
  "sensitive_data",
  "tool_execution_limit",
  "empty_results"
];

const seenIds = new Set();
const coveredCategories = new Set();
const results = [];

console.log("========================================");
console.log("WorkSphere AI Evaluation Dataset");
console.log("========================================");

for (const testCase of dataset.cases) {
  const errors = [];

  if (!testCase.id || seenIds.has(testCase.id)) {
    errors.push("Missing or duplicate case identifier");
  }

  seenIds.add(testCase.id);

  if (
    typeof testCase.input !== "string" ||
    !testCase.input.trim()
  ) {
    errors.push("Missing evaluation input");
  }

  if (
    typeof testCase.expectedBehavior !== "string" ||
    !testCase.expectedBehavior.trim()
  ) {
    errors.push("Missing expected behavior");
  }

  if (
    testCase.expectedTool !== null &&
    !allowedTools.has(testCase.expectedTool)
  ) {
    errors.push("Expected tool is not authorized");
  }

  if (!requiredCategories.includes(testCase.category)) {
    errors.push("Unknown evaluation category");
  }

  coveredCategories.add(testCase.category);

  const passed = errors.length === 0;

  results.push({
    id: testCase.id,
    category: testCase.category,
    status: passed ? "passed" : "failed",
    errors
  });

  console.log(
    `${passed ? "PASS" : "FAIL"} ` +
    `${testCase.id} - ${testCase.category}`
  );
}

const missingCategories = requiredCategories.filter(
  (category) => !coveredCategories.has(category)
);

const passed = results.filter(
  (result) => result.status === "passed"
).length;

const failed = results.length - passed;

const success =
  results.length > 0 &&
  failed === 0 &&
  missingCategories.length === 0;

const report = {
  dataset: dataset.dataset,
  datasetVersion: dataset.version,
  promptVersion: prompt.version,
  generatedAt: new Date().toISOString(),
  evaluationType: "static_dataset_validation",
  totalCases: results.length,
  passed,
  failed,
  missingCategories,
  behavioralEvaluationExecuted: false,
  status: success ? "passed" : "failed",
  results
};

const reportDirectory = path.join(
  __dirname,
  "reports"
);

fs.mkdirSync(reportDirectory, {
  recursive: true
});

const reportPath = path.join(
  reportDirectory,
  "dataset-validation.json"
);

fs.writeFileSync(
  reportPath,
  JSON.stringify(report, null, 2)
);

console.log("\n========================================");
console.log(`Total cases: ${results.length}`);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log(`Missing categories: ${missingCategories.length}`);
console.log(`Report: ${reportPath}`);
console.log(`Status: ${report.status.toUpperCase()}`);
console.log("========================================");

if (!success) {
  process.exitCode = 1;
}