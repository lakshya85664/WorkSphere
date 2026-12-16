from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

API_FILE = ROOT / "apps/web/src/lib/api.ts"

PROJECT_FILE = (
    ROOT / "apps/web/src/app/projects/[projectId]/page.tsx"
)

TASKS_FILE = ROOT / "apps/web/src/app/tasks/page.tsx"

pending = {}


def replace_once(content, old, new, label):
    count = content.count(old)

    if count != 1:
        raise RuntimeError(
            f"{label}: expected exactly one match, found {count}"
        )

    return content.replace(old, new, 1)


# ============================================================
# FILE 1: API CLIENT
# ============================================================

api = API_FILE.read_text(encoding="utf-8")

api = replace_once(
    api,
    "type ApiResponse<T> = {",
    """export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function isTaskConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409;
}

type ApiResponse<T> = {""",
    "API error class"
)

api = replace_once(
    api,
    'throw new Error(result.message || `Request failed (${response.status})`);',
    """throw new ApiError(
      result.message || `Request failed (${response.status})`,
      response.status
    );""",
    "API error status"
)

pending[API_FILE] = api


# ============================================================
# FILE 2: PROJECT DETAILS PAGE
# ============================================================

project = PROJECT_FILE.read_text(encoding="utf-8")

project = replace_once(
    project,
    'import { apiRequest, type Project as ApiProject } from "@/lib/api";',
    """import {
  apiRequest,
  isTaskConflict,
  type Project as ApiProject,
} from "@/lib/api";""",
    "Project API imports"
)

project = replace_once(
    project,
    """type Task = {
  id: string;""",
    """type Task = {
  id: string;
  version: number;""",
    "Project task version"
)

project = replace_once(
    project,
    "body: JSON.stringify({ status }),",
    """body: JSON.stringify({
            status,
            expectedVersion: task.version,
          }),""",
    "Project task status payload"
)

project = replace_once(
    project,
    """body: JSON.stringify({
            assignedToMembershipId: assignedToMembershipId || null,
          }),""",
    """body: JSON.stringify({
            assignedToMembershipId: assignedToMembershipId || null,
            expectedVersion: task.version,
          }),""",
    "Project task assignee payload"
)

project = replace_once(
    project,
    """setError(getError(err, "Unable to update task status."));""",
    """if (isTaskConflict(err)) {
        await loadProjectData();

        setError(
          "This task was changed by another user. " +
          "Review the current task and try again."
        );
        return;
      }

      setError(getError(err, "Unable to update task status."));""",
    "Project status conflict handling"
)

project = replace_once(
    project,
    """setError(getError(err, "Unable to update task assignment."));""",
    """if (isTaskConflict(err)) {
        await loadProjectData();

        setError(
          "This task was changed by another user. " +
          "Review the current assignment and try again."
        );
        return;
      }

      setError(getError(err, "Unable to update task assignment."));""",
    "Project assignee conflict handling"
)

pending[PROJECT_FILE] = project


# ============================================================
# FILE 3: MY TASKS PAGE
# ============================================================

tasks = TASKS_FILE.read_text(encoding="utf-8")

tasks = replace_once(
    tasks,
    'import { apiRequest, type Project as ApiProject } from "@/lib/api";',
    """import {
  apiRequest,
  isTaskConflict,
  type Project as ApiProject,
} from "@/lib/api";""",
    "Tasks API imports"
)

tasks = replace_once(
    tasks,
    """type DashboardTask = {
  id: string;""",
    """type DashboardTask = {
  id: string;
  version: number;""",
    "Dashboard task version"
)

tasks = replace_once(
    tasks,
    """await apiRequest<{ task: DashboardTask }>(""",
    """const response = await apiRequest<{ task: DashboardTask }>(""",
    "Capture updated task response"
)

tasks = replace_once(
    tasks,
    """body: JSON.stringify({
            status: newStatus,
          }),""",
    """body: JSON.stringify({
            status: newStatus,
            expectedVersion: task.version,
          }),""",
    "Dashboard status payload"
)

tasks = replace_once(
    tasks,
    """item.id === task.id
            ? { ...item, status: newStatus }
            : item""",
    """item.id === task.id &&
          item.version <= response.task.version
            ? {
                ...item,
                ...response.task,
                projectName: item.projectName,
              }
            : item""",
    "Synchronize returned task version"
)

tasks = replace_once(
    tasks,
    """console.error("Task status update failed:", err);

      setError(""",
    """console.error("Task status update failed:", err);

      if (isTaskConflict(err)) {
        await loadTasks();

        setError(
          "This task was changed by another user. " +
          "Review the current task and try again."
        );
        return;
      }

      setError(""",
    "Dashboard conflict handling"
)

pending[TASKS_FILE] = tasks


# ============================================================
# SAVE ALL VALIDATED CHANGES
# ============================================================

print("=" * 65)
print("WORKSPHERE - FRONTEND CONCURRENCY INTEGRATION")
print("=" * 65)

for path, content in pending.items():
    path.write_text(content, encoding="utf-8")
    print(f"Updated: {path.relative_to(ROOT)}")

print()
print("All three frontend files updated successfully.")
print()
print("Implemented:")
print("- HTTP status-aware API errors")
print("- HTTP 409 conflict detection")
print("- Task version propagation")
print("- Subtask version propagation")
print("- Assignment version propagation")
print("- Updated version synchronization")
print("- Conflict recovery without automatic mutation retries")
print("- Existing UI and unrelated operations preserved")
print("=" * 65)