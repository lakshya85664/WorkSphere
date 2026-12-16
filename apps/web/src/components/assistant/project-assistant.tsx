"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/api";

type Source = {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate?: string | null;
};

type AssistantResponse = {
  correlationId: string;
  provider: string;
  promptVersion: string;
  answer: string;
  sources: Source[];
  degraded: boolean;
  durationMs: number;
};

type Props = {
  organizationId: string;
  projectId: string;
};

const suggestions = [
  "Summarize the current project progress.",
  "Which tasks should I prioritize?",
  "Are there any overdue tasks?",
];

export default function ProjectAssistant({
  organizationId,
  projectId,
}: Props) {
  const [question, setQuestion] = useState("");
  const [result, setResult] =
    useState<AssistantResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function ask(value: string) {
    const text = value.trim();

    if (text.length < 3 || loading) return;

    setQuestion(text);
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await apiRequest<AssistantResponse>(
        `/organizations/${organizationId}/assistant/ask`,
        {
          method: "POST",
          body: JSON.stringify({
            projectId,
            question: text,
          }),
        }
      );

      setResult(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to contact the assistant."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="my-6 rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            WorkSphere AI Assistant
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Ask questions about your project tasks,
            priorities and progress.
          </p>
        </div>

        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
          Read-only assistant
        </span>
      </div>

      <p className="mb-4 text-xs text-slate-500">
        Questions and selected task metadata may be
        processed by the configured AI provider.
        Do not enter confidential information.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            disabled={loading}
            onClick={() => ask(suggestion)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50 disabled:opacity-50"
          >
            {suggestion}
          </button>
        ))}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
        className="flex flex-col gap-3"
      >
        <textarea
          value={question}
          onChange={(event) =>
            setQuestion(event.target.value)
          }
          placeholder="Ask about this project..."
          maxLength={1000}
          rows={3}
          disabled={loading}
          className="w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-indigo-500"
        />

        <button
          type="submit"
          disabled={loading || question.trim().length < 3}
          className="self-end rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? "Analyzing project..." : "Ask Assistant"}
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {result && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap gap-2 text-xs text-slate-500">
            <span className="rounded bg-slate-100 px-2 py-1">
              Provider: {result.provider}
            </span>

            <span className="rounded bg-slate-100 px-2 py-1">
              Prompt: v{result.promptVersion}
            </span>

            <span className="rounded bg-slate-100 px-2 py-1">
              {result.durationMs} ms
            </span>
          </div>

          {result.degraded && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              AI provider unavailable. Showing a
              deterministic project summary.
            </p>
          )}

          <div className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-relaxed">
            {result.answer}
          </div>

          <details className="rounded-lg border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-medium">
              Retrieved task context ({result.sources.length})
            </summary>

            <div className="mt-3 space-y-2">
              {result.sources.map((source) => (
                <div
                  key={source.id}
                  className="rounded border border-slate-100 p-2 text-sm"
                >
                  <p className="font-medium">
                    {source.title}
                  </p>

                  <p className="text-xs text-slate-500">
                    {source.status} | {source.priority}
                  </p>

                  <p className="break-all text-xs text-slate-400">
                    ID: {source.id}
                  </p>
                </div>
              ))}
            </div>
          </details>

          <p className="text-xs text-slate-500">
            AI-generated answers may contain errors.
            Verify important information against project records.
          </p>

          <p className="break-all text-xs text-slate-400">
            Request ID: {result.correlationId}
          </p>
        </div>
      )}
    </section>
  );
}