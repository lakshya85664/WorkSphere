
import httpx

from app.core.config import settings


class WorkSphereAPIError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


async def fetch_project_tasks(
    organization_id: str,
    project_id: str,
    access_token: str,
) -> list[dict]:

    url = (
        f"{settings.worksphere_api_url}/organizations/"
        f"{organization_id}/projects/{project_id}/tasks"
    )

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/json",
    }

    try:
        async with httpx.AsyncClient(
            timeout=settings.request_timeout
        ) as client:

            response = await client.get(
                url,
                headers=headers,
            )

        if response.status_code != 200:
            raise WorkSphereAPIError(
                "Unable to retrieve project tasks.",
                response.status_code,
            )

        result = response.json()

        if not result.get("success"):
            raise WorkSphereAPIError(
                "WorkSphere API returned an unsuccessful response."
            )

        return result.get("data", {}).get("tasks", [])

    except httpx.TimeoutException:
        raise WorkSphereAPIError(
            "WorkSphere API request timed out.",
            504,
        )

    except httpx.RequestError:
        raise WorkSphereAPIError(
            "Unable to connect to WorkSphere API.",
            502,
        )
