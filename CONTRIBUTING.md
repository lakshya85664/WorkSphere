# Contributing to WorkSphere

## Development Environment

WorkSphere uses:

- Next.js and TypeScript
- Node.js and Express
- PostgreSQL and Prisma
- Redis and BullMQ
- Python and FastAPI
- Docker Compose

## Local Setup

Configure the required environment files and run:

    cd infrastructure
    docker compose up -d --build

## Branching Strategy

- main: Stable release branch
- develop: Integration branch
- feature/*: New functionality
- fix/*: Bug fixes
- hotfix/*: Urgent production fixes
- docs/*: Documentation changes

## Development Workflow

1. Create a branch from develop.
2. Implement the required changes.
3. Run relevant automated tests.
4. Commit changes using conventional commits.
5. Open a pull request.
6. Review security and test results.
7. Merge after approval.

## Commit Convention

Examples:

    feat: implement task management
    fix: resolve authorization issue
    docs: update architecture documentation
    test: add integration tests
    chore: update dependencies
    ci: configure automated builds
    refactor: simplify service architecture

## Quality Checks

Backend:

    npm run lint
    npm run build
    npm test

Frontend:

    npm run lint
    npm run build

Analytics:

    python -m pytest -q

Infrastructure:

    docker compose config --quiet

## Security Requirements

- Never commit environment secrets.
- Enforce organization-level authorization.
- Validate external inputs.
- Do not bypass authentication.
- Avoid logging sensitive information.
- Use synthetic data for testing.

## AI Engineering Requirements

- Version all production prompts.
- Validate tool arguments.
- Enforce tool allowlists.
- Preserve tenant isolation.
- Require approval for consequential actions.
- Evaluate prompt changes before release.
- Record known limitations.