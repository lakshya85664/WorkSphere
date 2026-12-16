import json
import getpass
import threading

from pathlib import Path
from datetime import datetime, timezone
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError


API_URL = "http://localhost:4000/api/v1"

TASK_ID = "cmxq10n4h0005lf37pldgkgro"
TASK_TITLE = "Assessment 15 - Concurrency Test"

ROOT = Path(__file__).resolve().parent.parent

EVIDENCE_DIR = ROOT / "docs/incidents/evidence"
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)


def request(method, path, payload=None, token=None):
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    if token:
        headers["Authorization"] = f"Bearer {token}"

    body = (
        json.dumps(payload).encode("utf-8")
        if payload is not None
        else None
    )

    req = Request(
        API_URL + path,
        data=body,
        headers=headers,
        method=method,
    )

    try:
        with urlopen(req, timeout=30) as response:
            return response.status, json.loads(response.read())

    except HTTPError as error:
        raw = error.read().decode("utf-8")

        try:
            result = json.loads(raw)
        except json.JSONDecodeError:
            result = {"message": raw}

        return error.code, result


def get_data(path, token):
    status, response = request("GET", path, token=token)

    if status != 200:
        raise RuntimeError(
            f"GET failed: HTTP {status}: {response}"
        )

    return response["data"]


def main():
    print("=" * 65)
    print("WORKSPHERE - REAL TASK CONCURRENCY TEST")
    print("=" * 65)

    email = input("WorkSphere login email: ").strip()
    password = getpass.getpass("WorkSphere password: ")

    status, login = request(
        "POST",
        "/auth/login",
        {
            "email": email,
            "password": password,
        },
    )

    if status != 200:
        raise RuntimeError(
            f"Login failed: HTTP {status}"
        )

    token = login["data"]["accessToken"]

    print("\nAuthentication successful.")

    # Locate the dedicated test task.

    organizations = get_data(
        "/organizations", token
    )["organizations"]

    task_path = None

    for organization in organizations:
        org_id = organization["id"]

        projects = get_data(
            f"/organizations/{org_id}/projects",
            token,
        )["projects"]

        for project in projects:
            base = (
                f"/organizations/{org_id}"
                f"/projects/{project['id']}/tasks"
            )

            tasks = get_data(base, token)["tasks"]

            for task in tasks:
                if task["id"] == TASK_ID:
                    task_path = f"{base}/{TASK_ID}"
                    break

            if task_path:
                break

        if task_path:
            break

    if not task_path:
        raise RuntimeError("Dedicated test task not found.")

    before = get_data(task_path, token)["task"]

    if before["title"] != TASK_TITLE:
        raise RuntimeError(
            "Safety check failed: unexpected task title."
        )

    version = before["version"]

    print(f"\nTask: {before['title']}")
    print(f"Initial status: {before['status']}")
    print(f"Initial version: {version}")

    barrier = threading.Barrier(2)

    def update(label, new_status):
        payload = {
            "status": new_status,
            "expectedVersion": version,
        }

        barrier.wait(timeout=10)

        code, response = request(
            "PATCH",
            task_path,
            payload,
            token,
        )

        returned_task = (
            response.get("data") or {}
        ).get("task") or {}

        return {
            "request": label,
            "requested_status": new_status,
            "expected_version": version,
            "http_status": code,
            "message": response.get("message"),
            "returned_version": returned_task.get("version"),
        }

    print("\nSending simultaneous PATCH requests...")

    with ThreadPoolExecutor(max_workers=2) as executor:
        future_a = executor.submit(
            update, "A", "IN_PROGRESS"
        )

        future_b = executor.submit(
            update, "B", "DONE"
        )

        results = [
            future_a.result(),
            future_b.result(),
        ]

    for result in results:
        print(json.dumps(result, indent=2))

    after = get_data(task_path, token)["task"]

    codes = sorted(
        result["http_status"] for result in results
    )

    winner = next(
        (
            result for result in results
            if result["http_status"] == 200
        ),
        None,
    )

    checks = {
        "exactly_one_success_and_one_conflict":
            codes == [200, 409],

        "version_incremented_exactly_once":
            after["version"] == version + 1,

        "winning_status_persisted":
            winner is not None
            and after["status"] == winner["requested_status"],

        "winning_response_version_correct":
            winner is not None
            and winner["returned_version"] == version + 1,
    }

    passed = all(checks.values())

    evidence = {
        "assessment": 15,
        "test": "Concurrent task updates",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "task_id": TASK_ID,
        "before": {
            "status": before["status"],
            "version": version,
        },
        "requests": results,
        "after": {
            "status": after["status"],
            "version": after["version"],
        },
        "checks": checks,
        "result": "PASS" if passed else "FAIL",
    }

    output = EVIDENCE_DIR / "task_concurrency_test.json"

    output.write_text(
        json.dumps(evidence, indent=2),
        encoding="utf-8",
    )

    print("\n" + "=" * 65)
    print("VALIDATION RESULTS")
    print("=" * 65)

    for name, result in checks.items():
        print(f"{'PASS' if result else 'FAIL'}: {name}")

    print(f"\nFinal status: {after['status']}")
    print(f"Final version: {after['version']}")
    print(f"Evidence: {output.relative_to(ROOT)}")
    print(f"Overall result: {evidence['result']}")

    if not passed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()