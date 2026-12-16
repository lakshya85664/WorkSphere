# WorkSphere — Concurrent Task Update Capstone

## 1. Problem Statement

Multiple users or clients may update the same task at
approximately the same time.

Without concurrency protection, a later request may
silently overwrite an earlier successful update.

## 2. Solution

Optimistic concurrency control was implemented using
an integer version field on the Task model.

Each update request must include expectedVersion.

The database update condition includes the task ID,
organization ID, project ID and expected version.

The successful update increments the task version.

A stale request receives HTTP 409 Conflict.

## 3. Database Migration

Migration:

20261216104515_add_task_version

The migration adds:

```prisma
version Int @default(1)
```

Existing task records remain available with version 1.

## 4. Concurrent Request Sequence

```mermaid
sequenceDiagram
    participant A as Client A
    participant B as Client B
    participant API as WorkSphere API
    participant DB as PostgreSQL

    A->>API: Read task
    B->>API: Read task
    API-->>A: Version 1
    API-->>B: Version 1

    par Concurrent updates
        A->>API: IN_PROGRESS, expectedVersion 1
    and
        B->>API: DONE, expectedVersion 1
    end

    API->>DB: Conditional update
    DB-->>API: Success, version 2
    API-->>A: HTTP 200

    API->>DB: Competing conditional update
    DB-->>API: Version mismatch
    API-->>B: HTTP 409
```

## 5. Runtime Test

Test task:

Assessment 15 - Concurrency Test

Initial status: TODO

Initial version: 1

Two simultaneous HTTP requests were submitted using
the same authenticated demo account.

| Request | Requested Status | HTTP Result |
|---|---|---|
| A | IN_PROGRESS | 200 |
| B | DONE | 409 |

Final status: IN_PROGRESS

Final version: 2

## 6. Verification Results

- Exactly one request succeeded.
- Exactly one request received a conflict.
- Version incremented exactly once.
- Winning status persisted.
- Successful response contained the correct version.
- PostgreSQL independently confirmed the final state.

## 7. Activity and Audit Consistency

The task contained exactly two activity records:

- ASSIGNED: Initial task creation.
- STATUS_CHANGED: Successful task update.

The task contained exactly two audit records:

- TASK_CREATED.
- TASK_UPDATED.

The rejected update produced no additional activity
or audit records.

## 8. Notification Consistency

No assignment notification records were found for
the dedicated test task.

Therefore, no duplicate notifications were observed,
but actual notification delivery deduplication was
not demonstrated by this scenario.

## 9. Duplicate Background Job Exercise

An existing completed BullMQ task event was submitted
again using its original job identifier.

The following remained unchanged:

- Completed job state.
- Execution attempt count.
- Completion timestamp.
- Original job payload.

This demonstrates duplicate submission protection
while the original job remains retained.

It does not establish permanent idempotency or
retry safety after partial execution.

## 10. Frontend Conflict Handling

Task status and assignment requests include the
current task version.

When the backend returns HTTP 409, the frontend
refreshes the task data and displays a conflict message.

The frontend does not automatically overwrite the
winning update.

TypeScript validation and the frontend production
build passed.

## 11. Automated Tests

| Test Group | Passed |
|---|---|
| Task concurrency utilities | 18 |
| Task service tests | 26 |
| Total | 44 |

## 12. Evidence

- docs/incidents/evidence/task_concurrency_test.json
- docs/incidents/evidence/task_consistency.json
- docs/incidents/evidence/duplicate_job_incident.json

## 13. Limitations

The runtime concurrency exercise used two simultaneous
requests from one authenticated account, rather than
two independently authenticated users.

Actual notification retry deduplication requires
additional implementation and testing.

The concurrency mechanism is enforced on task updates;
task deletion is outside the current version check.

## 14. Conclusion

The runtime exercise successfully demonstrated that
competing task updates cannot silently overwrite each
other and that the successful transaction preserves
consistent activity and audit history.