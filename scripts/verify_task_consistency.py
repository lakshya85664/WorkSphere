import json
import subprocess

from pathlib import Path
from datetime import datetime, timezone


ROOT = Path(__file__).resolve().parent.parent

EVIDENCE_DIR = ROOT / "docs" / "incidents" / "evidence"
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)

TASK_ID = "cmxq10n4h0005lf37pldgkgro"


def query(sql):
    result = subprocess.run(
        [
            "docker",
            "exec",
            "-i",
            "worksphere-postgres",
            "sh",
            "-c",
            'psql -U "$POSTGRES_USER" '
            '-d "$POSTGRES_DB" -At '
            '-v ON_ERROR_STOP=1',
        ],
        input=sql,
        capture_output=True,
        text=True,
        timeout=30,
        check=True,
    )

    return json.loads(result.stdout.strip())


def main():
    print("=" * 65)
    print("WORKSPHERE - TASK CONSISTENCY VERIFICATION")
    print("=" * 65)

    task = query(f"""
        SELECT row_to_json(t)
        FROM (
            SELECT id, title, status, version
            FROM tasks
            WHERE id = '{TASK_ID}'
        ) t;
    """)

    activity = query(f"""
        SELECT COALESCE(
            json_agg(t), '[]'::json
        )
        FROM (
            SELECT action, description, "createdAt"
            FROM activity_logs
            WHERE "entityId" = '{TASK_ID}'
              AND "entityType" = 'TASK'
            ORDER BY "createdAt"
        ) t;
    """)

    audit = query(f"""
        SELECT COALESCE(
            json_agg(t), '[]'::json
        )
        FROM (
            SELECT action, "resourceType", "createdAt"
            FROM audit_logs
            WHERE "resourceId" = '{TASK_ID}'
              AND "resourceType" = 'TASK'
            ORDER BY "createdAt"
        ) t;
    """)

    notifications = query(f"""
        SELECT COALESCE(
            json_agg(t), '[]'::json
        )
        FROM (
            SELECT type, title, "createdAt"
            FROM notifications
            WHERE link LIKE '%{TASK_ID}%'
            ORDER BY "createdAt"
        ) t;
    """)

    print("\nTASK")
    print(json.dumps(task, indent=2))

    print("\nACTIVITY HISTORY")
    print(json.dumps(activity, indent=2))

    print("\nAUDIT HISTORY")
    print(json.dumps(audit, indent=2))

    print("\nNOTIFICATIONS")
    print(json.dumps(notifications, indent=2))

    checks = {
        "correct_task_version":
            task["version"] == 2,

        "winning_status_preserved":
            task["status"] == "IN_PROGRESS",

        "exactly_two_activity_records":
            len(activity) == 2,

        "exactly_two_audit_records":
            len(audit) == 2,

        "no_duplicate_assignment_notification":
            len([
                item for item in notifications
                if item["type"] == "TASK_ASSIGNED"
            ]) <= 1,
    }

    passed = all(checks.values())

    evidence = {
        "assessment": 15,
        "test": "Task transaction consistency",
        "timestamp": datetime.now(
            timezone.utc
        ).isoformat(),
        "task": task,
        "activity": activity,
        "audit": audit,
        "notifications": notifications,
        "checks": checks,
        "result": "PASS" if passed else "FAIL",
    }

    output = EVIDENCE_DIR / "task_consistency.json"

    output.write_text(
        json.dumps(evidence, indent=2),
        encoding="utf-8",
    )

    print("\n" + "=" * 65)
    print("VALIDATION RESULTS")
    print("=" * 65)

    for name, result in checks.items():
        print(f"{'PASS' if result else 'FAIL'}: {name}")

    print(f"\nActivity records: {len(activity)}")
    print(f"Audit records: {len(audit)}")
    print(f"Notifications: {len(notifications)}")
    print(f"Evidence: {output.relative_to(ROOT)}")
    print(f"Overall: {evidence['result']}")

    if not passed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()