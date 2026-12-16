
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_project_analytics():
    payload = {
        "tasks": [
            {
                "id": "T1",
                "title": "Authentication",
                "status": "DONE",
                "priority": "HIGH",
                "assigned_to": "member-1",
                "project_id": "P1",
                "due_date": "2026-12-10"
            },
            {
                "id": "T2",
                "title": "Dashboard",
                "status": "IN_PROGRESS",
                "priority": "URGENT",
                "assigned_to": "member-2",
                "project_id": "P1",
                "due_date": "2026-12-30"
            },
            {
                "id": "T3",
                "title": "Documentation",
                "status": "TODO",
                "priority": "MEDIUM",
                "assigned_to": "member-1",
                "project_id": "P1",
                "due_date": "2026-12-12"
            }
        ]
    }

    response = client.post(
        "/api/v1/analytics/project",
        json=payload
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total_tasks"] == 3
    assert data["completed_tasks"] == 1
    assert data["completion_percentage"] == 33.33
    assert data["overdue_tasks"] == 1
    assert data["active_assignees"] == 2


def test_empty_project_analytics():
    response = client.post(
        "/api/v1/analytics/project",
        json={"tasks": []}
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total_tasks"] == 0
    assert data["completion_percentage"] == 0
    assert data["overdue_tasks"] == 0
    assert data["active_assignees"] == 0


def test_invalid_task_status():
    response = client.post(
        "/api/v1/analytics/project",
        json={
            "tasks": [
                {
                    "id": "T1",
                    "title": "Invalid task",
                    "status": "INVALID",
                    "priority": "HIGH",
                    "assigned_to": None,
                    "project_id": "P1",
                    "due_date": None
                }
            ]
        }
    )

    assert response.status_code == 422
