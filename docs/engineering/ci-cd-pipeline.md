# WorkSphere CI/CD Pipeline

## Overview

WorkSphere uses GitHub Actions to automate application
validation and container build verification.

The pipeline validates backend, frontend, Python analytics,
AI prompt configurations, and Docker infrastructure.

## Pipeline Triggers

- Pushes to main and develop
- Pushes to feature and fix branches
- Pull requests targeting main or develop
- Manual workflow execution

## Pipeline Stages

### Backend Validation

- Node.js dependency installation
- PostgreSQL and Redis service initialization
- Prisma schema validation
- Database migration deployment
- TypeScript validation
- Backend compilation
- Automated backend tests

### Frontend Validation

- Node.js dependency installation
- ESLint validation
- TypeScript validation
- Next.js production build

### Python Analytics Validation

- Python dependency installation
- Source compilation
- Automated pytest execution
- JUnit test evidence generation

### AI Prompt Validation Gate

- Prompt registry validation
- Semantic version validation
- Tool allowlist validation
- Safety configuration validation
- Negative testing of unsafe configurations

### Docker Build Validation

- Docker Compose configuration validation
- API container image build
- Analytics container image build
- Frontend container image build
- Build cache utilization

### Final Quality Gate

The final quality gate verifies that every required
validation job completed successfully.

A failed or skipped dependency causes the final
quality gate to fail.

## Security

- CI uses temporary database credentials.
- JWT and encryption secrets are generated during CI.
- Production credentials are not required.
- Workflow permissions are restricted to repository read access.
- Environment files remain excluded from version control.

## Branch Protection

The WorkSphere Quality Gate should be configured as
a required status check for protected branches,
where supported by the GitHub repository plan.

## Failure Handling

1. Identify the failed job.
2. Review the associated workflow logs.
3. Correct the issue on the feature branch.
4. Push the correction.
5. Wait for automated validation.
6. Merge only after successful checks.

## Evidence

GitHub Actions provides workflow execution logs,
job summaries, and downloadable analytics test reports.

## Current Limitations

- Automated production deployment is not yet configured.
- Docker images are built but not published to a registry.
- Container runtime smoke tests are not part of this workflow.
- AI validation currently checks prompt configuration.
- Behavioral LLM evaluations require the evaluation harness.
- Branch protection depends on repository plan capabilities.

Production deployment and observability are covered
in subsequent assessments.