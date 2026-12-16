This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Integrated AI Project Assistant

WorkSphere includes a read-only project assistant
integrated into the project details page.

### Capabilities

- Authenticated and organization-scoped task retrieval.
- Project progress summaries.
- Task priority and deadline analysis.
- Configurable Google Gemini integration.
- Deterministic fallback during provider outages.
- Versioned system prompts.
- Request correlation IDs and structured logging.
- Retrieved task context and provider identification.
- Input validation and bounded concurrent requests.

### Configuration

Configure the following variables in services/api/.env:

- AI_ENABLED=true
- AI_PROVIDER=gemini
- GEMINI_MODEL=gemini-3.5-flash-lite
- GEMINI_API_KEY=<your-server-side-key>

Never commit provider credentials.

Set AI_PROVIDER=mock for deterministic demonstrations.
Set AI_ENABLED=false to disable the assistant.

### Assistant Endpoint

POST /api/v1/organizations/{organizationId}/assistant/ask

Authentication and active organization membership
are required.

## Architecture and Assessment Documentation

- [System Architecture](docs/architecture/system-architecture.md)
- [Concurrency Capstone](docs/capstone/concurrent-task-updates.md)
- [Incident Response](docs/incidents/incident-response-report.md)
- [API Documentation](docs/api/README.md)
- [Production Deployment](docs/deployment/production-deployment.md)
- [Operations Runbook](docs/operations/operations-runbook.md)

## Validation Summary

- 15 assessment development milestones merged.
- 155 backend regression tests passed before AI integration.
- 4 Python analytics tests passed.
- 51 incident and consistency assertions passed.
- 56 REST API operations across 41 paths.
- 56 Postman requests.
- 10 structured incident evidence reports.
- 5 locally deployed Docker services.
- AI assistant frontend and backend builds passed.
- Integrated task retrieval and deterministic fallback demonstrated.

## Known Limitations and Future Work

- Live Gemini generation has not been successfully verified
  because of model availability and provider overload.
- Deterministic fallback is functional.
- Vector embeddings and semantic RAG remain pending.
- Full autonomous agent orchestration and human approval
  workflows remain pending.
- The assistant currently supports one authorized integration tool.
- Assistant context is limited to 50 retrieved tasks.
- Generated claims are not independently verified.
- Email provider resilience was tested using fixtures.
- Durable notification idempotency remains pending.
- Concurrent task updates were tested using two requests
  from the same authenticated account.
- Public deployment, HTTPS and production restore
  verification remain pending.

The application is a functional local assessment
implementation, not a fully verified production release.
