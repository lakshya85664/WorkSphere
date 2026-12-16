
from fastapi import APIRouter

from app.schemas.analytics import (
    AnalyticsRequest,
    ProjectAnalytics,
)
from app.services.analytics_service import (
    calculate_project_analytics,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.post(
    "/project",
    response_model=ProjectAnalytics,
)
def project_analytics(request: AnalyticsRequest):
    return calculate_project_analytics(request)
