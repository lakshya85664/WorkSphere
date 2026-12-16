
from pydantic import BaseModel, Field
from typing import Literal

class TaskRecord(BaseModel):
    id: str
    title: str
    status: Literal["TODO", "IN_PROGRESS", "IN_REVIEW", "BLOCKED", "DONE"]
    priority: Literal["LOW", "MEDIUM", "HIGH", "URGENT"]
    assigned_to: str | None = None
    project_id: str
    due_date: str | None = None


class TaskStatusSummary(BaseModel):
    todo: int
    in_progress: int
    in_review: int
    blocked: int
    done: int


class AnalyticsRequest(BaseModel):
    tasks: list[TaskRecord] = Field(default_factory=list)



class PrioritySummary(BaseModel):
    low: int
    medium: int
    high: int
    urgent: int


class ProjectAnalytics(BaseModel):
    total_tasks: int
    completed_tasks: int
    completion_percentage: float
    status_breakdown: TaskStatusSummary
    priority_breakdown: PrioritySummary
    overdue_tasks: int
    active_assignees: int
