
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  RefreshCw,
  Loader2,
  CalendarDays,
  CheckCircle2,
  Circle,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  ListTodo,
  Flag,
  Clock,
  Pencil,
  X,
} from "lucide-react";

import {
  apiRequest,
  isTaskConflict,
  type Project as ApiProject,
} from "@/lib/api";
import { useOrganization } from "@/context/organization-context";
import { useTaskRealtime } from "@/hooks/use-task-realtime";
import ProjectAnalyticsPanel from "@/components/analytics/project-analytics-panel";
import ProjectAssistant from "@/components/assistant/project-assistant";

type Project = ApiProject & {
  _count?: { milestones: number; tasks: number };
};

type Milestone = {
  id: string;
  name: string;
  description?: string | null;
  dueDate?: string | null;
  completedAt?: string | null;
  _count?: { tasks: number };
  tasks?: { id: string; title: string; status: string }[];
};

type TaskStatus =
  | "TODO"
  | "IN_PROGRESS"
  | "IN_REVIEW"
  | "BLOCKED"
  | "DONE";

type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

type Task = {
  id: string;
  version: number;
  projectId: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string | null;
  milestoneId?: string | null;
  parentTaskId?: string | null;
  assignedToMembershipId?: string | null;
  assignedTo?: {
    id?: string;
    user?: { firstName: string; lastName: string };
  } | null;
  _count?: { subtasks: number; comments: number };
  subtasks?: Task[];
};

type TeamMember = {
  id: string;
  role: string;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
};

type Comment = {
  id: string;
  content: string;
  createdAt: string;
  author?: {
    user?: { firstName: string; lastName: string };
  };
};

type Activity = {
  id: string;
  action: string;
  entityType: string;
  description: string;
  createdAt: string;
  actor?: {
    user?: { firstName: string; lastName: string };
  } | null;
};

const statusLabels: Record<TaskStatus, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  BLOCKED: "Blocked",
  DONE: "Done",
};

const priorityClasses: Record<TaskPriority, string> = {
  LOW: "bg-slate-100 text-slate-600",
  MEDIUM: "bg-blue-50 text-blue-700",
  HIGH: "bg-amber-50 text-amber-700",
  URGENT: "bg-red-50 text-red-700",
};

const statusClasses: Record<TaskStatus, string> = {
  TODO: "bg-slate-100 text-slate-600",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  IN_REVIEW: "bg-violet-50 text-violet-700",
  BLOCKED: "bg-red-50 text-red-700",
  DONE: "bg-emerald-50 text-emerald-700",
};

function formatDate(value?: string | null) {
  if (!value) return "Not set";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function dateToInput(value?: string | null) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

function dateToApi(value: string) {
  return value ? new Date(`${value}T00:00:00.000Z`).toISOString() : null;
}

function getError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function ProjectDetailsPage() {
  const params = useParams<{ projectId: string }>();
  const router = useRouter();
  const projectId = params.projectId;

  const {
    selectedOrganization,
    loading: organizationLoading,
  } = useOrganization();

  const organizationId = selectedOrganization?.id;

  const [project, setProject] = useState<Project | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [milestoneName, setMilestoneName] = useState("");
  const [milestoneDescription, setMilestoneDescription] = useState("");
  const [milestoneDueDate, setMilestoneDueDate] = useState("");
  const [milestoneSubmitting, setMilestoneSubmitting] = useState(false);

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("MEDIUM");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskMilestoneId, setTaskMilestoneId] = useState("");
  const [taskAssigneeId, setTaskAssigneeId] = useState("");
  const [taskSubmitting, setTaskSubmitting] = useState(false);

  const [subtaskParentId, setSubtaskParentId] = useState<string | null>(null);
  const [subtaskTitle, setSubtaskTitle] = useState("");

  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [commentLoading, setCommentLoading] = useState<string | null>(null);

  const [editingMilestone, setEditingMilestone] =
    useState<Milestone | null>(null);

  // ==========================================
  // LOAD PROJECT DATA
  // ==========================================

  const loadProjectData = useCallback(async () => {
    if (!organizationId || !projectId) return;

    setLoading(true);
    setError("");

    try {
      const [
        projectResult,
        milestoneResult,
        taskResult,
        activityResult,
        memberResult,
      ] = await Promise.all([
        apiRequest<{ project: Project }>(
          `/organizations/${organizationId}/projects/${projectId}`
        ),
        apiRequest<{ milestones: Milestone[] }>(
          `/organizations/${organizationId}/projects/${projectId}/milestones`
        ),
        apiRequest<{ tasks: Task[] }>(
          `/organizations/${organizationId}/projects/${projectId}/tasks`
        ),
        apiRequest<{ activities: Activity[] }>(
          `/organizations/${organizationId}/activity?projectId=${projectId}&limit=20`
        ),
        apiRequest<{ members: TeamMember[] }>(
          `/organizations/${organizationId}/members`
        ),
      ]);

      setProject(projectResult.project);
      setMilestones(milestoneResult.milestones ?? []);
      setTasks(taskResult.tasks ?? []);
      setActivities(activityResult.activities ?? []);
      setTeamMembers(memberResult.members ?? []);
    } catch (err) {
      setError(getError(err, "Unable to load project details."));
    } finally {
      setLoading(false);
    }
  }, [organizationId, projectId]);

  useEffect(() => {
    if (!organizationLoading && organizationId) {
      void loadProjectData();
    }
  }, [organizationLoading, organizationId, loadProjectData]);

  // ==========================================
  // REAL-TIME TASK UPDATES
  // ==========================================

  useTaskRealtime({
    onTaskEvent: (event) => {
      if (event.taskId) {
        void loadProjectData();
      }
    },
  });

  // ==========================================
  // MILESTONES
  // ==========================================

  async function createMilestone(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!organizationId || !milestoneName.trim()) return;

    setMilestoneSubmitting(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${projectId}/milestones`,
        {
          method: "POST",
          body: JSON.stringify({
            name: milestoneName.trim(),
            description: milestoneDescription.trim(),
            dueDate: dateToApi(milestoneDueDate),
          }),
        }
      );

      setMilestoneName("");
      setMilestoneDescription("");
      setMilestoneDueDate("");
      setSuccess("Milestone created successfully.");
      await loadProjectData();
    } catch (err) {
      setError(getError(err, "Unable to create milestone."));
    } finally {
      setMilestoneSubmitting(false);
    }
  }

  async function updateMilestone(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!organizationId || !editingMilestone) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${projectId}/milestones/${editingMilestone.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: editingMilestone.name,
            description: editingMilestone.description ?? "",
            dueDate: dateToApi(editingMilestone.dueDate ?? ""),
          }),
        }
      );

      setEditingMilestone(null);
      setSuccess("Milestone updated successfully.");
      await loadProjectData();
    } catch (err) {
      setError(getError(err, "Unable to update milestone."));
    }
  }

  async function completeMilestone(milestoneId: string) {
    if (!organizationId) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${projectId}/milestones/${milestoneId}/complete`,
        { method: "PATCH" }
      );

      setSuccess("Milestone completed.");
      await loadProjectData();
    } catch (err) {
      setError(getError(err, "Unable to complete milestone."));
    }
  }

  // ==========================================
  // TASKS
  // ==========================================

  async function createTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!organizationId || !taskTitle.trim()) return;

    setTaskSubmitting(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${projectId}/tasks`,
        {
          method: "POST",
          body: JSON.stringify({
            title: taskTitle.trim(),
            description: taskDescription.trim(),
            priority: taskPriority,
            status: "TODO",
            dueDate: dateToApi(taskDueDate),
            milestoneId: taskMilestoneId || null,
            assignedToMembershipId: taskAssigneeId || null,
          }),
        }
      );

      setTaskTitle("");
      setTaskDescription("");
      setTaskPriority("MEDIUM");
      setTaskDueDate("");
      setTaskMilestoneId("");
      setTaskAssigneeId("");

      setSuccess("Task created successfully.");
      await loadProjectData();
    } catch (err) {
      setError(getError(err, "Unable to create task."));
    } finally {
      setTaskSubmitting(false);
    }
  }

  async function updateTaskStatus(task: Task, status: TaskStatus) {
    if (!organizationId) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${projectId}/tasks/${task.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            expectedVersion: task.version,
          }),
        }
      );

      setSuccess("Task status updated.");
      await loadProjectData();
    } catch (err) {
      if (isTaskConflict(err)) {
        await loadProjectData();

        setError(
          "This task was changed by another user. " +
          "Review the current task and try again."
        );
        return;
      }

      setError(getError(err, "Unable to update task status."));
    }
  }

  async function updateTaskAssignee(
    task: Task,
    assignedToMembershipId: string
  ) {
    if (!organizationId) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${projectId}/tasks/${task.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            assignedToMembershipId: assignedToMembershipId || null,
            expectedVersion: task.version,
          }),
        }
      );

      setSuccess("Task assignment updated.");
      await loadProjectData();
    } catch (err) {
      if (isTaskConflict(err)) {
        await loadProjectData();

        setError(
          "This task was changed by another user. " +
          "Review the current assignment and try again."
        );
        return;
      }

      setError(getError(err, "Unable to update task assignment."));
    }
  }

  // ==========================================
  // SUBTASKS
  // ==========================================

  async function createSubtask(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!organizationId || !subtaskParentId || !subtaskTitle.trim()) return;

    setError("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${projectId}/tasks`,
        {
          method: "POST",
          body: JSON.stringify({
            title: subtaskTitle.trim(),
            parentTaskId: subtaskParentId,
            status: "TODO",
            priority: "MEDIUM",
          }),
        }
      );

      setSubtaskTitle("");
      setSubtaskParentId(null);
      setSuccess("Subtask created successfully.");
      await loadProjectData();
    } catch (err) {
      setError(getError(err, "Unable to create subtask."));
    }
  }

  // ==========================================
  // COMMENTS
  // ==========================================

  async function loadComments(taskId: string) {
    if (!organizationId) return;

    setCommentLoading(taskId);

    try {
      const result = await apiRequest<{ comments: Comment[] }>(
        `/organizations/${organizationId}/projects/${projectId}/tasks/${taskId}/comments`
      );

      setComments((previous) => ({
        ...previous,
        [taskId]: result.comments ?? [],
      }));
    } catch (err) {
      setError(getError(err, "Unable to load comments."));
    } finally {
      setCommentLoading(null);
    }
  }

  async function addComment(
    event: React.FormEvent<HTMLFormElement>,
    taskId: string
  ) {
    event.preventDefault();

    if (!organizationId || !commentText.trim()) return;

    setError("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${projectId}/tasks/${taskId}/comments`,
        {
          method: "POST",
          body: JSON.stringify({ content: commentText.trim() }),
        }
      );

      setCommentText("");
      await loadComments(taskId);
      setSuccess("Comment added successfully.");
      await loadProjectData();
    } catch (err) {
      setError(getError(err, "Unable to add comment."));
    }
  }

  function toggleTask(taskId: string) {
    if (expandedTask === taskId) {
      setExpandedTask(null);
      return;
    }

    setExpandedTask(taskId);
    void loadComments(taskId);
  }

  const rootTasks = tasks.filter((task) => !task.parentTaskId);

  // ==========================================
  // LOADING AND ERROR STATES
  // ==========================================

  if (organizationLoading || loading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto animate-spin text-indigo-600" size={32} />
          <p className="mt-3 text-sm text-slate-500">
            Loading project details...
          </p>
        </div>
      </main>
    );
  }

  if (!selectedOrganization) {
    return (
      <main className="rounded-2xl border bg-white p-10 text-center">
        <h2 className="text-xl font-bold text-slate-900">
          No organization selected
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Select an organization to view this project.
        </p>
      </main>
    );
  }

  if (error && !project) {
    return (
      <main className="rounded-2xl border border-red-200 bg-white p-8">
        <p role="alert" className="text-sm text-red-600">{error}</p>
        <button
          onClick={() => void loadProjectData()}
          className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white"
        >
          Retry
        </button>
      </main>
    );
  }

  if (!project) {
    return (
      <main className="rounded-2xl border bg-white p-10 text-center">
        <h2 className="text-xl font-bold">Project not found</h2>
        <button
          onClick={() => router.push("/projects")}
          className="mt-4 text-sm font-semibold text-indigo-600"
        >
          Back to projects
        </button>
      </main>
    );
  }

  // ==========================================
  // MAIN PAGE
  // ==========================================

  return (
    <main className="min-h-screen space-y-7">
      <section>
        <button
          onClick={() => router.push("/projects")}
          className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft size={17} />
          Back to Projects
        </button>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <p className="text-sm font-medium text-indigo-600">
              {selectedOrganization.name} / Projects / Details
            </p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              {project.name}
            </h1>
            <p className="mt-2 max-w-3xl text-sm text-slate-500">
              {project.description || "No project description provided."}
            </p>
          </div>

          <button
            onClick={() => void loadProjectData()}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          {success}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Milestones", value: milestones.length, icon: Flag },
          { label: "Tasks", value: tasks.length, icon: ListTodo },
          {
            label: "Completed Tasks",
            value: tasks.filter((task) => task.status === "DONE").length,
            icon: CheckCircle2,
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">{item.label}</p>
                <Icon size={20} className="text-indigo-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {item.value}
              </p>
            </div>
          );
        })}
      </section>
            <>
  <ProjectAnalyticsPanel projectId={projectId} />

  {organizationId && (
    <ProjectAssistant
      key={`${organizationId}:${projectId}`}
      organizationId={organizationId}
      projectId={projectId}
    />
  )}
</>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Project information
          </h2>

          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-500">Status</span>
              <span className="rounded-lg bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                {project.status.replaceAll("_", " ")}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-500">Start date</span>
              <span className="text-sm font-semibold text-slate-700">
                {formatDate(project.startDate)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-500">Due date</span>
              <span className="text-sm font-semibold text-slate-700">
                {formatDate(project.dueDate)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-500">Created</span>
              <span className="text-sm font-semibold text-slate-700">
                {formatDate(project.createdAt)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Create milestone
          </h2>

          <form onSubmit={createMilestone} className="mt-4 space-y-3">
            <input
              required
              minLength={2}
              maxLength={150}
              value={milestoneName}
              onChange={(event) => setMilestoneName(event.target.value)}
              placeholder="Milestone name"
              className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-indigo-400"
            />

            <textarea
              maxLength={5000}
              rows={2}
              value={milestoneDescription}
              onChange={(event) => setMilestoneDescription(event.target.value)}
              placeholder="Description (optional)"
              className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-indigo-400"
            />

            <input
              type="date"
              value={milestoneDueDate}
              onChange={(event) => setMilestoneDueDate(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
            />

            <button
              disabled={milestoneSubmitting}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {milestoneSubmitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Plus size={16} />
              )}
              Add milestone
            </button>
          </form>
        </div>
      </section>

      {/* MILESTONES */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Milestones</h2>
            <p className="mt-1 text-sm text-slate-500">
              Track important project checkpoints.
            </p>
          </div>
          <Flag className="text-indigo-600" size={21} />
        </div>

        {milestones.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
            No milestones yet. Create your first milestone above.
          </p>
        ) : (
          <div className="space-y-3">
            {milestones.map((milestone) => (
              <article
                key={milestone.id}
                className="rounded-xl border border-slate-200 p-4"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    {milestone.completedAt ? (
                      <CheckCircle2
                        className="mt-0.5 text-emerald-600"
                        size={20}
                      />
                    ) : (
                      <Circle className="mt-0.5 text-slate-400" size={20} />
                    )}

                    <div>
                      <h3 className="font-semibold text-slate-800">
                        {milestone.name}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {milestone.description || "No description"}
                      </p>
                      <p className="mt-2 flex items-center gap-1 text-xs text-slate-400">
                        <CalendarDays size={13} />
                        Due: {formatDate(milestone.dueDate)}
                        <span className="ml-2">
                          · {milestone._count?.tasks ?? milestone.tasks?.length ?? 0} tasks
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() =>
                        setEditingMilestone({
                          ...milestone,
                          dueDate: dateToInput(milestone.dueDate),
                        })
                      }
                      className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
                      aria-label={`Edit ${milestone.name}`}
                    >
                      <Pencil size={15} />
                    </button>

                    {!milestone.completedAt && (
                      <button
                        onClick={() => void completeMilestone(milestone.id)}
                        className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        Mark complete
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* CREATE TASK */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Create task</h2>

        <form
          onSubmit={createTask}
          className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2"
        >
          <input
            required
            minLength={2}
            maxLength={200}
            value={taskTitle}
            onChange={(event) => setTaskTitle(event.target.value)}
            placeholder="Task title"
            className="h-11 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-indigo-400"
          />

          <select
            value={taskPriority}
            onChange={(event) =>
              setTaskPriority(event.target.value as TaskPriority)
            }
            className="h-11 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
          >
            <option value="LOW">Low priority</option>
            <option value="MEDIUM">Medium priority</option>
            <option value="HIGH">High priority</option>
            <option value="URGENT">Urgent priority</option>
          </select>

          <textarea
            rows={2}
            value={taskDescription}
            onChange={(event) => setTaskDescription(event.target.value)}
            placeholder="Task description (optional)"
            className="rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-indigo-400"
          />

          <div className="space-y-3">
            <input
              type="date"
              value={taskDueDate}
              onChange={(event) => setTaskDueDate(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
            />

            <select
              value={taskMilestoneId}
              onChange={(event) => setTaskMilestoneId(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
            >
              <option value="">No milestone</option>
              {milestones
                .filter((milestone) => !milestone.completedAt)
                .map((milestone) => (
                  <option key={milestone.id} value={milestone.id}>
                    {milestone.name}
                  </option>
                ))}
            </select>

            <select
              value={taskAssigneeId}
              onChange={(event) => setTaskAssigneeId(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
            >
              <option value="">Unassigned</option>
              {teamMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.user.firstName} {member.user.lastName} ({member.role})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              disabled={taskSubmitting}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {taskSubmitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Plus size={16} />
              )}
              Create task
            </button>
          </div>
        </form>
      </section>

      {/* PROJECT TASKS */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Project tasks</h2>
            <p className="mt-1 text-sm text-slate-500">
              Manage tasks, subtasks, status, and discussions.
            </p>
          </div>
          <ListTodo className="text-indigo-600" size={22} />
        </div>

        {rootTasks.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">
            No tasks in this project yet. Create your first task above.
          </p>
        ) : (
          <div className="space-y-3">
            {rootTasks.map((task) => {
              const childTasks = tasks.filter(
                (child) => child.parentTaskId === task.id
              );

              return (
                <article
                  key={task.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1">
                      <h3
                        className={`font-semibold ${
                          task.status === "DONE"
                            ? "text-slate-400 line-through"
                            : "text-slate-800"
                        }`}
                      >
                        {task.title}
                      </h3>

                      {task.description && (
                        <p className="mt-1 text-sm text-slate-500">
                          {task.description}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-1 text-xs font-semibold ${priorityClasses[task.priority]}`}
                        >
                          {task.priority}
                        </span>

                        <span className="flex items-center gap-1 text-xs text-slate-400">
                          <CalendarDays size={13} />
                          {formatDate(task.dueDate)}
                        </span>

                        <span className="text-xs text-slate-400">
                          {childTasks.length} subtasks
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Assignee for ${task.title}`}
                        value={
                          task.assignedToMembershipId ??
                          task.assignedTo?.id ??
                          ""
                        }
                        onChange={(event) =>
                          void updateTaskAssignee(task, event.target.value)
                        }
                        className="h-9 max-w-52 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {teamMembers.map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.user.firstName} {member.user.lastName}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label={`Status for ${task.title}`}
                        value={task.status}
                        onChange={(event) =>
                          void updateTaskStatus(
                            task,
                            event.target.value as TaskStatus
                          )
                        }
                        className={`h-9 rounded-lg border-0 px-3 text-xs font-semibold ${statusClasses[task.status]}`}
                      >
                        {Object.entries(statusLabels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={() => setSubtaskParentId(task.id)}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        <Plus size={14} className="mr-1 inline" />
                        Subtask
                      </button>

                      <button
                        onClick={() => toggleTask(task.id)}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        <MessageSquare size={14} />
                        Comments
                        {expandedTask === task.id ? (
                          <ChevronUp size={14} />
                        ) : (
                          <ChevronDown size={14} />
                        )}
                      </button>
                    </div>
                  </div>

                  {subtaskParentId === task.id && (
                    <form
                      onSubmit={createSubtask}
                      className="mt-4 flex flex-col gap-2 sm:flex-row"
                    >
                      <input
                        autoFocus
                        required
                        minLength={2}
                        value={subtaskTitle}
                        onChange={(event) =>
                          setSubtaskTitle(event.target.value)
                        }
                        placeholder="Subtask title"
                        className="h-10 flex-1 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
                      />

                      <button className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
                        Add
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSubtaskParentId(null);
                          setSubtaskTitle("");
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      >
                        Cancel
                      </button>
                    </form>
                  )}

                  {childTasks.length > 0 && (
                    <div className="mt-4 space-y-2 border-l-2 border-indigo-100 pl-4">
                      {childTasks.map((child) => (
                        <div
                          key={child.id}
                          className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center"
                        >
                          <div className="flex items-center gap-2 text-sm text-slate-600">
                            <span className="text-slate-300">↳</span>
                            {child.title}
                          </div>

                          <select
                            aria-label={`Status for ${child.title}`}
                            value={child.status}
                            onChange={(event) =>
                              void updateTaskStatus(
                                child,
                                event.target.value as TaskStatus
                              )
                            }
                            className={`h-8 rounded-lg border-0 px-2 text-xs font-semibold ${statusClasses[child.status]}`}
                          >
                            {Object.entries(statusLabels).map(
                              ([value, label]) => (
                                <option key={value} value={value}>
                                  {label}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                  {expandedTask === task.id && (
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <h4 className="mb-3 text-sm font-semibold text-slate-800">
                        Comments
                      </h4>

                      {commentLoading === task.id ? (
                        <Loader2
                          size={18}
                          className="animate-spin text-indigo-600"
                        />
                      ) : (
                        <div className="space-y-3">
                          {(comments[task.id] ?? []).length === 0 ? (
                            <p className="text-sm text-slate-400">
                              No comments yet.
                            </p>
                          ) : (
                            comments[task.id].map((comment) => (
                              <div
                                key={comment.id}
                                className="rounded-lg bg-slate-50 p-3"
                              >
                                <p className="text-sm text-slate-700">
                                  {comment.content}
                                </p>
                                <p className="mt-2 text-xs text-slate-400">
                                  {comment.author?.user
                                    ? `${comment.author.user.firstName} ${comment.author.user.lastName}`
                                    : "Workspace member"}
                                  {" · "}
                                  {formatDate(comment.createdAt)}
                                </p>
                              </div>
                            ))
                          )}
                        </div>
                      )}

                      <form
                        onSubmit={(event) => void addComment(event, task.id)}
                        className="mt-4 flex flex-col gap-2 sm:flex-row"
                      >
                        <input
                          value={commentText}
                          onChange={(event) =>
                            setCommentText(event.target.value)
                          }
                          required
                          maxLength={10000}
                          placeholder="Write a comment..."
                          className="h-10 flex-1 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
                        />

                        <button className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
                          Add comment
                        </button>
                      </form>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* PROJECT ACTIVITY */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Project activity
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Recent changes and updates in this project.
            </p>
          </div>
          <Clock className="text-indigo-600" size={21} />
        </div>

        {activities.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
            No activity recorded yet.
          </p>
        ) : (
          <div className="space-y-4">
            {activities.map((activity) => (
              <div key={activity.id} className="flex gap-3">
                <div className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-500" />
                <div className="min-w-0">
                  <p className="text-sm text-slate-700">
                    {activity.description}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {activity.actor?.user
                      ? `${activity.actor.user.firstName} ${activity.actor.user.lastName}`
                      : "Workspace activity"}
                    {" · "}
                    {formatDate(activity.createdAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* EDIT MILESTONE MODAL */}

      {editingMilestone && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-milestone-title"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="edit-milestone-title"
                className="text-xl font-bold text-slate-900"
              >
                Edit milestone
              </h2>

              <button
                onClick={() => setEditingMilestone(null)}
                aria-label="Close dialog"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={updateMilestone} className="mt-5 space-y-4">
              <input
                required
                minLength={2}
                maxLength={150}
                value={editingMilestone.name}
                onChange={(event) =>
                  setEditingMilestone({
                    ...editingMilestone,
                    name: event.target.value,
                  })
                }
                className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm"
              />

              <textarea
                maxLength={5000}
                rows={3}
                value={editingMilestone.description ?? ""}
                onChange={(event) =>
                  setEditingMilestone({
                    ...editingMilestone,
                    description: event.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                placeholder="Description"
              />

              <input
                type="date"
                value={editingMilestone.dueDate ?? ""}
                onChange={(event) =>
                  setEditingMilestone({
                    ...editingMilestone,
                    dueDate: event.target.value,
                  })
                }
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingMilestone(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
                >
                  Cancel
                </button>

                <button className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white">
                  Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
