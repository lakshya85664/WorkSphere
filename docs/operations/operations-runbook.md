
# WorkSphere Operations Runbook

## 1. Purpose

This runbook describes operational monitoring, incident
triage, service recovery and escalation procedures.

## 2. Service Health

| Component | Health Signal |
|---|---|
| API | Liveness and readiness endpoints |
| PostgreSQL | Readiness database query |
| Redis | PING and queue diagnostics |
| Analytics | FastAPI health endpoint |
| Frontend | HTTP availability |
| Prometheus | API scrape availability |
| Grafana | Dashboard availability |

## 3. Monitoring Metrics

The API exposes the following custom metrics:

- worksphere_http_requests_total
- worksphere_http_request_duration_seconds
- worksphere_tool_executions_total
- worksphere_tool_execution_duration_seconds
- worksphere_webhook_deliveries_total

Default process metrics provide additional runtime
information.

Metric labels exclude organization identifiers,
user identifiers and raw request payloads.

## 4. Alert Rules

| Alert | Trigger | Severity |
|---|---|---|
| API unavailable | Scrape unavailable for one minute | Critical |
| High error rate | More than 5% HTTP 5xx responses | Warning |
| High latency | p95 exceeds two seconds | Warning |
| Tool failures | At least five failures in ten minutes | Warning |
| Webhook failures | At least five failures in ten minutes | Warning |

Thresholds are initial operational defaults.

They require tuning against measured production traffic.

## 5. Incident Severity

### SEV-1

Complete service outage, confirmed data loss,
or suspected tenant isolation violation.

Immediately contain the incident and escalate.

### SEV-2

Major feature unavailable or sustained degradation.

Investigate and restore the affected service.

### SEV-3

Minor defects or isolated failures.

Record and prioritize corrective work.

## 6. API Outage

1. Inspect container status.
2. Check API logs.
3. Verify PostgreSQL and Redis availability.
4. Inspect recent deployments.
5. Restart the affected service if appropriate.
6. Verify readiness and application functionality.

## 7. Database Incident

1. Determine whether the database is unavailable
   or experiencing data corruption.
2. Suspend affected writes when necessary.
3. Preserve relevant logs.
4. Identify the latest verified backup.
5. Restore into a separate recovery database.
6. Validate application records and tenant isolation.
7. Obtain approval before production cutover.

## 8. Redis and Queue Incident

1. Inspect Redis connectivity.
2. Review waiting, active and failed jobs.
3. Identify repeated processing failures.
4. Preserve queue state.
5. Verify idempotency before replaying jobs.
6. Resume processing gradually.

Never clear all Redis data as an initial recovery step.

## 9. AI Tool Incident

Investigate:

- Tool execution outcome
- Tool execution latency
- Authorization rejection
- Invalid tool arguments
- Dependency failures

Reject unauthorized or unknown tools.

Do not bypass organization membership checks
to recover a failed tool execution.

Disable affected integrations when necessary.

Preserve relevant evidence without exposing secrets
or private request payloads.

## 10. Webhook Incident

1. Check webhook delivery outcomes.
2. Verify approved destination configuration.
3. Inspect response status and retry attempts.
4. Confirm signing-secret configuration.
5. Disable an unsafe destination.
6. Verify idempotency before replay.

Current webhook retries are bounded but in-memory.

Durable retry recovery across process restarts
remains a known limitation.

## 11. Structured Logging

Request logs contain:

- Request identifier
- HTTP method
- HTTP response status
- Request duration
- Service name
- Environment

Tool logs contain approved tool names, outcomes
and execution duration.

Avoid logging credentials, authorization headers,
raw AI prompts and sensitive business payloads.

## 12. Backup Policy

Recommended initial targets:

- Daily database backups
- Seven daily backup copies
- Four weekly backup copies
- Encrypted off-host storage
- Monthly recovery drill

Proposed recovery objectives:

- RPO: 24 hours
- RTO: 4 hours

These are proposed objectives, not measured guarantees.

## 13. Docker Environment Recovery

The development environment experienced a failed
Docker storage migration and WSL registration issue.

The original Docker data disk was copied to a
separate backup location.

Do not delete the original disk or backup.

Verify restoration before declaring data recovery
successful.

## 14. AI Observability Limitations

Current instrumentation monitors integration tools.

Full LLM provider monitoring remains incomplete,
including:

- Model token consumption
- Provider request latency
- Model inference cost
- Retrieval quality monitoring
- Automated provider outage detection

The previous behavioral evaluation passed 6 of 10 cases.

It must not be represented as a successful
production behavioral quality gate.

## 15. Incident Closure

Before closing an incident:

- Verify service recovery
- Verify data integrity
- Verify authorization controls
- Record the root cause
- Record corrective actions
- Document remaining risks
- Assign follow-up ownership

## 16. Verification Status

This runbook defines intended operational procedures.

Production incident drills, alert delivery and recovery
objectives have not yet been validated in a live
production environment.
