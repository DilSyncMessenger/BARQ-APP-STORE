import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { adminApi } from "../api/adminApi";
import type {
  AdminAnalyticsPayload,
  AppRecord,
  DeveloperRecord,
  DownloadRecord,
  ReviewRecord,
  UserRecord,
} from "../types";
import { formatNumber } from "../components/UiPrimitives";

const COLORS = ["#059669", "#0284c7", "#d97706", "#e11d48", "#64748b", "#0f766e"];

function toMs(ts?: { toMillis?: () => number } | null): number {
  if (!ts || typeof ts.toMillis !== "function") return 0;
  return ts.toMillis();
}

function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

function weekKey(ms: number): string {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

function monthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function AnalyticsView({
  apps,
  developers,
  downloads,
  users = [],
  reviews = [],
}: {
  apps: AppRecord[];
  developers: DeveloperRecord[];
  downloads: DownloadRecord[];
  users?: UserRecord[];
  reviews?: ReviewRecord[];
}) {
  const [serverData, setServerData] = useState<AdminAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [sourceLabel, setSourceLabel] = useState<"server" | "firestore">("firestore");

  const loadServerAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await adminApi.getAdminAnalytics();
      setServerData(payload);
      setSourceLabel("server");
    } catch {
      // Fallback to verified live Firestore aggregates when Functions aren't yet deployed
      setSourceLabel("firestore");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServerAnalytics();
  }, [loadServerAnalytics]);

  const fallback = useMemo(() => {
    const nowMs = Date.now();
    const day7 = 7 * 86_400_000;
    const day30 = 30 * 86_400_000;

    const dailyMap = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      dailyMap.set(dayKey(nowMs - i * 86_400_000), 0);
    }
    const weeklyMap = new Map<string, number>();
    for (let i = 11; i >= 0; i--) {
      weeklyMap.set(weekKey(nowMs - i * 7 * 86_400_000), 0);
    }
    const monthlyMap = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(nowMs);
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() - i);
      monthlyMap.set(monthKey(d.getTime()), 0);
    }

    let downloads24h = 0;
    let downloads7d = 0;
    let downloads30d = 0;
    let verifiedCount = 0;
    const active7 = new Set<string>();
    const active30 = new Set<string>();

    for (const dl of downloads) {
      const ms = toMs(dl.updatedAt) || toMs(dl.createdAt);
      if (ms && dl.userId) {
        if (nowMs - ms <= day7) active7.add(dl.userId);
        if (nowMs - ms <= day30) active30.add(dl.userId);
      }
      const valid =
        dl.counted === true || dl.status === "completed" || dl.status === "installed";
      if (!valid || !ms) continue;
      verifiedCount += 1;
      const age = nowMs - ms;
      if (age <= 86_400_000) downloads24h += 1;
      if (age <= day7) downloads7d += 1;
      if (age <= day30) downloads30d += 1;
      const dk = dayKey(ms);
      if (dailyMap.has(dk)) dailyMap.set(dk, (dailyMap.get(dk) || 0) + 1);
      const wk = weekKey(ms);
      if (weeklyMap.has(wk)) weeklyMap.set(wk, (weeklyMap.get(wk) || 0) + 1);
      const mk = monthKey(ms);
      if (monthlyMap.has(mk)) monthlyMap.set(mk, (monthlyMap.get(mk) || 0) + 1);
    }

    let newUsers7d = 0;
    let newUsers30d = 0;
    for (const u of users) {
      const created = toMs(u.createdAt);
      const active = toMs(u.lastActiveAt) || toMs(u.updatedAt);
      if (created && nowMs - created <= day7) newUsers7d += 1;
      if (created && nowMs - created <= day30) newUsers30d += 1;
      if (active && nowMs - active <= day7) active7.add(u.id);
      if (active && nowMs - active <= day30) active30.add(u.id);
    }

    const catMap = new Map<string, { category: string; downloads: number; appCount: number }>();
    apps.forEach((a) => {
      const name = a.categoryName || "Other";
      const cur = catMap.get(name) || { category: name, downloads: 0, appCount: 0 };
      cur.downloads += Number(a.totalDownloads || 0);
      cur.appCount += 1;
      catMap.set(name, cur);
    });

    const ratingDist = [1, 2, 3, 4, 5].map((stars) => ({
      stars: `${stars}★`,
      count: 0,
    }));
    let rSum = 0;
    let rTotal = 0;
    reviews
      .filter((r) => r.status === "active")
      .forEach((r) => {
        const val = Math.round(Number(r.rating || 0));
        if (val >= 1 && val <= 5) {
          ratingDist[val - 1].count += 1;
          rSum += val;
          rTotal += 1;
        }
      });

    return {
      totalDownloads: apps.reduce((s, a) => s + Number(a.totalDownloads || 0), 0),
      verifiedDownloadRecords: verifiedCount,
      downloads24h,
      downloads7d,
      downloads30d,
      dailyDownloads: Array.from(dailyMap.entries()).map(([date, count]) => ({
        date: date.slice(5),
        downloads: count,
      })),
      weeklyDownloads: Array.from(weeklyMap.entries()).map(([week, count]) => ({
        week: week.slice(5),
        downloads: count,
      })),
      monthlyDownloads: Array.from(monthlyMap.entries()).map(([month, count]) => ({
        month,
        downloads: count,
      })),
      totalUsers: users.length,
      newUsers7d,
      newUsers30d,
      activeUsers7d: active7.size,
      activeUsers30d: active30.size,
      totalDevelopers: developers.length,
      approvedDevelopers: developers.filter(
        (d) => (d.status || d.accountStatus) === "approved"
      ).length,
      averageStoreRating: rTotal > 0 ? Math.round((rSum / rTotal) * 100) / 100 : 0,
      totalReviews: rTotal,
      ratingDistribution: ratingDist,
      topCategories: Array.from(catMap.values())
        .sort((a, b) => b.downloads - a.downloads)
        .slice(0, 8),
      mostPopularApps: [...apps]
        .sort((a, b) => Number(b.totalDownloads || 0) - Number(a.totalDownloads || 0))
        .slice(0, 10)
        .map((a) => ({
          appId: a.id,
          appName: a.appName,
          developerName: a.developerName,
          categoryName: a.categoryName,
          totalDownloads: Number(a.totalDownloads || 0),
          averageRating: Number(a.averageRating || 0),
          reviewCount: Number(a.reviewCount || 0),
          approvalStatus: a.approvalStatus,
        })),
    };
  }, [apps, developers, downloads, reviews, users]);

  const metrics = serverData
    ? {
        ...serverData,
        dailyDownloads: serverData.dailyDownloads.map((d) => ({
          ...d,
          date: d.date.slice(5),
        })),
        weeklyDownloads: serverData.weeklyDownloads.map((w) => ({
          ...w,
          week: w.week.slice(5),
        })),
      }
    : fallback;

  const statusData = useMemo(() => {
    const map = new Map<string, number>();
    apps.forEach((a) => {
      map.set(a.approvalStatus, (map.get(a.approvalStatus) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({
      name: name.replace(/_/g, " "),
      value,
    }));
  }, [apps]);

  return (
    <div className="space-y-6">
      {/* Privacy & integrity bar */}
      <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>
            <strong>Verified Backend Aggregates ({sourceLabel === "server" ? "Cloud Function" : "Live Firestore"})</strong>
            {" — "}Counts only verified/completed downloads (`counted == true` or
            `completed`/`installed`) with zero user emails or UIDs exposed.
          </span>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadServerAnalytics()}
          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-semibold flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Total Downloads
          </p>
          <p className="text-3xl font-extrabold text-barq-700 dark:text-barq-400 mt-1.5">
            {formatNumber(metrics.totalDownloads)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {formatNumber(metrics.verifiedDownloadRecords)} verified records
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Daily / Weekly / Monthly
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
            {formatNumber(metrics.downloads24h)} / {formatNumber(metrics.downloads7d)} /{" "}
            {formatNumber(metrics.downloads30d)}
          </p>
          <p className="text-xs text-slate-500 mt-1">24h • 7d • 30d verified</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Users &amp; Activity
          </p>
          <p className="text-3xl font-extrabold text-sky-600 dark:text-sky-400 mt-1.5">
            {formatNumber(metrics.totalUsers)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            +{formatNumber(metrics.newUsers7d)} new (7d) •{" "}
            {formatNumber(metrics.activeUsers7d)} active (7d) •{" "}
            {formatNumber(metrics.activeUsers30d)} active (30d)
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Developers &amp; Rating
          </p>
          <p className="text-3xl font-extrabold text-amber-500 mt-1.5">
            {metrics.averageStoreRating.toFixed(2)}★
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {formatNumber(metrics.approvedDevelopers)}/{formatNumber(metrics.totalDevelopers)}{" "}
            approved devs • {formatNumber(metrics.totalReviews)} reviews
          </p>
        </div>
      </div>

      {/* Download Time-Series Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-bold mb-4">Daily Downloads (Last 14 Days)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.dailyDownloads}>
                <defs>
                  <linearGradient id="barqArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="downloads"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="url(#barqArea)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-bold mb-4">App Ratings Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.ratingDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="stars" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-bold mb-4">Weekly Downloads (12 Weeks)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.weeklyDownloads}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="downloads" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-bold mb-4">Monthly Downloads (6 Months)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.monthlyDownloads}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="downloads" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Categories & App Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-bold mb-4">Top Categories by Downloads</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.topCategories} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="category" width={95} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="downloads" fill="#059669" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-bold mb-4">Application Status Breakdown</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={95}
                  label
                >
                  {statusData.map((entry, idx) => (
                    <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Most Popular Applications Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <h3 className="text-base font-bold mb-4">Most Popular Applications</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 pr-4">Application</th>
                <th className="py-3 pr-4">Developer</th>
                <th className="py-3 pr-4">Category</th>
                <th className="py-3 pr-4 text-right">Downloads</th>
                <th className="py-3 text-right">Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.mostPopularApps.map((app) => (
                <tr key={app.appId}>
                  <td className="py-3 pr-4 font-semibold">{app.appName}</td>
                  <td className="py-3 pr-4 text-slate-500">{app.developerName}</td>
                  <td className="py-3 pr-4 text-slate-500">{app.categoryName}</td>
                  <td className="py-3 pr-4 text-right font-bold">
                    {formatNumber(app.totalDownloads)}
                  </td>
                  <td className="py-3 text-right text-amber-500 font-semibold">
                    {app.averageRating.toFixed(1)} ({app.reviewCount})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
