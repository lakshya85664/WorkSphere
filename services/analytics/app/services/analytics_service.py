
from datetime import date

from app.schemas.analytics import (
    AnalyticsRequest,
    ProjectAnalytics,
    TaskStatusSummary,
    PrioritySummary,
)


def calculate_project_analytics(
    request: AnalyticsRequest,
) -> ProjectAnalytics:
    tasks = request.tasks

    total = len(tasks)
    completed = sum(task.status == "DONE" for task in tasks)

    percentage = round(
        (completed / total) * 100, 2
    ) if total else 0.0

    status = TaskStatusSummary(
        todo=sum(t.status == "TODO" for t in tasks),
        in_progress=sum(
            t.status == "IN_PROGRESS" for t in tasks
        ),
        in_review=sum(
            t.status == "IN_REVIEW" for t in tasks
        ),
        blocked=sum(t.status == "BLOCKED" for t in tasks),
        done=completed,
    )

    priority = PrioritySummary(
        low=sum(t.priority == "LOW" for t in tasks),
        medium=sum(t.priority == "MEDIUM" for t in tasks),
        high=sum(t.priority == "HIGH" for t in tasks),
        urgent=sum(t.priority == "URGENT" for t in tasks),
    )

    overdue = sum(
        task.due_date is not None
        and task.due_date < date.today().isoformat()
        and task.status != "DONE"
        for task in tasks
    )

    assignees = {
        task.assigned_to
        for task in tasks
        if task.assigned_to
    }

    return ProjectAnalytics(
        total_tasks=total,
        completed_tasks=completed,
        completion_percentage=percentage,
        status_breakdown=status,
        priority_breakdown=priority,
        overdue_tasks=overdue,
        active_assignees=len(assignees),
    )
