import json
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[2]

FILES = [
    "infrastructure/production/docker-compose.yml",
    "infrastructure/monitoring/prometheus/prometheus.yml",
    "infrastructure/monitoring/prometheus/alerts.yml",
    "infrastructure/monitoring/grafana/provisioning/datasources/datasource.yml",
    "infrastructure/monitoring/grafana/provisioning/dashboards/dashboards.yml",
    "infrastructure/monitoring/grafana/dashboards/worksphere-overview.json",
]


def validate_file(relative_path):
    path = ROOT / relative_path

    if not path.is_file():
        raise FileNotFoundError(relative_path)

    content = path.read_text(encoding="utf-8")

    if path.suffix == ".json":
        data = json.loads(content)
    else:
        data = yaml.safe_load(content)

    if not isinstance(data, dict):
        raise ValueError("Expected a configuration object")

    print(f"PASS: {relative_path}")

    return data


def main():
    print("=" * 65)
    print("WorkSphere Production Configuration Validation")
    print("=" * 65)

    passed = 0
    failed = 0
    configurations = {}

    for relative_path in FILES:
        try:
            configurations[relative_path] = validate_file(
                relative_path
            )

            passed += 1

        except Exception as exc:
            print(f"FAIL: {relative_path}")
            print(f"Reason: {exc}")

            failed += 1

    if failed:
        print(f"\nPassed: {passed}")
        print(f"Failed: {failed}")
        raise SystemExit(1)

    compose = configurations[FILES[0]]

    expected_services = {
        "postgres",
        "redis",
        "api",
        "analytics",
        "web",
        "nginx",
        "prometheus",
        "grafana",
    }

    actual_services = set(compose.get("services", {}))

    if actual_services != expected_services:
        raise SystemExit("Unexpected production service inventory")

    for service in ("postgres", "redis"):
        if compose["services"][service].get("ports"):
            raise SystemExit(
                f"Unsafe published port: {service}"
            )

    dashboard = configurations[FILES[-1]]

    panels = dashboard.get("panels", [])

    if len(panels) != 10:
        raise SystemExit("Unexpected dashboard panel count")

    alerts = configurations[FILES[2]]

    alert_count = sum(
        len(group.get("rules", []))
        for group in alerts.get("groups", [])
    )

    print("\nProduction service inventory: PASS")
    print("Database port isolation: PASS")
    print("Dashboard panel inventory: PASS")

    print("\n" + "=" * 65)

    print(f"Configuration files passed: {passed}/{len(FILES)}")
    print(f"Production services: {len(actual_services)}")
    print(f"Grafana panels: {len(panels)}")
    print(f"Prometheus alert rules: {alert_count}")

    print("\nSTATIC CONFIGURATION VALIDATION PASSED")

    print(
        "Runtime validation remains pending "
        "until Docker is available."
    )


if __name__ == "__main__":
    main()