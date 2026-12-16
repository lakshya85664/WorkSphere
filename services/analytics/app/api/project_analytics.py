
from fastapi import APIRouter, Header, HTTPException

from app.schemas.analytics import (
    AnalyticsRequest,
    ProjectAnalytics,
    TaskRecord,
)
from app.services.analytics_service import (
    calculate_project_analytics,
)
from app.services.worksphere_client import (
    fetch_project_tasks,
    WorkSphereAPIError,
)

router = APIRouter(
    prefix="/analytics",
    tags=["Project Analytics"],
)


@router.get(
    "/organizations/{organization_id}/projects/{project_id}",
    response_model=ProjectAnalytics,
)
async def get_live_project_analytics(
    organization_id: str,
    project_id: str,
    authorization: str | None = Header(default=None),
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Authentication required.",
        )

    access_token = authorization.removeprefix("Bearer ").strip()

    if not access_token:
        raise HTTPException(
            status_code=401,
            detail="Invalid authentication token.",
        )

    try:
        raw_tasks = await fetch_project_tasks(
            organization_id,
            project_id,
            access_token,
        )

        records = []

        def add_task(task: dict):
            records.append(
                TaskRecord(
                    id=task["id"],
                    title=task["title"],
                    status=task["status"],
                    priority=task["priority"],
                    assigned_to=task.get("assignedToMembershipId"),
                    project_id=task["projectId"],
                    due_date=(
                        task["dueDate"][:10]
                        if task.get("dueDate")
                        else None
                    ),
                )
            )

            for subtask in task.get("subtasks", []):
                add_task(subtask)

        for task in raw_tasks:
            add_task(task)

        return calculate_project_analytics(
            AnalyticsRequest(tasks=records)
        )

    except WorkSphereAPIError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.message,
        ) from error
