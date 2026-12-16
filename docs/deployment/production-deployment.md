
# WorkSphere Production Deployment

## 1. Overview

WorkSphere uses a containerized multi-service architecture
for project management, workflow automation, analytics,
real-time communication and authorized AI tool execution.

The production configuration targets a single Linux server
running Docker Engine and Docker Compose.

## 2. Production Services

| Service | Responsibility |
|---|---|
| Nginx | HTTPS reverse proxy and request rate limiting |
| Web | Next.js frontend |
| API | Express REST API and Socket.IO |
| Analytics | Python FastAPI analytics service |
| PostgreSQL | Persistent relational database |
| Redis | Queue infrastructure and caching |
| Prometheus | Metrics collection and alert evaluation |
| Grafana | Operational monitoring dashboards |

## 3. Deployment Architecture

```mermaid
flowchart TD
    U[Browser] -->|HTTPS| N[Nginx]
    N --> W[Next.js Frontend]
    N --> A[Express API]
    N --> F[FastAPI Analytics]
    F --> A
    A --> P[(PostgreSQL)]
    A --> R[(Redis)]
    M[Prometheus] -->|Protected Metrics| A
    G[Grafana] --> M
```

## 4. Recommended Server Resources

Initial small-scale deployment recommendation:

- 4 virtual CPUs
- 8 GB RAM
- 80 GB SSD storage
- Linux operating system
- Docker Engine and Compose plugin
- Public IP address
- Domain name and TLS certificates

These are planning recommendations, not measured
production capacity requirements.

## 5. Environment Configuration

Production configuration is located in:

infrastructure/production/

Copy .env.example to .env and configure:

- Public HTTPS origin
- PostgreSQL credentials
- JWT access secret
- Webhook encryption key
- Approved webhook destinations
- Operations authentication token
- Grafana administrator credentials

Use cryptographically secure random secrets.

Use URL-safe PostgreSQL passwords or correctly encode
credentials embedded in DATABASE_URL.

Never commit production credentials.

The operations token must also be written to:

secrets/operations-token.txt

The token file must contain the same token configured
in the API environment.

Restrict access to environment and secret files.

## 6. TLS Configuration

Provision trusted TLS certificates for the deployment domain.

Required certificate files:

- certificates/fullchain.pem
- certificates/privkey.pem

Configure DNS to point to the deployment server.

Establish a certificate renewal procedure.

The supplied Nginx configuration requires these certificate
files before it can start successfully.

## 7. Deployment Procedure

From the production configuration directory:

```bash
docker compose config --quiet
docker compose build
docker compose up -d
docker compose ps
```

Inspect service logs:

```bash
docker compose logs --tail=100 api
docker compose logs --tail=100 nginx
docker compose logs --tail=100 prometheus
```

## 8. Network Security

Only Nginx publishes public application ports.

PostgreSQL and Redis have no published host ports.

Prometheus and Grafana bind to the host loopback interface.

The reverse proxy blocks public access to:

- /metrics
- /api/v1/queue
- /api/docs

Authentication endpoints use request rate limiting.

Restrict SSH access and configure a host firewall.

Network-level outbound webhook restrictions remain
a production hardening requirement.

## 9. Monitoring Access

Use SSH port forwarding to access monitoring services:

```bash
ssh -L 3001:127.0.0.1:3001 -L 9090:127.0.0.1:9090 user@server
```

Local monitoring addresses:

- Grafana: http://localhost:3001
- Prometheus: http://localhost:9090

Do not expose these interfaces directly to the internet.

## 10. Health Verification

Application endpoints:

- GET /api/v1/health
- GET /api/v1/health/live
- GET /api/v1/health/ready

Readiness verifies PostgreSQL and Redis connectivity.

Monitoring and queue diagnostics require the
dedicated operations token.

## 11. Database Backup and Recovery

Use PostgreSQL custom-format archives.

Windows helper scripts are available under
infrastructure/scripts/.

For Linux production hosts, use equivalent pg_dump
and pg_restore commands.

Maintain encrypted off-host backups and periodically
verify restoration into a separate recovery database.

## 12. Rollback Strategy

Record the deployed Git commit before every release.

Retain the previous application image or release reference.

If a release fails:

1. Stop the affected rollout.
2. Review logs and health checks.
3. Restore the previous compatible application release.
4. Evaluate database migration compatibility.
5. Verify application functionality.

Do not automatically reverse database migrations
without reviewing data compatibility.

## 13. Deployment Verification Checklist

- [ ] Production credentials configured
- [ ] TLS certificates installed
- [ ] DNS configured
- [ ] Container images built
- [ ] All eight services running
- [ ] Database and Redis readiness verified
- [ ] Authentication and authorization verified
- [ ] HTTPS and WebSocket connectivity verified
- [ ] Prometheus metrics collected
- [ ] Grafana dashboard populated
- [ ] Backup and recovery drill completed
- [ ] Cloud deployment URL recorded

## 14. Current Verification Status

Completed:

- Backend regression: 113 tests passed
- TypeScript compilation passed
- OpenAPI validation: 55 operations
- Production static configuration: 6/6 files passed
- Production service inventory: 8 services
- Grafana dashboard: 10 configured panels
- Prometheus: 5 configured alert rules

Pending:

- Production Docker runtime verification
- Cloud server provisioning
- Live HTTPS verification
- Live monitoring verification
- Database restoration drill
- Production security review

Docker Desktop experienced a WSL distribution failure
during a storage migration.

The existing Docker data disk was copied to a separate
backup location. Restoration has not been verified.

The application is not yet certified production-ready.
