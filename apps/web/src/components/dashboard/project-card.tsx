
interface ProjectCardProps {
  id: string;
  name: string;
  description: string;
  progress: number;
  status: string;
  priority: string;
  dueDate: string;
  team: string[];
  color: string;
}

export default function ProjectCard({
  id,
  name,
  description,
  progress,
  status,
  priority,
  dueDate,
  team,
  color,
}: ProjectCardProps) {
  const colors: Record<string, string> = {
    blue: "bg-blue-500",
    violet: "bg-violet-500",
    emerald: "bg-emerald-500",
  };

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {id}
          </p>
          <h3 className="mt-2 text-base font-bold text-slate-900">{name}</h3>
        </div>

        <span
          className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${
            priority === "High"
              ? "bg-red-50 text-red-600"
              : priority === "Medium"
                ? "bg-amber-50 text-amber-700"
                : "bg-slate-100 text-slate-600"
          }`}
        >
          {priority}
        </span>
      </div>

      <p className="mt-3 min-h-10 text-sm leading-5 text-slate-500">
        {description}
      </p>

      <div className="mt-5 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{status}</span>
        <span className="text-sm font-bold text-slate-800">{progress}%</span>
      </div>

      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all ${colors[color] || "bg-indigo-500"}`}
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <div className="flex -space-x-2">
          {team.map((member) => (
            <div
              key={member}
              title={member}
              className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-indigo-100 text-[10px] font-bold text-indigo-700"
            >
              {member}
            </div>
          ))}
        </div>

        <p className="text-xs text-slate-500">
          Due <span className="font-semibold text-slate-700">{dueDate}</span>
        </p>
      </div>
    </article>
  );
}
