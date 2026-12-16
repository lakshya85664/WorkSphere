const fs = require("node:fs");
const path = require("node:path");
const SwaggerParser = require("@apidevtools/swagger-parser");

const projectRoot = path.resolve(__dirname, "../../..");

const specificationPath = path.join(
  projectRoot,
  "docs/api/openapi.json"
);

const contractPath = path.join(
  projectRoot,
  "docs/api/agent-tool-contracts.json"
);

const collectionPath = path.join(
  projectRoot,
  "docs/postman/WorkSphere.postman_collection.json"
);

const environmentPath = path.join(
  projectRoot,
  "docs/postman/WorkSphere.local.postman_environment.json"
);

function readJson(filePath) {
  return JSON.parse(
    fs.readFileSync(filePath, "utf8")
  );
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  console.log("========================================");
  console.log("WorkSphere API Documentation Validation");
  console.log("========================================");

  const specification = await SwaggerParser.validate(
    specificationPath
  );

  console.log("PASS: OpenAPI specification");

  const paths = Object.keys(specification.paths);

  assert(paths.length > 0, "No documented API paths.");

  const contract = readJson(contractPath);

  assert(
    specification.paths[contract.discovery.path]?.get,
    "Tool discovery endpoint is missing."
  );

  assert(
    specification.paths[contract.execution.path]?.post,
    "Tool execution endpoint is missing."
  );

  assert(
    contract.tools.some(
      (tool) => tool.name === "get_project_tasks"
    ),
    "Required integration tool is missing."
  );

  console.log("PASS: Agent tool contracts");

  const collection = readJson(collectionPath);

  const requestCount = collection.item.reduce(
    (total, folder) => total + folder.item.length,
    0
  );

  const methods = new Set([
    "get",
    "post",
    "patch",
    "put",
    "delete"
  ]);

  const operationCount = Object.values(
    specification.paths
  ).reduce(
    (total, operations) =>
      total + Object.keys(operations)
        .filter((method) => methods.has(method))
        .length,
    0
  );

  assert(
    requestCount === operationCount,
    "Postman request count does not match API operations."
  );

  console.log("PASS: Postman collection inventory");

  const environment = readJson(environmentPath);

  for (const key of ["accessToken", "password"]) {
    const variable = environment.values.find(
      (entry) => entry.key === key
    );

    assert(
      variable && variable.value === "",
      `Environment template contains a value for ${key}.`
    );
  }

  console.log("PASS: Credential-free environment template");

  console.log(`\nAPI paths: ${paths.length}`);
  console.log(`API operations: ${operationCount}`);
  console.log(`Postman requests: ${requestCount}`);
  console.log(`Agent tools: ${contract.tools.length}`);

  console.log("\nAPI DOCUMENTATION VALIDATION PASSED");
}

main().catch((error) => {
  console.error(
    "API DOCUMENTATION VALIDATION FAILED"
  );

  console.error(error.message);

  process.exitCode = 1;
});