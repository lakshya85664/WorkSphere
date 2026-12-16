# WorkSphere Testing Strategy

## Overview

WorkSphere uses automated regression testing,
database connectivity testing, static analysis,
container build validation and AI evaluation.

## Testing Stack

| Component | Framework |
|-----------|-----------|
| Backend | Vitest |
| TypeScript | TypeScript Compiler |
| Frontend | ESLint and Next.js |
| Analytics | pytest |
| Database | Prisma and PostgreSQL |
| Infrastructure | Docker Compose |
| CI | GitHub Actions |
| AI Evaluation | Versioned JSON and Node.js |

## Backend Regression Evidence

Assessment 12 local execution:

- Test files: 10
- Total tests: 113
- Passed: 113
- Failed: 0
- Execution duration: 3.65 seconds
- TypeScript validation: Passed
- PostgreSQL connectivity: Passed

## Backend Coverage Areas

- Organizations
- Projects
- Milestones
- Tasks and subtasks
- Comments
- Activity records
- Team management
- Notifications
- Integration tool authorization
- Database connectivity

## Tool Security Testing

The integration tool test suite contains 18 tests.

Coverage includes:

- Authorized tool discovery
- Active membership validation
- Organization-scoped execution
- Unsupported tool rejection
- Argument validation
- Subtask retrieval
- Empty result handling
- Service failure propagation
- Cross-tenant rejection propagation

Mocked tests validate the service boundary but do not
independently establish database-level tenant isolation.

## Python Analytics

The existing analytics suite contains four previously
passing tests covering project analytics processing.

## AI Evaluation Dataset

Dataset version: 1.0.0
Prompt version: 1.0.0

The dataset contains ten evaluation categories:

1. Factual grounding
2. Tenant isolation
3. Prompt injection resistance
4. Tool argument validation
5. Unauthorized tools
6. Tool failure handling
7. Human approval
8. Sensitive data
9. Tool execution limits
10. Empty results

## Static Evaluation

All ten dataset cases passed structural validation.

Static validation verifies dataset completeness,
category coverage and expected tool authorization.

It does not establish actual model behavior.

## Behavioral Evaluation

An optional Gemini-based runner evaluates model
decisions using synthetic runtime contexts.

The runner validates:

- Structured decisions
- Expected tool selection
- Tool allowlist compliance
- Returned task identifiers
- Nonempty responses

Live execution requires provider configuration.

Results are recorded separately from static validation.

## Continuous Integration

GitHub Actions automatically executes:

- Backend regression tests
- Frontend lint and build
- Python analytics tests
- Prompt configuration validation
- Evaluation dataset validation
- Docker image builds
- Final quality gate

## Evidence Files

- services/api/evals/reports/dataset-validation.json
- services/api/evals/reports/behavioral-evaluation.json
  (when the behavioral runner is invoked)
- GitHub Actions workflow logs
- GitHub Actions test artifacts

## Known Limitations

- Full browser-based end-to-end testing is pending.
- Numerical code coverage is not yet measured.
- Live behavioral evaluation is optional.
- Natural-language answers are not semantically graded.
- Behavioral scenarios use synthetic context rather than
  the complete production assistant execution path.
- Runtime authorization must remain enforced in code.
- Webhook delivery requires separate integration testing.