
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FolderKanban,
  ListTodo,
  LogOut,
  RefreshCw,
} from "lucide-react";

import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import AuthGuard from "@/components/auth-guard";
import OrganizationSwitcher from "@/components/organization-switcher";
import { useAuth } from "@/context/auth-context";
import { useOrganization } from "@/context/organization-context";
import { apiRequest, type Project as ApiProject } from "@/lib/api";

// ==========================================
// TYPES
// ==========================================

type DashboardTask = {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  assignedTo?: {
    user?: {
      firstName: string;
      lastName: string;
    };
  } | null;
};

type DashboardProject = ApiProject & {
  _count?: {
    milestones: number;
    tasks: number;
  };
};

type DashboardActivity = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  createdAt: string;
  actor: {
    id: string;
    role: string;
    user: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
    };
  } | null;
};

// ==========================================
// HELPERS
// ==========================================

const statusLabels: Record<string, string> = {
  PLANNING: "Planning",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  TODO: "To Do",
  IN_REVIEW: "In Review",
  DONE: "Done",
  BLOCKED: "Blocked",
};

function formatDate(value: string | null) {
  if (!value) return "No due date";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

// ==========================================
// DASHBOARD
// ==========================================

function DashboardContent() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [projects, setProjects] = useState<DashboardProject[]>([]);
  const [tasks, setTasks] = useState<DashboardTask[]>([]);
  const [activities, setActivities] = useState<DashboardActivity[]>([]);

  const { user, logout } = useAuth();
  const { selectedOrganization } = useOrganization();

  const organizationId = selectedOrganization?.id;

  // ==========================================
  // LOAD DASHBOARD DATA
  // ==========================================

  const loadDashboard = useCallback(async () => {
    if (!organizationId) {
      setProjects([]);
      setTasks([]);
      setActivities([]);
      setLoading(false);
      setError("");
      return;
    }

    try {
      setLoading(true);
      setError("");

      // Fetch organization projects.
      const projectResponse = await apiRequest<{
        projects: DashboardProject[];
      }>(`/organizations/${organizationId}/projects`);

      const projectList = projectResponse.projects ?? [];
      setProjects(projectList);

      // Fetch organization activity.
      const activityResponse = await apiRequest<{
        activities: DashboardActivity[];
        count: number;
      }>(
        `/organizations/${organizationId}/activity?limit=8`
      );

      setActivities(activityResponse.activities ?? []);

      // Fetch tasks from each active project.
      const taskResponses = await Promise.all(
        projectList.map((project) =>
          apiRequest<{ tasks: DashboardTask[] }>(
            `/organizations/${organizationId}/projects/${project.id}/tasks`
          )
        )
      );

      setTasks(
        taskResponses.flatMap(
          (response) => response.tasks ?? []
        )
      );
    } catch (err) {
      console.error("Dashboard loading failed:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dashboard information."
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // ==========================================
  // LOGOUT
  // ==========================================

  async function handleLogout() {
    try {
      setLoggingOut(true);
      await logout();
    } catch (err) {
      console.error("Logout failed:", err);
      setLoggingOut(false);
    }
  }

  // ==========================================
  // DASHBOARD STATISTICS
  // ==========================================

  const totalProjects = projects.length;

  const inProgressProjects = projects.filter(
    (project) => project.status === "IN_PROGRESS"
  ).length;

  const completedProjects = projects.filter(
    (project) => project.status === "COMPLETED"
  ).length;

  const completedTasks = tasks.filter(
    (task) => task.status === "DONE"
  ).length;

  const overdueTasks = tasks.filter(
    (task) =>
      task.dueDate &&
      new Date(task.dueDate) < new Date() &&
      task.status !== "DONE"
  ).length;

  const completionRate =
    tasks.length > 0
      ? Math.round((completedTasks / tasks.length) * 100)
      : 0;

  const recentProjects = projects.slice(0, 3);

  const recentTasks = [...tasks]
    .sort(
      (a, b) =>
        new Date(b.dueDate ?? 0).getTime() -
        new Date(a.dueDate ?? 0).getTime()
    )
    .slice(0, 5);

  const totalMilestones = projects.reduce(
    (total, project) =>
      total + (project._count?.milestones ?? 0),
    0
  );

  const stats = [
    {
      title: "Total Projects",
      value: totalProjects,
      icon: FolderKanban,
      color: "bg-indigo-50 text-indigo-600",
    },
    {
      title: "In Progress",
      value: inProgressProjects,
      icon: Clock3,
      color: "bg-blue-50 text-blue-600",
    },
    {
      title: "Completed Projects",
      value: completedProjects,
      icon: CheckCircle2,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      title: "Total Tasks",
      value: tasks.length,
      icon: ListTodo,
      color: "bg-violet-50 text-violet-600",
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
        <Header
          onMenuClick={() => setMobileOpen(true)}
        />

        <main className="mx-auto max-w-[1600px] space-y-8 p-4 md:p-8">

          {/* PAGE HEADER */}

          <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-indigo-600">
                {new Intl.DateTimeFormat("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }).format(new Date())}
              </p>

              <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
                Welcome back, {user?.firstName || "there"} 👋
              </h1>

              <p className="mt-2 text-sm text-slate-500">
                Here&apos;s what&apos;s happening across your workspace today.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/projects"
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                Create Project
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
              >
                <LogOut size={18} />
                {loggingOut ? "Logging out..." : "Logout"}
              </button>
            </div>
          </section>

          {/* ORGANIZATION SWITCHER */}

          <OrganizationSwitcher />

          {/* ERROR MESSAGE */}

          {error && (
            <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <span>{error}</span>

              <button
                onClick={() => void loadDashboard()}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {/* STATISTICS */}

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <div
                  key={stat.title}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-500">
                      {stat.title}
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

          {/* RECENT PROJECTS */}

          <section>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Recent Projects
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Projects in your selected organization.
                </p>
              </div>

              <Link
                href="/projects"
                className="flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
              >
                View all <ArrowRight size={16} />
              </Link>
            </div>

            {loading ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                Loading projects...
              </p>
            ) : recentProjects.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No active projects in this organization yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {recentProjects.map((project) => (
                  <div
                    key={project.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold text-slate-900">
                        {project.name}
                      </h3>

                      <span className="rounded-lg bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700">
                        {statusLabels[project.status] ?? project.status}
                      </span>
                    </div>

                    <p className="mt-2 min-h-10 text-sm text-slate-500">
                      {project.description || "No description provided."}
                    </p>

                    <div className="mt-4 flex justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
                      <span>
                        {project._count?.milestones ?? 0} milestones
                      </span>

                      <span>
                        {project._count?.tasks ?? 0} tasks
                      </span>
                    </div>

                    <p className="mt-3 text-xs text-slate-500">
                      Due: {formatDate(project.dueDate)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* TASKS AND WORKSPACE SUMMARY */}

          <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">

            {/* RECENT TASKS */}

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Recent Tasks
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Tasks across your active projects.
                  </p>
                </div>

                <button
                  onClick={() => void loadDashboard()}
                  disabled={loading}
                  aria-label="Refresh dashboard"
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                >
                  <RefreshCw size={18} />
                </button>
              </div>

              <div className="mb-4 grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">
                    Total
                  </p>

                  <p className="mt-1 text-xl font-bold">
                    {loading ? "—" : tasks.length}
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 p-3">
                  <p className="text-xs text-emerald-700">
                    Completed
                  </p>

                  <p className="mt-1 text-xl font-bold text-emerald-700">
                    {loading ? "—" : completedTasks}
                  </p>
                </div>

                <div className="rounded-xl bg-red-50 p-3">
                  <p className="text-xs text-red-700">
                    Overdue
                  </p>

                  <p className="mt-1 text-xl font-bold text-red-700">
                    {loading ? "—" : overdueTasks}
                  </p>
                </div>
              </div>

              {loading ? (
                <p className="py-6 text-sm text-slate-500">
                  Loading tasks...
                </p>
              ) : recentTasks.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  No tasks found in this organization.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[580px] text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs uppercase text-slate-400">
                        <th className="pb-3">Task</th>
                        <th className="pb-3">Assignee</th>
                        <th className="pb-3">Priority</th>
                        <th className="pb-3">Status</th>
                        <th className="pb-3">Due date</th>
                      </tr>
                    </thead>

                    <tbody>
                      {recentTasks.map((task) => {
                        const assignee = task.assignedTo?.user;

                        return (
                          <tr
                            key={task.id}
                            className="border-b border-slate-50 last:border-0"
                          >
                            <td className="py-4 text-sm font-semibold text-slate-800">
                              {task.title}
                            </td>

                            <td className="py-4 text-xs text-slate-600">
                              {assignee
                                ? `${assignee.firstName} ${assignee.lastName}`
                                : "Unassigned"}
                            </td>

                            <td className="py-4 text-xs text-slate-600">
                              {task.priority}
                            </td>

                            <td className="py-4 text-xs text-slate-600">
                              {statusLabels[task.status] ?? task.status}
                            </td>

                            <td className="py-4 text-xs text-slate-500">
                              {formatDate(task.dueDate)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* WORKSPACE SUMMARY */}

            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Workspace Summary
                </h2>

                <div className="mt-5">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">
                      Task completion
                    </span>

                    <span className="font-semibold text-slate-900">
                      {loading ? "—" : `${completionRate}%`}
                    </span>
                  </div>

                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${completionRate}%` }}
                    />
                  </div>

                  <p className="mt-2 text-xs text-slate-400">
                    Based on completed tasks across active projects.
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-5">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">
                      Overdue tasks
                    </span>

                    <span className="font-semibold text-red-600">
                      {loading ? "—" : overdueTasks}
                    </span>
                  </div>

                  <div className="mt-4 flex justify-between text-sm">
                    <span className="text-slate-500">
                      Upcoming milestones
                    </span>

                    <span className="font-semibold text-slate-900">
                      {loading ? "—" : totalMilestones}
                    </span>
                  </div>
                </div>
              </div>

              {/* RECENT ACTIVITY */}

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">
                    Recent Activity
                  </h2>

                  <span className="text-xs text-slate-400">
                    Latest 8 events
                  </span>
                </div>

                {loading ? (
                  <p className="mt-5 text-sm text-slate-500">
                    Loading activity...
                  </p>
                ) : activities.length === 0 ? (
                  <p className="mt-5 text-sm text-slate-500">
                    No recent activity in this organization.
                  </p>
                ) : (
                  <div className="mt-5 space-y-4">
                    {activities.map((activity) => (
                      <div
                        key={activity.id}
                        className="flex gap-3 border-b border-slate-100 pb-4 last:border-0 last:pb-0"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">
                          {activity.actor
                            ? activity.actor.user.firstName
                                .charAt(0)
                                .toUpperCase()
                            : "S"}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-800">
                            {activity.description}
                          </p>

                          <p className="mt-1 text-xs text-slate-500">
                            {activity.actor
                              ? `${activity.actor.user.firstName} ${activity.actor.user.lastName}`
                              : "System"}
                            {" · "}
                            {activity.entityType}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {formatDateTime(activity.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

// ==========================================
// PAGE EXPORT
// ==========================================

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
