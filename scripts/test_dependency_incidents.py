import json
import subprocess
import time

from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError


ROOT = Path(__file__).resolve().parent.parent

EVIDENCE_DIR = ROOT / "docs" / "incidents" / "evidence"
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)

BASE_URL = "http://localhost:4000/api/v1/health"


def docker(*args):
    result = subprocess.run(
        ["docker", *args],
        capture_output=True,
        text=True,
        timeout=30,
    )

    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip())

    return result.stdout.strip()


def health(endpoint):
    started = time.monotonic()

    try:
        with urlopen(
            BASE_URL + endpoint,
            timeout=12,
        ) as response:
            status = response.status
            body = json.loads(response.read())

    except HTTPError as error:
        status = error.code
        body = json.loads(error.read())

    return {
        "http_status": status,
        "duration_ms": round(
            (time.monotonic() - started) * 1000
        ),
        "response": body,
    }


def wait_for_recovery(timeout=60):
    deadline = time.monotonic() + timeout

    while time.monotonic() < deadline:
        try:
            result = health("/ready")

            if result["http_status"] == 200:
                return result

        except Exception:
            pass

        time.sleep(2)

    raise RuntimeError(
        "API readiness did not recover within 60 seconds."
    )


def run_incident(name, container, dependency):
    print("\n" + "=" * 65)
    print(name.upper())
    print("=" * 65)

    before = health("/ready")

    if before["http_status"] != 200:
        raise RuntimeError(
            "Baseline readiness check failed."
        )

    state = docker(
        "inspect",
        "--format",
        "{{.State.Status}}",
        container,
    )

    if state != "running":
        raise RuntimeError(
            f"Unexpected container state: {state}"
        )

    print("Baseline readiness: HTTP 200")
    print(f"Pausing {container}...")

    try:
        docker("pause", container)

        during = health("/ready")
        liveness = health("/live")

        print(
            "Readiness during incident:",
            during["http_status"],
        )

        print(
            "Liveness during incident:",
            liveness["http_status"],
        )

        print(
            "Dependency status:",
            during["response"].get("checks"),
        )

        print(
            "Detection time:",
            during["duration_ms"],
            "ms",
        )

    finally:
        print(f"Restoring {container}...")

        current_state = docker(
            "inspect",
            "--format",
            "{{.State.Status}}",
            container,
        )

        if current_state == "paused":
            docker("unpause", container)

    after = wait_for_recovery()

    checks = {
        "healthy_before_incident":
            before["http_status"] == 200,

        "incident_detected":
            during["http_status"] == 503,

        "correct_dependency_identified":
            during["response"]
            .get("checks", {})
            .get(dependency) == "unavailable",

        "bounded_detection":
            during["duration_ms"] <= 6000,

        "api_process_remained_alive":
            liveness["http_status"] == 200,

        "readiness_recovered":
            after["http_status"] == 200,
    }

    passed = all(checks.values())

    evidence = {
        "incident": name,
        "timestamp": datetime.now(
            timezone.utc
        ).isoformat(),

        "environment": "local Docker",
        "simulation": "temporary container pause",

        "root_cause":
            f"Controlled unresponsiveness of {dependency}",

        "containment":
            "Readiness endpoint reports unavailable",

        "recovery":
            "Container resumed and readiness rechecked",

        "before": before,
        "during": during,
        "liveness": liveness,
        "after": after,
        "checks": checks,

        "result": "PASS" if passed else "FAIL",
    }

    filename = (
        EVIDENCE_DIR / f"{dependency}_incident.json"
    )

    filename.write_text(
        json.dumps(evidence, indent=2),
        encoding="utf-8",
    )

    for check, result in checks.items():
        print(
            f"{'PASS' if result else 'FAIL'}: {check}"
        )

    print(f"Evidence: {filename.relative_to(ROOT)}")
    print(f"Overall: {evidence['result']}")

    return evidence


def main():
    print("=" * 65)
    print("WORKSPHERE - DEPENDENCY INCIDENT DRILLS")
    print("=" * 65)

    results = []

    results.append(
        run_incident(
            "Database latency / unresponsiveness",
            "worksphere-postgres",
            "database",
        )
    )

    results.append(
        run_incident(
            "Redis unavailability",
            "worksphere-redis",
            "redis",
        )
    )

    summary = {
        "assessment": 15,
        "timestamp": datetime.now(
            timezone.utc
        ).isoformat(),

        "total_incidents": len(results),

        "passed": sum(
            item["result"] == "PASS"
            for item in results
        ),

        "failed": sum(
            item["result"] == "FAIL"
            for item in results
        ),

        "incidents": [
            {
                "name": item["incident"],
                "result": item["result"],
            }
            for item in results
        ],
    }

    output = (
        EVIDENCE_DIR / "dependency_incident_summary.json"
    )

    output.write_text(
        json.dumps(summary, indent=2),
        encoding="utf-8",
    )

    print("\n" + "=" * 65)
    print("INCIDENT DRILL SUMMARY")
    print("=" * 65)

    print(json.dumps(summary, indent=2))

    if summary["failed"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()