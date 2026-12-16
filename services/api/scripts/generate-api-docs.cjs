const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const apiRoot = path.resolve(__dirname, "..");
const projectRoot = path.resolve(apiRoot, "../..");

const sourceDirectory = path.join(apiRoot, "src");
const sourceDocsDirectory = path.join(sourceDirectory, "docs");

const apiDocsDirectory = path.join(projectRoot, "docs/api");
const postmanDirectory = path.join(projectRoot, "docs/postman");

for (const directory of [
  sourceDocsDirectory,
  apiDocsDirectory,
  postmanDirectory,
]) {
  fs.mkdirSync(directory, { recursive: true });
}

// ==========================================
// HELPERS
// ==========================================

function parseFile(filePath) {
  return ts.createSourceFile(
    filePath,
    fs.readFileSync(filePath, "utf8"),
    ts.ScriptTarget.Latest,
    true
  );
}

function walk(node, callback) {
  callback(node);
  ts.forEachChild(node, (child) => walk(child, callback));
}

function writeJson(filePath, data) {
  fs.writeFileSync(
    filePath,
    JSON.stringify(data, null, 2) + "\n"
  );

  console.log(
    "Created:",
    path.relative(projectRoot, filePath)
  );
}

function combinePaths(prefix, route) {
  const combined = `${prefix}/${route}`
    .replace(/\/+/g, "/")
    .replace(/\/$/, "");

  return combined || "/";
}

function toOpenApiPath(route) {
  return route.replace(
    /:([A-Za-z0-9_]+)/g,
    "{$1}"
  );
}

function getPathParameters(route) {
  return Array.from(
    route.matchAll(/\{([^}]+)\}/g),
    (match) => ({
      name: match[1],
      in: "path",
      required: true,
      description: `${match[1]} identifier`,
      schema: {
        type: "string",
        minLength: 1,
      },
    })
  );
}

// ==========================================
// DISCOVER EXPRESS ROUTE MOUNTS
// ==========================================

const appSource = parseFile(
  path.join(sourceDirectory, "app.ts")
);

const routeImports = new Map();
const routeMounts = [];

walk(appSource, (node) => {
  if (
    ts.isImportDeclaration(node) &&
    ts.isStringLiteral(node.moduleSpecifier)
  ) {
    const moduleName = node.moduleSpecifier.text;

    if (
      moduleName.startsWith("./routes/") &&
      node.importClause?.name
    ) {
      routeImports.set(
        node.importClause.name.text,
        moduleName
      );
    }
  }
});

walk(appSource, (node) => {
  if (!ts.isCallExpression(node)) {
    return;
  }

  if (node.expression.getText(appSource) !== "app.use") {
    return;
  }

  const prefix = node.arguments[0];

  if (!prefix || !ts.isStringLiteral(prefix)) {
    return;
  }

  // Support route mounts containing additional middleware.
  // Example:
  // app.use("/api/v1/queue", middleware, queueRoutes)

  for (const argument of node.arguments.slice(1)) {
    const routeModule = routeImports.get(
      argument.getText(appSource)
    );

    if (routeModule) {
      routeMounts.push({
        prefix: prefix.text,
        file: path.join(
          sourceDirectory,
          `${routeModule}.ts`
        ),
      });
    }
  }
});

// ==========================================
// OPENAPI SPECIFICATION
// ==========================================

const specification = {
  openapi: "3.0.3",

  info: {
    title: "WorkSphere REST API",
    version: "1.0.0",
    description:
      "Multi-tenant project and workflow management API. " +
      "Endpoint inventory generated from Express route declarations. " +
      "Authorization is enforced by the application. " +
      "Operational diagnostics require separate authentication.",
  },

  servers: [
    {
      url: "http://localhost:4000",
      description: "Local development and Docker",
    },
  ],

  tags: [],

  security: [
    {
      bearerAuth: [],
    },
  ],

  paths: {},

  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },

      refreshCookie: {
        type: "apiKey",
        in: "cookie",
        name: "worksphere_refresh",
      },

      operationsAuth: {
        type: "http",
        scheme: "bearer",
        description:
          "Dedicated operations token. " +
          "This is not a normal user access token.",
      },
    },

    schemas: {
      ErrorResponse: {
        type: "object",

        properties: {
          success: {
            type: "boolean",
            example: false,
          },

          message: {
            type: "string",
          },
        },
      },

      LoginRequest: {
        type: "object",

        required: ["email", "password"],

        properties: {
          email: {
            type: "string",
            format: "email",
          },

          password: {
            type: "string",
            format: "password",
          },
        },
      },

      RegisterRequest: {
        type: "object",

        required: [
          "email",
          "password",
          "firstName",
          "lastName",
        ],

        properties: {
          email: {
            type: "string",
            format: "email",
          },

          password: {
            type: "string",
            format: "password",
            minLength: 12,
            maxLength: 128,
          },

          firstName: {
            type: "string",
          },

          lastName: {
            type: "string",
          },
        },
      },

      GetProjectTasksArguments: {
        type: "object",

        required: ["projectId"],

        additionalProperties: false,

        properties: {
          projectId: {
            type: "string",
            minLength: 1,
          },

          parentTaskId: {
            type: "string",
            nullable: true,
          },
        },
      },

      ToolExecutionRequest: {
        type: "object",

        required: ["toolName", "arguments"],

        properties: {
          toolName: {
            type: "string",
            enum: ["get_project_tasks"],
          },

          arguments: {
            $ref:
              "#/components/schemas/GetProjectTasksArguments",
          },
        },
      },

      ToolExecutionResponse: {
        type: "object",

        required: ["success", "data"],

        properties: {
          success: {
            type: "boolean",
            example: true,
          },

          data: {
            type: "object",

            required: [
              "toolName",
              "success",
              "data",
            ],

            properties: {
              toolName: {
                type: "string",
                enum: ["get_project_tasks"],
              },

              success: {
                type: "boolean",
                example: true,
              },

              data: {
                type: "array",

                items: {
                  type: "object",
                  additionalProperties: true,
                },
              },
            },
          },
        },
      },
    },
  },
};

// ==========================================
// DISCOVER API OPERATIONS
// ==========================================

const supportedMethods = new Set([
  "get",
  "post",
  "patch",
  "put",
  "delete",
]);

const tagNames = new Set();
const discoveredRoutes = [];

const publicPaths = new Set([
  "/api/v1/health",
  "/api/v1/health/live",
  "/api/v1/health/ready",
  "/api/v1/auth/login",
  "/api/v1/auth/register",
]);

const bodySchemas = {
  "/api/v1/auth/login": "LoginRequest",

  "/api/v1/auth/register": "RegisterRequest",

  "/api/v1/organizations/{organizationId}/integration-tools/execute":
    "ToolExecutionRequest",
};

for (const mount of routeMounts) {
  const routeSource = parseFile(mount.file);

  const tag = path.basename(
    mount.file,
    ".routes.ts"
  );

  tagNames.add(tag);

  walk(routeSource, (node) => {
    if (
      !ts.isCallExpression(node) ||
      !ts.isPropertyAccessExpression(node.expression)
    ) {
      return;
    }

    const receiver =
      node.expression.expression.getText(routeSource);

    const method = node.expression.name.text;

    if (
      receiver !== "router" ||
      !supportedMethods.has(method)
    ) {
      return;
    }

    const routeArgument = node.arguments[0];

    if (
      !routeArgument ||
      !ts.isStringLiteral(routeArgument)
    ) {
      throw new Error(
        `Unsupported route declaration in ${mount.file}`
      );
    }

    const fullPath = toOpenApiPath(
      combinePaths(
        mount.prefix,
        routeArgument.text
      )
    );

    const operation = {
      tags: [tag],

      summary: `${method.toUpperCase()} ${fullPath}`,

      operationId:
        `${method}_${fullPath}`
          .replace(/[^A-Za-z0-9_]/g, "_"),

      parameters: getPathParameters(fullPath),

      responses: {
        "2XX": {
          description: "Successful operation",
        },

        "400": {
          description: "Invalid request",
        },

        "401": {
          description: "Authentication required",
        },

        "403": {
          description: "Access denied",
        },

        "404": {
          description: "Resource not found",
        },

        "500": {
          description: "Internal server error",
        },
      },
    };

    // Public endpoints
    if (publicPaths.has(fullPath)) {
      operation.security = [];
    }

    // Refresh-cookie authentication
    if (
      fullPath === "/api/v1/auth/refresh" ||
      fullPath === "/api/v1/auth/logout"
    ) {
      operation.security = [
        {
          refreshCookie: [],
        },
      ];
    }

    // Protected operational diagnostics
    if (
      fullPath === "/api/v1/queue" ||
      fullPath.startsWith("/api/v1/queue/")
    ) {
      operation.security = [
        {
          operationsAuth: [],
        },
      ];

      operation.description =
        "Protected operational diagnostics. " +
        "Requires the dedicated operations token.";

      operation.responses["503"] = {
        description:
          "Operations authentication is not configured",
      };
    }

        // Optimistic task concurrency contract
    if (
      method === "patch" &&
      /\/tasks\/\{taskId\}$/.test(fullPath)
    ) {
      operation.description =
        "Updates a task using optimistic concurrency control. " +
        "Provide the current task version as expectedVersion. " +
        "Stale updates return HTTP 409 Conflict.";

      operation.responses["409"] = {
        description:
          "Task version conflict. Refresh the task and retry.",
      };
    }

    // Request body documentation
    if (
      method === "post" ||
      method === "patch" ||
      method === "put"
    ) {
      const schemaName = bodySchemas[fullPath];

      if (schemaName) {
        operation.requestBody = {
          required: true,

          content: {
            "application/json": {
              schema: {
                $ref:
                  `#/components/schemas/${schemaName}`,
              },
            },
          },
        };
      } else if (
        fullPath !== "/api/v1/auth/refresh" &&
        fullPath !== "/api/v1/auth/logout"
      ) {
        operation.requestBody = {
          required: false,

          description:
            "Generic request body. Refer to the controller " +
            "and validation schema for exact fields.",

          content: {
            "application/json": {
              schema: {
                type: "object",
                additionalProperties: true,
              },
            },
          },
        };
      }
    }

    // Agent tool response contract
    if (
      fullPath.endsWith("/integration-tools/execute")
    ) {
      operation.responses["200"] = {
        description: "Authorized tool execution result",

        content: {
          "application/json": {
            schema: {
              $ref:
                "#/components/schemas/ToolExecutionResponse",
            },
          },
        },
      };
    }

    specification.paths[fullPath] ??= {};

    if (specification.paths[fullPath][method]) {
      throw new Error(
        `Duplicate route: ${method} ${fullPath}`
      );
    }

        if (
      method === "patch" &&
      /\/tasks\/\{taskId\}$/.test(fullPath)
    ) {
      operation.requestBody = {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["expectedVersion"],
              properties: {
                expectedVersion: {
                  type: "integer",
                  minimum: 1,
                  maximum: 2147483647,
                  description:
                    "Current version of the task.",
                },
                title: {
                  type: "string",
                  minLength: 2,
                  maxLength: 200,
                },
                description: {
                  type: "string",
                  nullable: true,
                  maxLength: 10000,
                },
                status: {
                  type: "string",
                },
                priority: {
                  type: "string",
                },
                milestoneId: {
                  type: "string",
                  nullable: true,
                },
                assignedToMembershipId: {
                  type: "string",
                  nullable: true,
                },
                dueDate: {
                  type: "string",
                  format: "date-time",
                  nullable: true,
                },
                position: {
                  type: "integer",
                  minimum: 0,
                },
              },
              minProperties: 2,
            },
            example: {
              status: "IN_PROGRESS",
              expectedVersion: 1,
            },
          },
        },
      };
    }

    specification.paths[fullPath][method] = operation;

    discoveredRoutes.push({
      method,
      path: fullPath,
      tag,
      operation,
    });
  });
}

if (discoveredRoutes.length === 0) {
  throw new Error("No API routes were discovered.");
}

// ==========================================
// OPERATIONAL MONITORING DOCUMENTATION
// ==========================================

specification.info.description +=
  " Prometheus monitoring is available at /metrics " +
  "and is protected by the monitoring middleware.";

// Metrics is maintained separately from the REST API
// inventory because it returns Prometheus text rather
// than a normal JSON REST response.

// ==========================================
// GENERATE OPENAPI FILES
// ==========================================

specification.tags = Array.from(tagNames)
  .sort()
  .map((name) => ({
    name,
    description: `${name} API operations`,
  }));

writeJson(
  path.join(apiDocsDirectory, "openapi.json"),
  specification
);

fs.writeFileSync(
  path.join(sourceDocsDirectory, "openapi.ts"),

  "// Generated by scripts/generate-api-docs.cjs\n" +
    "export const openApiSpecification = " +
    JSON.stringify(specification, null, 2) +
    ";\n"
);

console.log(
  "Created: services/api/src/docs/openapi.ts"
);

// ==========================================
// POSTMAN COLLECTION
// ==========================================

const folders = new Map();

const variables = new Set([
  "baseUrl",
  "accessToken",
  "operationsToken",
  "email",
  "password",
]);

for (const route of discoveredRoutes) {
  if (!folders.has(route.tag)) {
    folders.set(route.tag, {
      name: route.tag,
      item: [],
    });
  }

  const postmanPath = route.path.replace(
    /\{([^}]+)\}/g,
    (_, parameter) => {
      variables.add(parameter);

      return `{{${parameter}}}`;
    }
  );

  const request = {
    method: route.method.toUpperCase(),

    header: [
      {
        key: "Accept",
        value: "application/json",
      },
    ],

    url: `{{baseUrl}}${postmanPath}`,
  };

  const item = {
    name: `${request.method} ${route.path}`,
    request,
  };

  const security = route.operation.security;

  // Public and refresh-cookie endpoints
  if (
    Array.isArray(security) &&
    (
      security.length === 0 ||
      security.some((entry) => entry.refreshCookie)
    )
  ) {
    request.auth = {
      type: "noauth",
    };
  }

  // Dedicated operations token
  if (
    Array.isArray(security) &&
    security.some((entry) => entry.operationsAuth)
  ) {
    request.auth = {
      type: "bearer",

      bearer: [
        {
          key: "token",
          value: "{{operationsToken}}",
          type: "string",
        },
      ],
    };
  }

  // Request body templates
  if (route.operation.requestBody) {
    request.header.push({
      key: "Content-Type",
      value: "application/json",
    });

    let body = {};

    if (route.path === "/api/v1/auth/login") {
      body = {
        email: "{{email}}",
        password: "{{password}}",
      };
    }

    if (route.path === "/api/v1/auth/register") {
      body = {
        email: "{{email}}",
        password: "{{password}}",
        firstName: "Demo",
        lastName: "User",
      };
    }

    if (
      route.path.endsWith("/integration-tools/execute")
    ) {
      body = {
        toolName: "get_project_tasks",

        arguments: {
          projectId: "{{projectId}}",
          parentTaskId: null,
        },
      };

      variables.add("projectId");
    }

        if (
      route.operation.requestBody
        ?.content?.["application/json"]
        ?.schema?.required
        ?.includes("expectedVersion")
    ) {
      body = {
        status: "IN_PROGRESS",
        expectedVersion: 1,
      };
    }

    request.body = {
      mode: "raw",

      raw: JSON.stringify(body, null, 2),

      options: {
        raw: {
          language: "json",
        },
      },
    };
  }

  // Automatically save access token after authentication
  if (
    route.path === "/api/v1/auth/login" ||
    route.path === "/api/v1/auth/register" ||
    route.path === "/api/v1/auth/refresh"
  ) {
    item.event = [
      {
        listen: "test",

        script: {
          type: "text/javascript",

          exec: [
            "if (pm.response.code >= 200 && pm.response.code < 300) {",
            "  const body = pm.response.json();",
            "  if (body.data && body.data.accessToken) {",
            "    pm.environment.set('accessToken', body.data.accessToken);",
            "  }",
            "}",
          ],
        },
      },
    ];
  }

  folders.get(route.tag).item.push(item);
}

// ==========================================
// GENERATE POSTMAN COLLECTION
// ==========================================

const collection = {
  info: {
    name: "WorkSphere REST API",

    description:
      "Generated API request templates. " +
      "Populate environment variables and request bodies before execution. " +
      "Operational diagnostics require a separate operations token.",

    schema:
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },

  auth: {
    type: "bearer",

    bearer: [
      {
        key: "token",
        value: "{{accessToken}}",
        type: "string",
      },
    ],
  },

  item: Array.from(folders.values()),
};

writeJson(
  path.join(
    postmanDirectory,
    "WorkSphere.postman_collection.json"
  ),

  collection
);

// ==========================================
// GENERATE POSTMAN ENVIRONMENT
// ==========================================

const secretVariables = new Set([
  "password",
  "accessToken",
  "operationsToken",
]);

const environment = {
  name: "WorkSphere Local",

  values: Array.from(variables)
    .sort()
    .map((key) => ({
      key,

      value:
        key === "baseUrl"
          ? "http://localhost:4000"
          : "",

      type:
        secretVariables.has(key)
          ? "secret"
          : "default",

      enabled: true,
    })),

  _postman_variable_scope: "environment",
};

writeJson(
  path.join(
    postmanDirectory,
    "WorkSphere.local.postman_environment.json"
  ),

  environment
);

// ==========================================
// GENERATION SUMMARY
// ==========================================

console.log("\n========================================");
console.log("WorkSphere API Documentation");
console.log("========================================");

console.log(
  `Route modules: ${routeMounts.length}`
);

console.log(
  `API operations: ${discoveredRoutes.length}`
);

console.log(
  `Unique paths: ${Object.keys(specification.paths).length}`
);

console.log(
  `API categories: ${tagNames.size}`
);

console.log(
  "Operations authentication: ENABLED"
);

console.log(
  "Monitoring endpoint: /metrics"
);

console.log(
  "Documentation generated successfully."
);

console.log("========================================");
