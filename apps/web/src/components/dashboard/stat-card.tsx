
import {
  FolderKanban,
  CheckSquare,
  AlertCircle,
  Users,
  TrendingUp,
  TrendingDown,
} from "lucide-react";

const icons = {
  folder: FolderKanban,
  "check-square": CheckSquare,
  alert: AlertCircle,
  users: Users,
};

interface StatCardProps {
  title: string;
  value: string;
  change: string;
  description: string;
  icon: string;
}

export default function StatCard({
  title,
  value,
  change,
  description,
  icon,
}: StatCardProps) {
  const Icon = icons[icon as keyof typeof icons] || FolderKanban;
  const positive = change.startsWith("+");

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Icon size={22} />
        </div>

        <span
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
            positive
              ? "bg-emerald-50 text-emerald-700"
              : "bg-blue-50 text-blue-700"
          }`}
        >
          {positive ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
          {change}
        </span>
      </div>

      <div className="mt-5">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <h3 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
          {value}
        </h3>
        <p className="mt-2 text-xs text-slate-400">{description}</p>
      </div>
    </div>
  );
}
