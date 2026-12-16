# WorkSphere API Documentation

## 1. Overview

WorkSphere provides a modular REST API for multi-tenant
project management, workflow automation, analytics,
notifications and authorized integration tools.

The backend is implemented using Node.js, Express,
TypeScript, Prisma and PostgreSQL.

## 2. API Documentation Endpoints

| Service | URL |
|---------|-----|
| REST API | http://localhost:4000/api/v1 |
| Swagger UI | http://localhost:4000/api/docs/ |
| OpenAPI JSON | http://localhost:4000/api/docs/openapi.json |
| Analytics API | http://localhost:8000/api/v1 |
| Analytics Swagger | http://localhost:8000/docs |
| Analytics OpenAPI | http://localhost:8000/openapi.json |

## 3. API Inventory

Assessment 13 generated the following documentation:

- OpenAPI version: 3.0.3
- Route modules: 15
- API categories: 15
- Unique API paths: 38
- REST API operations: 53
- Postman requests: 53
- Authorized integration tools: 1

## 4. API Modules

The documented modules include:

- Authentication
- Organizations
- Teams
- Invitations
- Projects
- Milestones
- Tasks and subtasks
- Comments
- Activity
- Notifications
- Queue operations
- Integrations
- Webhooks
- Integration tools
- Health checks

## 5. Authentication

WorkSphere uses JWT access tokens and opaque refresh
tokens.

### Login

POST /api/v1/auth/login

Example request:

```json
{
  "email": "demo@example.com",
  "password": "example-password"
}
```

A successful login returns an access token inside
the response data object.

Authenticated requests must include:

```http
Authorization: Bearer <accessToken>
```

Refresh tokens are stored in an HttpOnly cookie named
worksphere_refresh.

The refresh endpoint rotates the refresh session.

Logout revokes the refresh session.

Actual credentials must never be committed to Git.

## 6. Authorization

Organization-scoped operations require an authenticated
user with an active membership in the requested
organization.

Role-based permissions are enforced by backend
authorization middleware.

Resource-level authorization is enforced by service
queries that scope records to the organization.

Documentation does not replace runtime authorization.

## 7. Response Conventions

Successful API responses generally use the following
envelope:

```json
{
  "success": true,
  "data": {}
}
```

Error responses generally use:

```json
{
  "success": false,
  "message": "Error description"
}
```

Common HTTP status codes:

| Code | Meaning |
|------|---------|
| 200 | Successful operation |
| 201 | Resource created |
| 400 | Invalid request |
| 401 | Authentication required |
| 403 | Access denied |
| 404 | Resource not found |
| 409 | Resource conflict |
| 500 | Internal server error |

Individual endpoint behavior is determined by its
controller and service implementation.

## 8. Swagger UI

Open:

http://localhost:4000/api/docs/

Use the Authorize option to enter a valid access token
for protected endpoints.

Swagger documentation uses a scoped Content Security
Policy without disabling the main API security headers.

## 9. Postman Collection

Import these files into Postman:

- docs/postman/WorkSphere.postman_collection.json
- docs/postman/WorkSphere.local.postman_environment.json

Select the WorkSphere Local environment.

Populate the following variables locally:

- baseUrl
- email
- password
- accessToken
- organizationId
- projectId
- Other resource identifiers as required

Login and refresh request scripts automatically capture
the returned access token.

The committed environment template does not contain
real credentials.

Generic request bodies must be populated according to
the corresponding controller validation requirements.

## 10. Agent Tool Contracts

Tool contracts are documented in:

docs/api/agent-tool-contracts.json

### Tool Discovery

GET /api/v1/organizations/{organizationId}/integration-tools

### Tool Execution

POST /api/v1/organizations/{organizationId}/integration-tools/execute

### Supported Tool

get_project_tasks

Example request:

```json
{
  "toolName": "get_project_tasks",
  "arguments": {
    "projectId": "project-demo-001",
    "parentTaskId": null
  }
}
```

The tool retrieves project tasks and subtasks.

It requires active organization membership and uses
organization-scoped task retrieval.

Unsupported tools and invalid arguments are rejected.

Additional argument properties are rejected by strict
runtime validation.

The available tool is read-only.

The current implementation exposes a REST tool
contract rather than a complete MCP server.

## 11. Documentation Generation

From services/api:

```bash
npm run docs:generate
```

The generator extracts Express route declarations using
the TypeScript syntax tree.

Generated files include:

- docs/api/openapi.json
- services/api/src/docs/openapi.ts
- docs/postman/WorkSphere.postman_collection.json
- docs/postman/WorkSphere.local.postman_environment.json

## 12. Documentation Validation

From services/api:

```bash
npm run docs:validate
```

Validation covers:

- OpenAPI specification validity
- Agent tool endpoint availability
- Tool contract inventory
- Postman request count consistency
- Credential-free environment templates

## 13. Continuous Integration

The GitHub Actions backend validation job generates
and validates API documentation.

Generated documentation is checked for synchronization
with committed files.

Documentation artifacts are uploaded for inspection.

## 14. Assessment Evidence

Local verification results:

- API operations generated: 53
- Unique paths: 38
- Postman requests: 53
- OpenAPI validation: Passed
- Agent tool contract validation: Passed
- Postman inventory validation: Passed
- Environment template validation: Passed
- Tool security tests: 18 passed
- TypeScript validation: Passed
- Backend compilation: Passed
- Docker API image build: Passed
- npm audit: Zero reported vulnerabilities

## 15. Known Limitations

- OpenAPI generation provides complete discovered route
  inventory, but not exhaustive controller-specific
  request and response schemas.
- Some request bodies use generic object templates.
- Postman inventory validation does not execute every
  endpoint.
- Tool output field minimization remains pending.
- Full MCP protocol support is not implemented.
- Live AI behavioral evaluation passed 6 of 10 cases.
- Production API documentation access policies require
  deployment-specific configuration.
- Webhook destination restrictions and queue endpoint
  authorization require production security hardening.