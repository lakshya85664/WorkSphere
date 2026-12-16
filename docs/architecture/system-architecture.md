# WorkSphere — System Architecture

## 1. Overview

WorkSphere is a multi-tenant project and task management
platform designed around modular services, secure access,
transactional persistence, asynchronous processing,
real-time communication and operational resilience.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL, Prisma ORM |
| Cache and Queue | Redis, BullMQ |
| Real-time Communication | Socket.IO |
| Analytics | Python, FastAPI |
| Containerization | Docker Compose |
| Monitoring Configuration | Prometheus, Grafana |
| Reverse Proxy Configuration | Nginx |
| CI/CD | GitHub Actions |
| Testing | Vitest, pytest |

## 3. High-Level Architecture

```mermaid
flowchart TD
    U[User Browser] --> W[Next.js Frontend]
    W --> A[Express REST API]
    W --> S[Socket.IO]
    W --> P[FastAPI Analytics]

    A --> AUTH[Authentication and RBAC]
    AUTH --> B[Business Services]
    B --> ORM[Prisma ORM]
    ORM --> DB[(PostgreSQL)]

    B --> Q[BullMQ Queue]
    Q --> R[(Redis)]
    R --> WK[Background Worker]
    WK --> S
    S --> W

    P --> A

    A --> O[Logs and Metrics]
    O --> M[Prometheus Configuration]
    M --> G[Grafana Configuration]
```

## 4. Component Responsibilities

### Frontend

- Authentication and session handling.
- Organization and project management.
- Task and subtask management.
- Team collaboration.
- Analytics visualization.
- Real-time task refresh.
- Optimistic concurrency conflict handling.

### Backend

- REST API endpoints.
- Authentication and authorization.
- Organization membership enforcement.
- Project and task business logic.
- Transactional activity and audit records.
- Integration tool authorization.
- Webhook delivery.
- Health and readiness endpoints.

### PostgreSQL

PostgreSQL is the authoritative source of business data.

The database maintains users, organizations, memberships,
projects, milestones, tasks, comments, notifications,
activity logs, audit logs and integration records.

Composite tenant relationships help prevent invalid
cross-organization references.

### Redis and BullMQ

Redis supports asynchronous task event processing.

BullMQ provides job identifiers, retry configuration,
exponential backoff and retained-job deduplication.

The current task worker broadcasts task events through
Socket.IO. It does not create database notifications.

### Analytics Service

FastAPI provides project analytics by consuming authorized
backend task data.

### Observability

The backend provides:

- Structured application logs.
- Request correlation identifiers.
- HTTP request metrics.
- Integration tool execution metrics.
- Webhook delivery metrics.
- Liveness and readiness endpoints.

Production monitoring configurations are included.
The complete production monitoring stack has not yet
been runtime-verified.

## 5. Request Data Flow

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as Express API
    participant R as Authorization
    participant S as Task Service
    participant D as PostgreSQL
    participant Q as BullMQ

    U->>A: Authenticated task request
    A->>R: Validate token and membership
    R-->>A: Authorized context
    A->>S: Execute business operation
    S->>D: Scoped database transaction
    D-->>S: Transaction committed
    S->>Q: Publish task event
    S-->>A: Task result
    A-->>U: HTTP response
```

## 6. Tenant Isolation

Tenant isolation is enforced through:

1. Authentication.
2. Active organization membership validation.
3. Organization-scoped resource queries.
4. Composite database relationships.
5. Integration tool authorization.

Runtime incident testing verified that unauthorized
organization access returned HTTP 403 and foreign
project identifier substitution returned HTTP 404.

## 7. Concurrency Control

Tasks contain an integer version field.

New tasks begin with version 1.

Task updates require an expectedVersion value.

The update condition includes the task identifier,
organization identifier, project identifier and
current version.

Successful updates increment the version atomically.

Stale updates return HTTP 409 Conflict.

Activity and audit records are created inside the
successful database transaction.

The frontend refreshes task data after a conflict
and asks the user to review the current state.

## 8. Resilience Architecture

```mermaid
flowchart TD
    REQ[Dependency Request] --> E{Capability Enabled}
    E -->|No| F[Safe Fallback]
    E -->|Yes| C{Circuit State}
    C -->|Open| F
    C -->|Closed or Probe| P[Provider Operation]
    P --> T{Success Within Timeout}
    T -->|Yes| S[Return Primary Result]
    T -->|No| L[Record Incident Trace]
    L --> B[Update Failure Counter]
    B --> F
```

Reusable resilience components support:

- Execution timeouts.
- Cooperative cancellation.
- Circuit breaker state.
- Controlled recovery.
- Capability disabling.
- Correlation identifiers.
- Safe fallback responses.

Email and AI adapters have been implemented and tested
using deterministic provider fixtures.

They are not currently connected to live email or model
providers or deployed application endpoints.

## 9. Deployment Architecture

The verified local Docker environment contains:

- PostgreSQL.
- Redis.
- Express API.
- FastAPI analytics.
- Next.js frontend.

A separate production configuration provides Nginx,
HTTPS configuration, Prometheus and Grafana.

Public production deployment remains pending.

## 10. Architectural Limitations

- Provider resilience state is process-local.
- Provider cancellation requires cooperation.
- Permanent job idempotency is not implemented.
- Transactional outbox delivery remains future work.
- Email delivery has not been connected to a live provider.
- Full live AI agent execution is not implemented.
- Production monitoring requires runtime verification.
- Public deployment and HTTPS verification remain pending.

## 11. Conclusion

WorkSphere demonstrates modular application architecture,
tenant isolation, transactional consistency, real-time
communication, optimistic concurrency and controlled
incident recovery within the verified local environment.