"use client";

import { useState, type FormEvent } from "react";
import { Building2, Plus, Check, Loader2 } from "lucide-react";

import { useOrganization } from "@/context/organization-context";

export default function OrganizationSwitcher() {
  const {
    organizations,
    selectedOrganization,
    loading,
    error,
    selectOrganization,
    createOrganization,
  } = useOrganization();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (name.trim().length < 2) {
      setFormError("Organization name must contain at least 2 characters.");
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);

      await createOrganization(name.trim(), description.trim());

      setName("");
      setDescription("");
      setShowCreateForm(false);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Unable to create organization."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
        <Loader2 size={17} className="animate-spin" />
        Loading organizations...
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
            <Building2 size={22} />
          </div>

          <div>
            <h2 className="font-semibold text-slate-900">
              Your Organization
            </h2>
            <p className="text-sm text-slate-500">
              Select the workspace you want to manage.
            </p>
          </div>
        </div>

        {!showCreateForm && (
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="flex items-center justify-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50"
          >
            <Plus size={16} />
            Add organization
          </button>
        )}
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
          {error}
        </p>
      )}

      {organizations.length > 0 && (
        <div className="mt-5">
          <label
            htmlFor="organization"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Active organization
          </label>

          <select
            id="organization"
            value={selectedOrganization?.id ?? ""}
            onChange={(event) => selectOrganization(event.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}
              </option>
            ))}
          </select>

          {selectedOrganization && (
            <p className="mt-2 flex items-center gap-2 text-xs text-emerald-600">
              <Check size={14} />
              {selectedOrganization.name} is selected.
            </p>
          )}
        </div>
      )}

      {organizations.length === 0 && !showCreateForm && (
        <div className="mt-5 rounded-xl bg-slate-50 p-5 text-center">
          <Building2
            size={30}
            className="mx-auto text-slate-400"
          />
          <p className="mt-2 font-medium text-slate-800">
            No organization found
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Create your first organization to get started.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Create organization
          </button>
        </div>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="mt-5 space-y-4 border-t border-slate-100 pt-5"
        >
          <div>
            <label
              htmlFor="organizationName"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Organization name
            </label>
            <input
              id="organizationName"
              type="text"
              required
              minLength={2}
              maxLength={150}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. WorkSphere Technologies"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label
              htmlFor="organizationDescription"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Description (optional)
            </label>
            <textarea
              id="organizationDescription"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Briefly describe your organization"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          {formError && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting && (
                <Loader2 size={16} className="animate-spin" />
              )}
              {submitting ? "Creating..." : "Create organization"}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCreateForm(false);
                setFormError(null);
              }}
              disabled={submitting}
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}