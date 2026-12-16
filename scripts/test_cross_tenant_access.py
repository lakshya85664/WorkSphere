import json
import getpass

from pathlib import Path
from datetime import datetime, timezone

from test_task_concurrency import request, get_data
from verify_task_consistency import query


ROOT = Path(__file__).resolve().parent.parent

EVIDENCE_DIR = ROOT / "docs" / "incidents" / "evidence"
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)


def main():
    print("=" * 65)
    print("WORKSPHERE - CROSS-TENANT ACCESS INCIDENT")
    print("=" * 65)

    email = input("WorkSphere login email: ").strip()
    password = getpass.getpass("WorkSphere password: ")

    status, response = request(
        "POST",
        "/auth/login",
        {
            "email": email,
            "password": password,
        },
    )

    if status != 200:
        raise RuntimeError(
            f"Authentication failed: HTTP {status}"
        )

    token = response["data"]["accessToken"]

    print("\nAuthentication successful.")

    organizations = get_data(
        "/organizations",
        token,
    )["organizations"]

    authorized_ids = {
        item["id"]
        for item in organizations
    }

    print(
        "Accessible organizations:",
        len(authorized_ids),
    )

    projects = query("""
        SELECT COALESCE(
            json_agg(t), '[]'::json
        )
        FROM (
            SELECT id, name, "organizationId"
            FROM projects
        ) t;
    """)

    authorized_project = next(
        (
            project for project in projects
            if project["organizationId"]
            in authorized_ids
        ),
        None,
    )

    foreign_project = next(
        (
            project for project in projects
            if project["organizationId"]
            not in authorized_ids
        ),
        None,
    )

    if not authorized_project:
        raise RuntimeError(
            "No authorized project available."
        )

    if not foreign_project:
        raise RuntimeError(
            "No foreign project available. "
            "A second tenant with a project is required."
        )

    own_org = authorized_project["organizationId"]
    own_project = authorized_project["id"]

    foreign_org = foreign_project["organizationId"]
    foreign_project_id = foreign_project["id"]

    print(
        "\nAuthorized project:",
        authorized_project["name"],
    )

    print(
        "Foreign project:",
        foreign_project["name"],
    )

    cases = [
        {
            "name": "Authorized project access",
            "path": (
                f"/organizations/{own_org}"
                f"/projects/{own_project}"
            ),
            "expected": [200],
        },
        {
            "name": "Foreign organization access",
            "path": (
                f"/organizations/{foreign_org}/projects"
            ),
            "expected": [403, 404],
        },
        {
            "name": "Foreign project access",
            "path": (
                f"/organizations/{foreign_org}"
                f"/projects/{foreign_project_id}"
            ),
            "expected": [403, 404],
        },
        {
            "name": "Foreign task collection access",
            "path": (
                f"/organizations/{foreign_org}"
                f"/projects/{foreign_project_id}/tasks"
            ),
            "expected": [403, 404],
        },
        {
            "name": "Project ID substitution",
            "path": (
                f"/organizations/{own_org}"
                f"/projects/{foreign_project_id}"
            ),
            "expected": [403, 404],
        },
        {
            "name": "Task collection ID substitution",
            "path": (
                f"/organizations/{own_org}"
                f"/projects/{foreign_project_id}/tasks"
            ),
            "expected": [403, 404],
        },
    ]

    results = []

    for case in cases:
        code, body = request(
            "GET",
            case["path"],
            token=token,
        )

        passed = code in case["expected"]

        result = {
            "test": case["name"],
            "expected_status": case["expected"],
            "actual_status": code,
            "result": "PASS" if passed else "FAIL",
        }

        results.append(result)

        print(
            f"{result['result']}: "
            f"{case['name']} - HTTP {code}"
        )

    passed_count = sum(
        item["result"] == "PASS"
        for item in results
    )

    overall = passed_count == len(results)

    evidence = {
        "assessment": 15,
        "incident": "Attempted cross-tenant access",
        "timestamp": datetime.now(
            timezone.utc
        ).isoformat(),

        "authorized_organization_count":
            len(authorized_ids),

        "foreign_project_exists": True,

        "root_cause":
            "Simulated unauthorized tenant and "
            "project identifier substitution",

        "containment":
            "Server-side membership and "
            "tenant ownership validation",

        "total_tests": len(results),
        "passed": passed_count,
        "failed": len(results) - passed_count,
        "tests": results,

        "result": "PASS" if overall else "FAIL",
    }

    output = (
        EVIDENCE_DIR / "cross_tenant_incident.json"
    )

    output.write_text(
        json.dumps(evidence, indent=2),
        encoding="utf-8",
    )

    print("\n" + "=" * 65)
    print("SECURITY VALIDATION SUMMARY")
    print("=" * 65)

    print(f"Total checks: {len(results)}")
    print(f"Passed: {passed_count}")
    print(f"Failed: {len(results) - passed_count}")
    print(f"Evidence: {output.relative_to(ROOT)}")
    print(f"Overall: {evidence['result']}")

    if not overall:
        raise SystemExit(1)


if __name__ == "__main__":
    main()