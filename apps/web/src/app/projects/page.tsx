"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  FolderKanban,
  Pencil,
  Archive,
  X,
  CalendarDays,
  ArrowUpDown,
  Loader2,
  RefreshCw,
} from "lucide-react";

import { apiRequest, type Project as ApiProject } from "@/lib/api";
import { useOrganization } from "@/context/organization-context";
import Link from "next/link";

type ProjectStatus =
  | "PLANNING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "ARCHIVED";

type Project = ApiProject & {
  _count?: {
    milestones: number;
    tasks: number;
  };
};

type ProjectForm = {
  name: string;
  description: string;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
};

const emptyForm: ProjectForm = {
  name: "",
  description: "",
  status: "PLANNING",
  startDate: "",
  dueDate: "",
};

const statusLabels: Record<ProjectStatus, string> = {
  PLANNING: "Planning",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};

const statusClasses: Record<ProjectStatus, string> = {
  PLANNING: "bg-violet-50 text-violet-700",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  COMPLETED: "bg-emerald-50 text-emerald-700",
  ARCHIVED: "bg-slate-100 text-slate-600",
};

function formatDate(value: string | null) {
  if (!value) return "Not set";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function toDateInput(value: string | null) {
  if (!value) return "";

  return new Date(value).toISOString().slice(0, 10);
}

function toApiDate(value: string) {
  if (!value) return null;

  return new Date(`${value}T00:00:00.000Z`).toISOString();
}

function getProgress(status: string) {
  switch (status) {
    case "COMPLETED":
      return 100;
    case "IN_PROGRESS":
      return 50;
    default:
      return 0;
  }
}

export default function ProjectsPage() {
  const {
    selectedOrganization,
    loading: organizationLoading,
  } = useOrganization();

  const [projectList, setProjectList] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [archiveId, setArchiveId] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);

  const organizationId = selectedOrganization?.id;

  const loadProjects = useCallback(async () => {
    if (!organizationId) {
      setProjectList([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setPageError("");
    setSuccessMessage("");

    try {
      const result = await apiRequest<{
        projects: Project[];
      }>(`/organizations/${organizationId}/projects`);

      setProjectList(result.projects ?? []);
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "Unable to load projects."
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (!organizationLoading) {
      void loadProjects();
    }
  }, [organizationLoading, loadProjects]);

  const filteredProjects = useMemo(() => {
    return projectList.filter((project) => {
      const query = search.trim().toLowerCase();

      const matchesSearch =
        project.name.toLowerCase().includes(query) ||
        (project.description ?? "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "All" || project.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [projectList, search, statusFilter]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingId(project.id);

    setForm({
      name: project.name,
      description: project.description ?? "",
      status: project.status as ProjectStatus,
      startDate: toDateInput(project.startDate),
      dueDate: toDateInput(project.dueDate),
    });

    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setFormError("");
  };

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!organizationId) {
      setFormError("Please select an organization first.");
      return;
    }

    const name = form.name.trim();
    const description = form.description.trim();

    if (name.length < 2) {
      setFormError("Project name must contain at least 2 characters.");
      return;
    }

    if (
      form.startDate &&
      form.dueDate &&
      form.dueDate < form.startDate
    ) {
      setFormError("Due date cannot be earlier than start date.");
      return;
    }

    setSubmitting(true);
    setFormError("");
    setPageError("");
    setSuccessMessage("");

    const payload = {
      name,
      description,
      status: form.status,
      startDate: toApiDate(form.startDate),
      dueDate: toApiDate(form.dueDate),
    };

    try {
      if (editingId) {
        await apiRequest(
          `/organizations/${organizationId}/projects/${editingId}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          }
        );

        setSuccessMessage("Project updated successfully.");
      } else {
        await apiRequest(
          `/organizations/${organizationId}/projects`,
          {
            method: "POST",
            body: JSON.stringify(payload),
          }
        );

        setSuccessMessage("Project created successfully.");
      }

      closeModal();
      await loadProjects();
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to save project."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchive() {
    if (!organizationId || !archiveId) return;

    setArchiving(true);
    setPageError("");
    setSuccessMessage("");

    try {
      await apiRequest(
        `/organizations/${organizationId}/projects/${archiveId}/archive`,
        {
          method: "PATCH",
        }
      );

      setArchiveId(null);
      setSuccessMessage("Project archived successfully.");
      await loadProjects();
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "Unable to archive project."
      );
    } finally {
      setArchiving(false);
    }
  }

  const totalProjects = projectList.length;

  const inProgressProjects = projectList.filter(
    (project) => project.status === "IN_PROGRESS"
  ).length;

  const completedProjects = projectList.filter(
    (project) => project.status === "COMPLETED"
  ).length;

  if (organizationLoading || loading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <Loader2
            size={32}
            className="mx-auto animate-spin text-indigo-600"
          />
          <p className="mt-3 text-sm text-slate-500">
            Loading projects...
          </p>
        </div>
      </main>
    );
  }

  if (!selectedOrganization) {
    return (
      <main className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <FolderKanban
          size={40}
          className="mx-auto text-slate-400"
        />
        <h2 className="mt-4 text-xl font-bold text-slate-900">
          No organization selected
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Select or create an organization before managing projects.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen space-y-7">
      {/* Page heading */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-indigo-600">
            {selectedOrganization.name} / Projects
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Projects
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Manage projects, monitor progress and organize your team&apos;s work.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus size={18} />
          Create Project
        </button>
      </section>

      {/* Messages */}
      {pageError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <span>{pageError}</span>
          <button
            type="button"
            onClick={() => void loadProjects()}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          {successMessage}
        </div>
      )}

      {/* Summary cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          {
            label: "Total Projects",
            value: totalProjects,
            icon: FolderKanban,
          },
          {
            label: "In Progress",
            value: inProgressProjects,
            icon: ArrowUpDown,
          },
          {
            label: "Completed",
            value: completedProjects,
            icon: FolderKanban,
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">
                  {item.label}
                </p>
                <Icon size={20} className="text-indigo-600" />
              </div>

              <p className="mt-3 text-3xl font-bold text-slate-900">
                {item.value}
              </p>
            </div>
          );
        })}
      </section>

      {/* Search and filters */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search projects..."
            aria-label="Search projects"
            className="h-11 w-full rounded-xl border border-slate-200 pl-10 pr-4 text-sm outline-none focus:border-indigo-400"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          aria-label="Filter by status"
          className="h-11 rounded-xl border border-slate-200 px-4 text-sm text-slate-700 outline-none focus:border-indigo-400"
        >
          <option value="All">All statuses</option>
          <option value="PLANNING">Planning</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
        </select>

        <button
          type="button"
          onClick={() => void loadProjects()}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </section>

      {/* Projects list */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            All Projects ({filteredProjects.length})
          </h2>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <FolderKanban
              className="mx-auto text-slate-400"
              size={36}
            />

            <h3 className="mt-4 font-semibold text-slate-800">
              No projects found
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Create a project or change your search and filters.
            </p>

            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("All");
              }}
              className="mt-4 text-sm font-semibold text-indigo-600"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
            {filteredProjects.map((project) => {
              const status = project.status as ProjectStatus;
              const progress = getProgress(project.status);

              return (
                <article
                  key={project.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase text-slate-400">
                        {project.id}
                      </p>

                      <h3 className="mt-2 text-lg font-bold text-slate-900">
                        {project.name}
                      </h3>
                      <Link
                        href={`/projects/${project.id}`}
                        className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        View Project Details →
                      </Link>
                    </div>

                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(project)}
                        aria-label={`Edit ${project.name}`}
                        className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                      >
                        <Pencil size={17} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setArchiveId(project.id)}
                        aria-label={`Archive ${project.name}`}
                        className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                      >
                        <Archive size={17} />
                      </button>
                    </div>
                  </div>

                  <p className="mt-3 min-h-10 text-sm leading-5 text-slate-500">
                    {project.description || "No description provided."}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        statusClasses[status] ?? statusClasses.PLANNING
                      }`}
                    >
                      {statusLabels[status] ?? project.status}
                    </span>
                  </div>

                  <div className="mt-5 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      Status-based progress indicator
                    </span>

                    <span className="text-sm font-bold text-slate-800">
                      {progress}%
                    </span>
                  </div>

                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-xs text-slate-400">
                        Milestones
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {project._count?.milestones ?? 0}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">
                        Tasks
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {project._count?.tasks ?? 0}
                      </p>
                    </div>

                    <div className="col-span-2 flex items-center gap-2 text-xs text-slate-500">
                      <CalendarDays size={15} />
                      Due: {formatDate(project.dueDate)}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Create/Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="project-modal-title"
                className="text-xl font-bold text-slate-900"
              >
                {editingId ? "Edit Project" : "Create New Project"}
              </h2>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Close dialog"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="project-name"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Project name *
                </label>

                <input
                  id="project-name"
                  required
                  minLength={2}
                  maxLength={150}
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="e.g. Website Redesign"
                  className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label
                  htmlFor="project-description"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Description
                </label>

                <textarea
                  id="project-description"
                  maxLength={5000}
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="Describe the project..."
                  className="w-full rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label
                  htmlFor="project-status"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Project status
                </label>

                <select
                  id="project-status"
                  value={form.status}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      status: event.target.value as ProjectStatus,
                    })
                  }
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
                >
                  <option value="PLANNING">Planning</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="project-start-date"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Start date
                  </label>

                  <input
                    id="project-start-date"
                    type="date"
                    value={form.startDate}
                    onChange={(event) =>
                      setForm({ ...form, startDate: event.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="project-due-date"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Due date
                  </label>

                  <input
                    id="project-due-date"
                    type="date"
                    value={form.dueDate}
                    onChange={(event) =>
                      setForm({ ...form, dueDate: event.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-sm text-red-600">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting && (
                    <Loader2 size={16} className="animate-spin" />
                  )}
                  {submitting
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive confirmation */}
      {archiveId && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="archive-title"
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2
              id="archive-title"
              className="text-lg font-bold text-slate-900"
            >
              Archive project?
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              This project will be archived and removed from the active
              projects list. You can no longer edit it while archived.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setArchiveId(null)}
                disabled={archiving}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => void handleArchive()}
                disabled={archiving}
                className="flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {archiving && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                {archiving ? "Archiving..." : "Archive"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}