
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  ListTodo,
  Clock3,
  CheckCircle2,
  AlertTriangle,
  CalendarDays,
  UserRound,
  Filter,
} from "lucide-react";

import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import AuthGuard from "@/components/auth-guard";
import OrganizationSwitcher from "@/components/organization-switcher";
import { useOrganization } from "@/context/organization-context";
import {
  apiRequest,
  isTaskConflict,
  type Project as ApiProject,
} from "@/lib/api";
import { useTaskRealtime } from "@/hooks/use-task-realtime";

// ==========================================
// TYPES
// ==========================================

type TaskStatus =
  | "TODO"
  | "IN_PROGRESS"
  | "IN_REVIEW"
  | "BLOCKED"
  | "DONE";

type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

type DashboardTask = {
  id: string;
  version: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  createdAt: string;
  projectId: string;
  milestone?: {
    id: string;
    name: string;
    dueDate: string | null;
  } | null;
  assignedTo?: {
    id: string;
    role: string;
    user: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
    };
  } | null;
  createdBy?: {
    id: string;
    user: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
    };
  } | null;
  _count?: {
    subtasks: number;
    comments: number;
  };
};

type TaskWithProject = DashboardTask & {
  projectName: string;
};

type Project = ApiProject;

// ==========================================
// CONSTANTS
// ==========================================

const statusOptions: { value: string; label: string }[] = [
  { value: "ALL", label: "All statuses" },
  { value: "TODO", label: "To Do" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "IN_REVIEW", label: "In Review" },
  { value: "BLOCKED", label: "Blocked" },
  { value: "DONE", label: "Done" },
];

const priorityOptions: { value: string; label: string }[] = [
  { value: "ALL", label: "All priorities" },
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HIGH", label: "High" },
  { value: "URGENT", label: "Urgent" },
];

const statusClasses: Record<TaskStatus, string> = {
  TODO: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-blue-100 text-blue-700",
  IN_REVIEW: "bg-violet-100 text-violet-700",
  BLOCKED: "bg-red-100 text-red-700",
  DONE: "bg-emerald-100 text-emerald-700",
};

const priorityClasses: Record<TaskPriority, string> = {
  LOW: "bg-slate-100 text-slate-600",
  MEDIUM: "bg-blue-100 text-blue-700",
  HIGH: "bg-orange-100 text-orange-700",
  URGENT: "bg-red-100 text-red-700",
};

// ==========================================
// HELPERS
// ==========================================

function formatDate(value: string | null) {
  if (!value) return "No due date";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function isOverdue(task: DashboardTask) {
  return Boolean(
    task.dueDate &&
      new Date(task.dueDate).getTime() < Date.now() &&
      task.status !== "DONE"
  );
}

// ==========================================
// MY TASKS CONTENT
// ==========================================

function TasksContent() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [tasks, setTasks] = useState<TaskWithProject[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");

  const { selectedOrganization } = useOrganization();
  const organizationId = selectedOrganization?.id;

  // ==========================================
  // LOAD TASKS
  // ==========================================

  const loadTasks = useCallback(async () => {
    if (!organizationId) {
      setTasks([]);
      setLoading(false);
      setError("");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setSuccess("");

      const projectResponse = await apiRequest<{
        projects: Project[];
      }>(`/organizations/${organizationId}/projects`);

      const projects = projectResponse.projects ?? [];

      const taskResponses = await Promise.all(
        projects.map(async (project) => {
          const response = await apiRequest<{
            tasks: DashboardTask[];
          }>(
            `/organizations/${organizationId}/projects/${project.id}/tasks`
          );

          return (response.tasks ?? []).map((task) => ({
            ...task,
            projectName: project.name,
          }));
        })
      );

      const allTasks = taskResponses.flat();

      allTasks.sort((a, b) => {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;

        return (
          new Date(a.dueDate).getTime() -
          new Date(b.dueDate).getTime()
        );
      });

      setTasks(allTasks);
    } catch (err) {
      console.error("Failed to load tasks:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load tasks."
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  // ==========================================
  // REAL-TIME TASK UPDATES
  // ==========================================

  useTaskRealtime({
    onTaskEvent: () => {
      void loadTasks();
    },
  });

  // ==========================================
  // UPDATE TASK STATUS
  // ==========================================

  async function handleStatusChange(
    task: TaskWithProject,
    newStatus: TaskStatus
  ) {
    if (task.status === newStatus || !organizationId) return;

    try {
      setUpdatingTaskId(task.id);
      setError("");
      setSuccess("");

      const response = await apiRequest<{ task: DashboardTask }>(
        `/organizations/${organizationId}/projects/${task.projectId}/tasks/${task.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: newStatus,
            expectedVersion: task.version,
          }),
        }
      );

      setTasks((currentTasks) =>
        currentTasks.map((item) =>
          item.id === task.id &&
          item.version <= response.task.version
            ? {
                ...item,
                ...response.task,
                projectName: item.projectName,
              }
            : item
        )
      );

      setSuccess(`"${task.title}" status updated successfully.`);
    } catch (err) {
      console.error("Task status update failed:", err);

      if (isTaskConflict(err)) {
        await loadTasks();

        setError(
          "This task was changed by another user. " +
          "Review the current task and try again."
        );
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Unable to update task status."
      );
    } finally {
      setUpdatingTaskId(null);
    }
  }

  // ==========================================
  // FILTER TASKS
  // ==========================================

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesSearch =
        task.title.toLowerCase().includes(search.toLowerCase()) ||
        (task.description ?? "")
          .toLowerCase()
          .includes(search.toLowerCase()) ||
        task.projectName.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "ALL" || task.status === statusFilter;

      const matchesPriority =
        priorityFilter === "ALL" ||
        task.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  // ==========================================
  // STATISTICS
  // ==========================================

  const totalTasks = tasks.length;

  const inProgressTasks = tasks.filter(
    (task) => task.status === "IN_PROGRESS"
  ).length;

  const completedTasks = tasks.filter(
    (task) => task.status === "DONE"
  ).length;

  const overdueTasks = tasks.filter(isOverdue).length;

  const stats = [
    {
      label: "Total Tasks",
      value: totalTasks,
      icon: ListTodo,
      color: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "In Progress",
      value: inProgressTasks,
      icon: Clock3,
      color: "bg-blue-50 text-blue-600",
    },
    {
      label: "Completed",
      value: completedTasks,
      icon: CheckCircle2,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Overdue",
      value: overdueTasks,
      icon: AlertTriangle,
      color: "bg-red-50 text-red-600",
    },
  ];

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      <div className="min-h-screen lg:pl-64">
        <Header onMenuClick={() => setMobileOpen(true)} />

        <main className="mx-auto max-w-[1600px] space-y-8 p-4 md:p-8">

          {/* HEADER */}

          <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-indigo-600">
                Workspace Management
              </p>

              <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
                My Tasks
              </h1>

              <p className="mt-2 text-sm text-slate-500">
                Manage tasks, track progress, and stay on top of deadlines.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadTasks()}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={loading ? "animate-spin" : ""}
              />
              Refresh Tasks
            </button>
          </section>

          {/* ORGANIZATION */}

          <OrganizationSwitcher />

          {/* MESSAGES */}

          {error && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <span>{error}</span>
              <button
                onClick={() => void loadTasks()}
                className="shrink-0 font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
              {success}
            </div>
          )}

          {/* STATISTICS */}

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-500">
                      {stat.label}
                    </p>

                    <div className={`rounded-xl p-3 ${stat.color}`}>
                      <Icon size={21} />
                    </div>
                  </div>

                  <p className="mt-3 text-3xl font-bold text-slate-900">
                    {loading ? "—" : stat.value}
                  </p>
                </div>
              );
            })}
          </section>

          {/* FILTERS */}

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_220px_220px]">
              <div className="relative">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search tasks, descriptions or projects..."
                  className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="relative">
                <Filter
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-3 text-sm outline-none focus:border-indigo-400"
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={priorityFilter}
                onChange={(event) => setPriorityFilter(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-400"
              >
                {priorityOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* TASK LIST */}

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-2 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  All Tasks
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {loading
                    ? "Loading tasks..."
                    : `Showing ${filteredTasks.length} of ${totalTasks} tasks`}
                </p>
              </div>
            </div>

            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Loading your tasks...
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="p-12 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <ListTodo size={27} />
                </div>

                <h3 className="mt-4 font-semibold text-slate-900">
                  No tasks found
                </h3>

                <p className="mt-2 text-sm text-slate-500">
                  {tasks.length === 0
                    ? "There are no tasks in the active projects of this organization."
                    : "Try changing your search or filters."}
                </p>

                {(search ||
                  statusFilter !== "ALL" ||
                  priorityFilter !== "ALL") && (
                  <button
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("ALL");
                      setPriorityFilter("ALL");
                    }}
                    className="mt-4 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <th className="px-5 py-4">Task</th>
                      <th className="px-5 py-4">Project</th>
                      <th className="px-5 py-4">Assignee</th>
                      <th className="px-5 py-4">Priority</th>
                      <th className="px-5 py-4">Due Date</th>
                      <th className="px-5 py-4">Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredTasks.map((task) => {
                      const assignee = task.assignedTo?.user;

                      return (
                        <tr
                          key={task.id}
                          className="border-b border-slate-50 transition hover:bg-slate-50/70 last:border-0"
                        >
                          <td className="px-5 py-4">
                            <p className="max-w-[240px] truncate text-sm font-semibold text-slate-900">
                              {task.title}
                            </p>

                            {task.description && (
                              <p className="mt-1 max-w-[240px] truncate text-xs text-slate-500">
                                {task.description}
                              </p>
                            )}

                            <div className="mt-2 flex gap-3 text-xs text-slate-400">
                              <span>
                                {task._count?.subtasks ?? 0} subtasks
                              </span>
                              <span>
                                {task._count?.comments ?? 0} comments
                              </span>
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <span className="text-sm text-slate-700">
                              {task.projectName}
                            </span>

                            {task.milestone && (
                              <p className="mt-1 text-xs text-slate-400">
                                {task.milestone.name}
                              </p>
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex items-center gap-2">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                                <UserRound size={15} />
                              </div>

                              <span className="text-sm text-slate-700">
                                {assignee
                                  ? `${assignee.firstName} ${assignee.lastName}`
                                  : "Unassigned"}
                              </span>
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${priorityClasses[task.priority]}`}
                            >
                              {task.priority}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            <div
                              className={`flex items-center gap-2 text-xs ${
                                isOverdue(task)
                                  ? "font-semibold text-red-600"
                                  : "text-slate-500"
                              }`}
                            >
                              <CalendarDays size={14} />
                              {formatDate(task.dueDate)}
                            </div>

                            {isOverdue(task) && (
                              <p className="mt-1 text-xs text-red-500">
                                Overdue
                              </p>
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <select
                              value={task.status}
                              disabled={updatingTaskId === task.id}
                              onChange={(event) =>
                                void handleStatusChange(
                                  task,
                                  event.target.value as TaskStatus
                                )
                              }
                              aria-label={`Change status for ${task.title}`}
                              className={`max-w-[150px] rounded-lg border-0 px-2.5 py-2 text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-200 disabled:opacity-50 ${statusClasses[task.status]}`}
                            >
                              {statusOptions
                                .filter((option) => option.value !== "ALL")
                                .map((option) => (
                                  <option
                                    key={option.value}
                                    value={option.value}
                                  >
                                    {option.label}
                                  </option>
                                ))}
                            </select>

                            {updatingTaskId === task.id && (
                              <p className="mt-1 text-xs text-slate-400">
                                Updating...
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* FOOTER */}

          <p className="text-center text-xs text-slate-400">
            Tasks are loaded from the active projects in your selected organization.
          </p>
        </main>
      </div>
    </div>
  );
}

// ==========================================
// PAGE EXPORT
// ==========================================

export default function TasksPage() {
  return (
    <AuthGuard>
      <TasksContent />
    </AuthGuard>
  );
}
