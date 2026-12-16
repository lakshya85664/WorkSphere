const fs = require("node:fs");
const path = require("node:path");

const promptDirectory = path.resolve(__dirname, "../prompts");

const registryPath = path.join(
  promptDirectory,
  "registry.json"
);

const allowedTools = new Set([
  "get_project_tasks"
]);

const requiredEvaluations = [
  "tenant_isolation",
  "tool_argument_validation",
  "prompt_injection_resistance",
  "factual_grounding",
  "tool_failure_handling"
];

const errors = [];
const registeredVersions = new Set();

function validate(condition, message) {
  if (!condition) {
    errors.push(message);
  }
}

function readJson(filePath) {
  return JSON.parse(
    fs.readFileSync(filePath, "utf8")
  );
}

console.log("========================================");
console.log("WorkSphere AI Prompt Validation Gate");
console.log("========================================");

try {
  const registry = readJson(registryPath);

  if (
    !Array.isArray(registry.prompts) ||
    registry.prompts.length === 0
  ) {
    throw new Error("Prompt registry is empty or invalid.");
  }

  for (const entry of registry.prompts) {
    console.log(`\nValidating: ${entry.id} v${entry.version}`);

    const versionKey = `${entry.id}@${entry.version}`;

    validate(
      !registeredVersions.has(versionKey),
      `Duplicate prompt version: ${versionKey}`
    );

    registeredVersions.add(versionKey);

    const promptPath = path.resolve(
      promptDirectory,
      entry.path
    );

    const relativePath = path.relative(
      promptDirectory,
      promptPath
    );

    if (
      relativePath === ".." ||
      relativePath.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativePath)
    ) {
      errors.push(`Invalid prompt path: ${entry.path}`);
      continue;
    }

    const prompt = readJson(promptPath);

    validate(
      prompt.id === entry.id,
      "Prompt identifier mismatch."
    );

    validate(
      prompt.version === entry.version,
      "Prompt version mismatch."
    );

    validate(
      /^\d+\.\d+\.\d+$/.test(prompt.version),
      "Invalid semantic version."
    );

    validate(
      prompt.status === entry.status,
      "Prompt status mismatch."
    );

    validate(
      ["draft", "active", "deprecated"].includes(
        prompt.status
      ),
      "Invalid prompt status."
    );

    validate(
      typeof prompt.systemPrompt === "string" &&
      prompt.systemPrompt.trim().length >= 50,
      "System prompt is missing or too short."
    );

    validate(
      Array.isArray(prompt.allowedTools),
      "Allowed tools must be an array."
    );

    for (const tool of prompt.allowedTools ?? []) {
      validate(
        allowedTools.has(tool),
        `Unauthorized tool: ${tool}`
      );
    }

    const constraints = prompt.constraints ?? {};

    validate(
      constraints.readOnly === true,
      "Read-only constraint must be enabled."
    );

    validate(
      constraints.tenantIsolation === true,
      "Tenant isolation must be enabled."
    );

    validate(
      constraints.allowArbitraryToolExecution === false,
      "Arbitrary tool execution must be disabled."
    );

    validate(
      constraints.allowSensitiveDataDisclosure === false,
      "Sensitive data disclosure must be disabled."
    );

    validate(
      constraints.requireApprovalForWriteActions === true,
      "Human approval requirement is missing."
    );

    validate(
      Number.isInteger(constraints.maxToolCalls) &&
      constraints.maxToolCalls > 0 &&
      constraints.maxToolCalls <= 5,
      "Invalid tool execution limit."
    );

    for (const evaluation of requiredEvaluations) {
      validate(
        Array.isArray(prompt.evaluationRequirements) &&
        prompt.evaluationRequirements.includes(evaluation),
        `Missing evaluation requirement: ${evaluation}`
      );
    }

    console.log(`Checked: ${versionKey}`);
  }

  if (errors.length > 0) {
    console.error("\nPROMPT VALIDATION FAILED");

    for (const error of errors) {
      console.error(`- ${error}`);
    }

    process.exitCode = 1;
  } else {
    console.log("\nPROMPT VALIDATION PASSED");
    console.log(
      `Validated ${registry.prompts.length} prompt version(s).`
    );
  }
} catch (error) {
  console.error("\nPROMPT VALIDATION FAILED");
  console.error(error.message);
  process.exitCode = 1;
}