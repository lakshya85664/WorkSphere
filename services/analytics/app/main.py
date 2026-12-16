
from fastapi import FastAPI

from app.core.config import settings
from app.api.analytics import router as analytics_router
from app.api.project_analytics import router as project_analytics_router
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Analytics and reporting service for WorkSphere."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(
    project_analytics_router,
    prefix=settings.api_prefix
)

app.include_router(
    analytics_router,
    prefix=settings.api_prefix
)


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "success": True,
        "service": settings.app_name,
        "status": "healthy"
    }


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to WorkSphere Analytics Service",
        "docs": "/docs"
    }
