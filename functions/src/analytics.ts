import { onCall } from "firebase-functions/v2/https";
import {
  DEFAULT_CALLABLE_OPTS,
  db,
  requireAdmin,
  requireAuth,
} from "./helpers";

function toMillis(value: unknown): number | null {
  if (!value) return null;
  if (typeof (value as { toMillis?: () => number }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  return null;
}

function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function weekKey(ms: number): string {
  const d = new Date(ms);
  // Start of UTC week (Monday)
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function monthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function buildDownloadBuckets(
  downloads: Array<{ createdAtMs: number; counted: boolean; status: string }>,
  nowMs: number
) {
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

  for (const dl of downloads) {
    // Count only verified/counted or completed/installed records to prevent fake inflation
    const valid =
      dl.counted === true ||
      dl.status === "completed" ||
      dl.status === "installed";
    if (!valid || !dl.createdAtMs) continue;

    const age = nowMs - dl.createdAtMs;
    if (age <= 86_400_000) downloads24h += 1;
    if (age <= 7 * 86_400_000) downloads7d += 1;
    if (age <= 30 * 86_400_000) downloads30d += 1;

    const dk = dayKey(dl.createdAtMs);
    if (dailyMap.has(dk)) dailyMap.set(dk, (dailyMap.get(dk) || 0) + 1);
    const wk = weekKey(dl.createdAtMs);
    if (weeklyMap.has(wk)) weeklyMap.set(wk, (weeklyMap.get(wk) || 0) + 1);
    const mk = monthKey(dl.createdAtMs);
    if (monthlyMap.has(mk)) monthlyMap.set(mk, (monthlyMap.get(mk) || 0) + 1);
  }

  return {
    downloads24h,
    downloads7d,
    downloads30d,
    dailyDownloads: Array.from(dailyMap.entries()).map(([date, downloads]) => ({
      date,
      downloads,
    })),
    weeklyDownloads: Array.from(weeklyMap.entries()).map(([week, downloads]) => ({
      week,
      downloads,
    })),
    monthlyDownloads: Array.from(monthlyMap.entries()).map(([month, downloads]) => ({
      month,
      downloads,
    })),
  };
}

/**
 * Admin-only server-computed marketplace analytics dashboard.
 * Returns strictly aggregated, PII-free statistics from real Firestore documents.
 */
export const getAdminAnalytics = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    await requireAdmin(request);
    const nowMs = Date.now();
    const day7Ms = 7 * 86_400_000;
    const day30Ms = 30 * 86_400_000;

    const [appsSnap, usersSnap, devsSnap, downloadsSnap, reviewsSnap] =
      await Promise.all([
        db.collection("apps").get(),
        db.collection("users").get(),
        db.collection("developers").get(),
        db.collection("downloads").limit(5000).get(),
        db.collection("app_reviews").where("status", "==", "active").limit(5000).get(),
      ]);

    const apps = appsSnap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) })) as Array<
      Record<string, unknown> & { id: string }
    >;

    const totalDownloadsFromApps = apps.reduce(
      (sum, a) => sum + Number(a.totalDownloads || 0),
      0
    );

    const downloadRows = downloadsSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        userId: String(data.userId || ""),
        counted: data.counted === true,
        status: String(data.status || ""),
        createdAtMs: toMillis(data.updatedAt) || toMillis(data.createdAt) || 0,
      };
    });

    const buckets = buildDownloadBuckets(downloadRows, nowMs);

    // User metrics (PII-free counts only — never returns emails or UIDs)
    let newUsers7d = 0;
    let newUsers30d = 0;
    const activeUserSet7d = new Set<string>();
    const activeUserSet30d = new Set<string>();

    usersSnap.docs.forEach((doc) => {
      const data = doc.data() || {};
      const createdMs = toMillis(data.createdAt);
      const lastActiveMs = toMillis(data.lastActiveAt) || toMillis(data.updatedAt);
      if (createdMs && nowMs - createdMs <= day7Ms) newUsers7d += 1;
      if (createdMs && nowMs - createdMs <= day30Ms) newUsers30d += 1;
      if (lastActiveMs && nowMs - lastActiveMs <= day7Ms) activeUserSet7d.add(doc.id);
      if (lastActiveMs && nowMs - lastActiveMs <= day30Ms) activeUserSet30d.add(doc.id);
    });

    for (const dl of downloadRows) {
      if (!dl.userId || !dl.createdAtMs) continue;
      if (nowMs - dl.createdAtMs <= day7Ms) activeUserSet7d.add(dl.userId);
      if (nowMs - dl.createdAtMs <= day30Ms) activeUserSet30d.add(dl.userId);
    }

    const approvedDevelopers = devsSnap.docs.filter((d) => {
      const data = d.data() || {};
      return (data.status || data.accountStatus) === "approved";
    }).length;

    // Top categories (downloads & app count)
    const categoryStats = new Map<string, { category: string; downloads: number; appCount: number }>();
    for (const app of apps) {
      const name = String(app.categoryName || "Other");
      const entry = categoryStats.get(name) || { category: name, downloads: 0, appCount: 0 };
      entry.downloads += Number(app.totalDownloads || 0);
      entry.appCount += 1;
      categoryStats.set(name, entry);
    }

    // Most popular applications (PII-free public store fields)
    const mostPopularApps = [...apps]
      .sort((a, b) => Number(b.totalDownloads || 0) - Number(a.totalDownloads || 0))
      .slice(0, 10)
      .map((a) => ({
        appId: a.id,
        appName: String(a.appName || ""),
        developerName: String(a.developerName || ""),
        categoryName: String(a.categoryName || ""),
        totalDownloads: Number(a.totalDownloads || 0),
        averageRating: Number(a.averageRating || 0),
        reviewCount: Number(a.reviewCount || 0),
        approvalStatus: String(a.approvalStatus || ""),
      }));

    // Ratings distribution from real active reviews
    const ratingDist = [1, 2, 3, 4, 5].map((stars) => ({
      stars: `${stars}★`,
      count: 0,
    }));
    let ratingSum = 0;
    let ratingTotal = 0;
    reviewsSnap.docs.forEach((doc) => {
      const r = Number(doc.data()?.rating || 0);
      if (r >= 1 && r <= 5) {
        ratingDist[Math.round(r) - 1].count += 1;
        ratingSum += r;
        ratingTotal += 1;
      }
    });

    const verifiedDownloadsCount = downloadRows.filter(
      (d) => d.counted || d.status === "completed" || d.status === "installed"
    ).length;

    return {
      generatedAt: nowMs,
      totalDownloads: totalDownloadsFromApps,
      verifiedDownloadRecords: verifiedDownloadsCount,
      ...buckets,
      totalUsers: usersSnap.size,
      newUsers7d,
      newUsers30d,
      activeUsers7d: activeUserSet7d.size,
      activeUsers30d: activeUserSet30d.size,
      totalDevelopers: devsSnap.size,
      approvedDevelopers,
      totalApplications: apps.length,
      publishedApplications: apps.filter((a) => a.approvalStatus === "published").length,
      averageStoreRating:
        ratingTotal > 0 ? Math.round((ratingSum / ratingTotal) * 100) / 100 : 0,
      totalReviews: ratingTotal,
      ratingDistribution: ratingDist,
      topCategories: Array.from(categoryStats.values())
        .sort((a, b) => b.downloads - a.downloads)
        .slice(0, 10),
      mostPopularApps,
    };
  }
);

/**
 * Developer-scoped analytics callable.
 * Strictly isolated to apps owned by the authenticated developer (request.auth.uid).
 * Never exposes other developers' stats or any end-user personal information.
 */
export const getDeveloperAnalytics = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    const nowMs = Date.now();

    const appsSnap = await db
      .collection("apps")
      .where("developerId", "==", ctx.uid)
      .get();

    const ownedApps = appsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() || {}),
    })) as Array<Record<string, unknown> & { id: string }>;

    const ownedAppIds = new Set(ownedApps.map((a) => a.id));

    // Fetch downloads strictly belonging to this developer's apps
    const downloadRows: Array<{ createdAtMs: number; counted: boolean; status: string }> = [];
    const appIdArray = Array.from(ownedAppIds);
    for (let i = 0; i < appIdArray.length; i += 30) {
      const chunk = appIdArray.slice(i, i + 30);
      if (chunk.length === 0) break;
      const snap = await db
        .collection("downloads")
        .where("appId", "in", chunk)
        .limit(2000)
        .get();
      snap.docs.forEach((doc) => {
        const data = doc.data() || {};
        downloadRows.push({
          counted: data.counted === true,
          status: String(data.status || ""),
          createdAtMs: toMillis(data.updatedAt) || toMillis(data.createdAt) || 0,
        });
      });
    }

    const buckets = buildDownloadBuckets(downloadRows, nowMs);

    const totalDownloads = ownedApps.reduce(
      (s, a) => s + Number(a.totalDownloads || 0),
      0
    );
    const totalReviews = ownedApps.reduce(
      (s, a) => s + Number(a.reviewCount || 0),
      0
    );
    const ratedApps = ownedApps.filter((a) => Number(a.reviewCount || 0) > 0);
    const averageRating =
      ratedApps.length > 0
        ? Math.round(
            (ratedApps.reduce((s, a) => s + Number(a.averageRating || 0), 0) /
              ratedApps.length) *
              100
          ) / 100
        : 0;

    return {
      generatedAt: nowMs,
      developerId: ctx.uid,
      totalApps: ownedApps.length,
      publishedApps: ownedApps.filter((a) => a.approvalStatus === "published").length,
      totalDownloads,
      totalReviews,
      averageRating,
      ...buckets,
      apps: ownedApps.map((a) => ({
        appId: a.id,
        appName: String(a.appName || ""),
        categoryName: String(a.categoryName || ""),
        approvalStatus: String(a.approvalStatus || ""),
        versionName: String(a.versionName || ""),
        totalDownloads: Number(a.totalDownloads || 0),
        averageRating: Number(a.averageRating || 0),
        reviewCount: Number(a.reviewCount || 0),
      })),
    };
  }
);
