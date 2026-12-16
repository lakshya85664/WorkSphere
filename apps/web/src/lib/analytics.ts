
const ANALYTICS_URL =
  process.env.NEXT_PUBLIC_ANALYTICS_URL ||
  "http://localhost:8000/api/v1";

export interface ProjectAnalytics {
  total_tasks: number;
  completed_tasks: number;
  completion_percentage: number;
  status_breakdown: {
    todo: number;
    in_progress: number;
    in_review: number;
    done: number;
  };
  priority_breakdown: {
    low: number;
    medium: number;
    high: number;
    urgent: number;
  };
  overdue_tasks: number;
  active_assignees: number;
}

export async function fetchProjectAnalytics(
  organizationId: string,
  projectId: string,
  accessToken: string
): Promise<ProjectAnalytics> {
  const response = await fetch(
    `${ANALYTICS_URL}/analytics/organizations/${organizationId}/projects/${projectId}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    }
  );

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.detail || "Unable to load project analytics."
    );
  }

  return result;
}
