"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Users,
  ListTodo,
} from "lucide-react";

import { getAccessToken } from "@/lib/api";
import { useOrganization } from "@/context/organization-context";

type ProjectAnalytics = {
  total_tasks: number;
  completed_tasks: number;
  completion_percentage: number;
  status_breakdown: {
    todo: number;
    in_progress: number;
    in_review: number;
    blocked: number;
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
};

type Props = {
  projectId: string;
};

const ANALYTICS_URL =
  process.env.NEXT_PUBLIC_ANALYTICS_URL ||
  "http://localhost:8000/api/v1";

export default function ProjectAnalyticsPanel({ projectId }: Props) {
  const { selectedOrganization } = useOrganization();

  const [analytics, setAnalytics] = useState<ProjectAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const organizationId = selectedOrganization?.id;

  const loadAnalytics = useCallback(async () => {
    if (!organizationId || !projectId) return;

    const token = getAccessToken();

    if (!token) {
      setError("Your session is unavailable. Please sign in again.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${ANALYTICS_URL}/analytics/organizations/${organizationId}/projects/${projectId}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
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

      setAnalytics(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load project analytics."
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId, projectId]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return (
      <section className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-10">
        <Loader2 className="animate-spin text-indigo-600" size={24} />
        <span className="ml-3 text-sm text-slate-500">
          Loading project analytics...
        </span>
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-center gap-2 font-semibold text-amber-800">
          <AlertTriangle size={18} />
          Analytics unavailable
        </div>
        <p className="mt-2 text-sm text-amber-700">{error}</p>
        <button
          onClick={() => void loadAnalytics()}
          className="mt-3 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white"
        >
          Retry
        </button>
      </section>
    );
  }

  if (!analytics) return null;

  const statusItems = [
    { label: "To Do", value: analytics.status_breakdown.todo },
    { label: "In Progress", value: analytics.status_breakdown.in_progress },
    { label: "In Review", value: analytics.status_breakdown.in_review },
    { label: "Blocked", value: analytics.status_breakdown.blocked },
    { label: "Done", value: analytics.status_breakdown.done },
  ];

  const priorityItems = [
    { label: "Low", value: analytics.priority_breakdown.low },
    { label: "Medium", value: analytics.priority_breakdown.medium },
    { label: "High", value: analytics.priority_breakdown.high },
    { label: "Urgent", value: analytics.priority_breakdown.urgent },
  ];

  const summaryItems = [
    {
      label: "Total tasks",
      value: analytics.total_tasks,
      icon: ListTodo,
    },
    {
      label: "Completed",
      value: analytics.completed_tasks,
      icon: CheckCircle2,
    },
    {
      label: "Overdue",
      value: analytics.overdue_tasks,
      icon: Clock,
    },
    {
      label: "Active assignees",
      value: analytics.active_assignees,
      icon: Users,
    },
  ];

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Project Analytics
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Live task performance and project progress.
          </p>
        </div>

        <button
          onClick={() => void loadAnalytics()}
          className="self-start rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          Refresh analytics
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summaryItems.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="rounded-xl border border-slate-100 bg-slate-50 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-500">{item.label}</span>
                <Icon size={19} className="text-indigo-600" />
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">
                {item.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-100 p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-800">Completion progress</h3>
          <span className="text-xl font-bold text-indigo-600">
            {analytics.completion_percentage.toFixed(2)}%
          </span>
        </div>

        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all"
            style={{
              width: `${Math.min(
                100,
                Math.max(0, analytics.completion_percentage)
              )}%`,
            }}
          />
        </div>

        <p className="mt-2 text-xs text-slate-500">
          {analytics.completed_tasks} of {analytics.total_tasks} tasks completed
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-100 p-5">
          <h3 className="mb-4 flex items-center gap-2 font-semibold text-slate-800">
            <Activity size={18} className="text-indigo-600" />
            Task status
          </h3>

          <div className="space-y-4">
            {statusItems.map((item) => {
              const percentage =
                analytics.total_tasks > 0
                  ? (item.value / analytics.total_tasks) * 100
                  : 0;

              return (
                <div key={item.label}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-slate-600">{item.label}</span>
                    <span className="font-semibold text-slate-800">
                      {item.value}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 p-5">
          <h3 className="mb-4 font-semibold text-slate-800">
            Task priority
          </h3>

          <div className="space-y-4">
            {priorityItems.map((item) => {
              const percentage =
                analytics.total_tasks > 0
                  ? (item.value / analytics.total_tasks) * 100
                  : 0;

              return (
                <div key={item.label}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-slate-600">{item.label}</span>
                    <span className="font-semibold text-slate-800">
                      {item.value}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-violet-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}