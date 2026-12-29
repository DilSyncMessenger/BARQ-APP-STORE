import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Ban,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  Package,
  Users,
  XCircle,
} from "lucide-react";
import type {
  AppRecord,
  AuditLogRecord,
  DeveloperRecord,
  DownloadRecord,
  NavSection,
  UserRecord,
} from "../types";
import { StatusBadge, formatNumber, formatTimestamp } from "../components/UiPrimitives";

function StatCard({
  label,
  value,
  icon: Icon,
  accent,
  onClick,
}: {
  label: string;
  value: string | number;
  icon: React.FC<{ className?: string }>;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-barq-500/60 hover:shadow-md transition flex items-start justify-between gap-3 w-full"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </p>
        <p className="text-2xl font-extrabold mt-2 text-slate-900 dark:text-white">
          {value}
        </p>
      </div>
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accent}`}
      >
        <Icon className="w-5 h-5" />
      </div>
    </button>
  );
}

export function DashboardView({
  apps,
  developers,
  users,
  downloads,
  auditLogs,
  onNavigate,
}: {
  apps: AppRecord[];
  developers: DeveloperRecord[];
  users: UserRecord[];
  downloads: DownloadRecord[];
  auditLogs: AuditLogRecord[];
  onNavigate: (section: NavSection) => void;
}) {
  const stats = useMemo(() => {
    const published = apps.filter((a) => a.approvalStatus === "published").length;
    const pending = apps.filter((a) =>
      ["pending", "scanning", "security_review"].includes(a.approvalStatus)
    ).length;
    const rejected = apps.filter((a) => a.approvalStatus === "rejected").length;
    const suspended = apps.filter((a) => a.approvalStatus === "suspended").length;
    const totalDownloads = apps.reduce(
      (sum, a) => sum + Number(a.totalDownloads || 0),
      0
    );
    return {
      totalUsers: users.length,
      totalDevelopers: developers.length,
      totalApps: apps.length,
      published,
      pending,
      rejected,
      suspended,
      totalDownloads,
    };
  }, [apps, developers, users]);

  // Daily downloads (last 14 days from real Firestore download docs)
  const dailyData = useMemo(() => {
    const counts = new Map<string, number>();
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      counts.set(key, 0);
    }
    downloads.forEach((dl) => {
      if (!dl.createdAt || typeof dl.createdAt.toDate !== "function") return;
      const key = dl.createdAt.toDate().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      if (counts.has(key)) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });
    return Array.from(counts.entries()).map(([day, count]) => ({
      day,
      downloads: count,
    }));
  }, [downloads]);

  // Monthly downloads (last 6 months from real Firestore download docs)
  const monthlyData = useMemo(() => {
    const counts = new Map<string, number>();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toLocaleDateString("en-US", {
        month: "short",
        year: "2-digit",
      });
      counts.set(key, 0);
    }
    downloads.forEach((dl) => {
      if (!dl.createdAt || typeof dl.createdAt.toDate !== "function") return;
      const key = dl.createdAt.toDate().toLocaleDateString("en-US", {
        month: "short",
        year: "2-digit",
      });
      if (counts.has(key)) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });
    return Array.from(counts.entries()).map(([month, count]) => ({
      month,
      downloads: count,
    }));
  }, [downloads]);

  return (
    <div className="space-y-6">
      {/* 8 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Users"
          value={formatNumber(stats.totalUsers)}
          icon={Users}
          accent="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400"
          onClick={() => onNavigate("users")}
        />
        <StatCard
          label="Total Developers"
          value={formatNumber(stats.totalDevelopers)}
          icon={Code2}
          accent="bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-400"
          onClick={() => onNavigate("developers")}
        />
        <StatCard
          label="Total Applications"
          value={formatNumber(stats.totalApps)}
          icon={Package}
          accent="bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-400"
          onClick={() => onNavigate("applications")}
        />
        <StatCard
          label="Published Apps"
          value={formatNumber(stats.published)}
          icon={CheckCircle2}
          accent="bg-barq-100 text-barq-700 dark:bg-barq-950/70 dark:text-barq-400"
          onClick={() => onNavigate("published")}
        />
        <StatCard
          label="Pending Approvals"
          value={formatNumber(stats.pending)}
          icon={Clock}
          accent="bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-400"
          onClick={() => onNavigate("pending")}
        />
        <StatCard
          label="Rejected Apps"
          value={formatNumber(stats.rejected)}
          icon={XCircle}
          accent="bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-400"
          onClick={() => onNavigate("rejected")}
        />
        <StatCard
          label="Suspended Apps"
          value={formatNumber(stats.suspended)}
          icon={Ban}
          accent="bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-400"
          onClick={() => onNavigate("suspended")}
        />
        <StatCard
          label="Total Downloads"
          value={formatNumber(stats.totalDownloads)}
          icon={Download}
          accent="bg-emerald-900 text-emerald-100 dark:bg-emerald-500/20 dark:text-emerald-300"
          onClick={() => onNavigate("analytics")}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold">Daily Downloads</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Last 14 days from Firestore downloads ledger
              </p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData}>
                <defs>
                  <linearGradient id="barqGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="downloads"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="url(#barqGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold">Monthly Downloads</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Last 6 months aggregate installs
              </p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="downloads" fill="#047857" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Admin Activity & Top Pending Apps */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold">Pending Review Queue</h3>
            <button
              onClick={() => onNavigate("pending")}
              className="text-xs font-semibold text-barq-700 dark:text-barq-400 hover:underline"
            >
              View all
            </button>
          </div>
          <div className="space-y-3">
            {apps
              .filter((a) =>
                ["pending", "scanning", "security_review"].includes(
                  a.approvalStatus
                )
              )
              .slice(0, 5)
              .map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{app.appName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {app.developerName} • v{app.versionName} ({app.versionCode})
                    </p>
                  </div>
                  <StatusBadge status={app.approvalStatus} />
                </div>
              ))}
            {stats.pending === 0 && (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No pending applications in the review queue.
              </p>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold">Recent Audit Activity</h3>
            <button
              onClick={() => onNavigate("security-logs")}
              className="text-xs font-semibold text-barq-700 dark:text-barq-400 hover:underline"
            >
              View logs
            </button>
          </div>
          <div className="space-y-3">
            {auditLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-barq-700 dark:text-barq-400">
                    {log.action.replace(/_/g, " ")}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                    {log.summary}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {log.actorEmail || log.actorId}
                  </p>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  {formatTimestamp(log.createdAt)}
                </span>
              </div>
            ))}
            {auditLogs.length === 0 && (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No audit log events recorded yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
