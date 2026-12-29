import { FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
  DEFAULT_CALLABLE_OPTS,
  authAdmin,
  db,
  enforceRateLimit,
  isValidApkStoragePath,
  requireAuth,
  requireId,
  requireNotSuspended,
  requireString,
  serverNow,
  storageAdmin,
} from "./helpers";

const REPORT_REASONS = new Set([
  "malware",
  "fake_app",
  "copyright",
  "misleading",
  "suspicious_permissions",
  "broken_download",
  "inappropriate_review",
]);

function safeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
}

/**
 * Authorizes an APK download for a published app, records/updates the user's
 * download entry (deterministic per user+app+version to prevent spam), and
 * issues a short-lived v4 signed Storage URL for private Cloud Storage APKs.
 * Note: totalDownloads is incremented only once per user+app+version when the
 * download successfully finishes via confirmDownloadComplete.
 */
export const recordDownload = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    await requireNotSuspended(ctx);
    await enforceRateLimit(ctx.uid, "record_download", 30, 60_000);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const appRef = db.collection("apps").doc(appId);

    let downloadId = "";
    let signedUrl = "";
    let apkSha256 = "";
    let signingCertificateFingerprint = "";
    let storagePath = "";
    let developerId = "";
    let packageName = "";
    let versionName = "";
    let versionCode = 1;
    let minimumSdk = 24;
    let fileSize = 0;
    let alreadyCounted = false;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      if (
        app.approvalStatus !== "published" ||
        app.publicationStatus !== "published"
      ) {
        throw new HttpsError(
          "failed-precondition",
          "Downloads are only available for published applications."
        );
      }

      packageName = String(app.packageName || "");
      versionName = String(app.versionName || "1.0.0");
      versionCode = Number(app.versionCode || 1);
      minimumSdk = Number(app.minimumSdk || 24);
      fileSize = Number(app.fileSize || 0);
      apkSha256 = String(app.apkSha256 || "");
      signingCertificateFingerprint = String(
        app.signingCertificateFingerprint || ""
      );
      developerId = String(app.developerId || "");
      storagePath = String(app.apkStoragePath || "");
      signedUrl = String(app.apkDownloadUrl || "");

      downloadId = safeDocId(`${ctx.uid}_${appId}_v${versionCode}`);
      const downloadRef = db.collection("downloads").doc(downloadId);
      const existingDl = await tx.get(downloadRef);

      if (existingDl.exists) {
        const dlData = existingDl.data() || {};
        alreadyCounted = dlData.counted === true;
        tx.update(downloadRef, {
          status: "waiting",
          developerId: String(app.developerId || "").slice(0, 128),
          categoryName: String(app.categoryName || "").slice(0, 80),
          updatedAt: serverNow(),
        });
      } else {
        tx.set(downloadRef, {
          userId: ctx.uid,
          appId,
          developerId: String(app.developerId || "").slice(0, 128),
          categoryName: String(app.categoryName || "").slice(0, 80),
          appName: String(app.appName || "").slice(0, 100),
          packageName: packageName.slice(0, 150),
          appIconUrl: String(app.appIconUrl || "").slice(0, 1000),
          versionName: versionName.slice(0, 40),
          versionCode,
          fileSize,
          sha256Verified: false,
          status: "waiting",
          counted: false,
          createdAt: serverNow(),
          updatedAt: serverNow(),
        });
      }
      tx.set(
        db.collection("users").doc(ctx.uid),
        { lastActiveAt: serverNow(), updatedAt: serverNow() },
        { merge: true }
      );
    });

    const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes

    // Generate short-lived v4 signed download URL for private Storage APKs
    if (storagePath) {
      if (!isValidApkStoragePath(storagePath, developerId || undefined)) {
        throw new HttpsError(
          "failed-precondition",
          "Application APK storage path failed security validation."
        );
      }
      const bucketName = process.env.ALLOWED_APK_BUCKET || undefined;
      const bucket = bucketName
        ? storageAdmin.bucket(bucketName)
        : storageAdmin.bucket();
      const [url] = await bucket.file(storagePath).getSignedUrl({
        version: "v4",
        action: "read",
        expires: expiresAt,
      });
      signedUrl = url;
    }

    if (!signedUrl || !signedUrl.startsWith("https://")) {
      throw new HttpsError(
        "failed-precondition",
        "No secure HTTPS APK download URL is available for this application."
      );
    }

    return {
      success: true,
      downloadId,
      downloadUrl: signedUrl,
      apkSha256,
      signingCertificateFingerprint,
      packageName,
      versionName,
      versionCode,
      minimumSdk,
      fileSize,
      expiresAt,
      alreadyCounted,
    };
  }
);

/**
 * Confirms a completed download and atomically increments apps.totalDownloads
 * at most once per (userId, appId, versionCode) to prevent counter inflation.
 */
export const confirmDownloadComplete = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    await requireNotSuspended(ctx);
    await enforceRateLimit(ctx.uid, "confirm_download", 30, 60_000);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const requestedVersionCode =
      data.versionCode !== undefined ? Number(data.versionCode) : undefined;
    const sha256Verified = data.sha256Verified === true;

    const appRef = db.collection("apps").doc(appId);

    let downloadId = "";
    let incremented = false;

    await db.runTransaction(async (tx) => {
      const appSnap = await tx.get(appRef);
      if (!appSnap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = appSnap.data() || {};
      if (
        app.approvalStatus !== "published" ||
        app.publicationStatus !== "published"
      ) {
        throw new HttpsError(
          "failed-precondition",
          "Application is no longer published."
        );
      }

      const authoritativeVersionCode = Number(app.versionCode || 1);
      if (
        requestedVersionCode !== undefined &&
        (!Number.isInteger(requestedVersionCode) ||
          requestedVersionCode !== authoritativeVersionCode)
      ) {
        throw new HttpsError(
          "failed-precondition",
          "Download version does not match the currently published release."
        );
      }

      downloadId = safeDocId(`${ctx.uid}_${appId}_v${authoritativeVersionCode}`);
      const downloadRef = db.collection("downloads").doc(downloadId);
      const dlSnap = await tx.get(downloadRef);

      const alreadyCounted = dlSnap.exists && dlSnap.data()?.counted === true;
      if (!alreadyCounted) {
        tx.update(appRef, {
          totalDownloads: FieldValue.increment(1),
          updatedAt: serverNow(),
        });
        incremented = true;
      }

      if (dlSnap.exists) {
        tx.update(downloadRef, {
          status: "completed",
          sha256Verified,
          counted: true,
          developerId: String(app.developerId || "").slice(0, 128),
          categoryName: String(app.categoryName || "").slice(0, 80),
          updatedAt: serverNow(),
        });
      } else {
        tx.set(downloadRef, {
          userId: ctx.uid,
          appId,
          developerId: String(app.developerId || "").slice(0, 128),
          categoryName: String(app.categoryName || "").slice(0, 80),
          appName: String(app.appName || "").slice(0, 100),
          packageName: String(app.packageName || "").slice(0, 150),
          appIconUrl: String(app.appIconUrl || "").slice(0, 1000),
          versionName: String(app.versionName || "1.0.0").slice(0, 40),
          versionCode: authoritativeVersionCode,
          fileSize: Number(app.fileSize || 0),
          sha256Verified,
          status: "completed",
          counted: true,
          createdAt: serverNow(),
          updatedAt: serverNow(),
        });
      }
      tx.set(
        db.collection("users").doc(ctx.uid),
        { lastActiveAt: serverNow(), updatedAt: serverNow() },
        { merge: true }
      );
    });

    return { success: true, downloadId, incremented };
  }
);

/**
 * Submits or updates a user's single review per app (${appId}_${uid})
 * and atomically recalculates averageRating & reviewCount on the app document.
 */
export const submitReview = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    await requireNotSuspended(ctx);
    await enforceRateLimit(ctx.uid, "submit_review", 10, 5 * 60_000);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const rating = Number(data.rating);
    const comment = typeof data.comment === "string" ? data.comment.trim().slice(0, 1500) : "";

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new HttpsError(
        "invalid-argument",
        "Rating must be an integer between 1 and 5."
      );
    }

    const appRef = db.collection("apps").doc(appId);
    const reviewId = `${appId}_${ctx.uid}`;
    const reviewRef = db.collection("app_reviews").doc(reviewId);

    const stats = await db.runTransaction(async (tx) => {
      const appSnap = await tx.get(appRef);
      if (!appSnap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = appSnap.data() || {};
      if (app.approvalStatus !== "published") {
        throw new HttpsError(
          "failed-precondition",
          "Reviews can only be submitted for published applications."
        );
      }

      const existingReview = await tx.get(reviewRef);
      const oldCount = Number(app.reviewCount || 0);
      const oldAvg = Number(app.averageRating || 0);

      let newCount = oldCount;
      let newSum = oldAvg * oldCount;

      if (existingReview.exists && existingReview.data()?.status === "active") {
        newSum -= Number(existingReview.data()?.rating || 0);
        newSum += rating;
        tx.update(reviewRef, {
          rating,
          comment,
          updatedAt: serverNow(),
        });
      } else {
        newCount += 1;
        newSum += rating;
        tx.set(reviewRef, {
          appId,
          appName: String(app.appName || "").slice(0, 100),
          userId: ctx.uid,
          userName: ctx.displayName.slice(0, 100),
          rating,
          comment,
          status: "active",
          reportedCount: 0,
          createdAt: serverNow(),
          updatedAt: serverNow(),
        });
      }

      const newAvg =
        newCount > 0 ? Math.round((newSum / newCount) * 100) / 100 : 0;

      tx.update(appRef, {
        reviewCount: newCount,
        averageRating: Math.max(0, Math.min(5, newAvg)),
        updatedAt: serverNow(),
      });

      return { reviewCount: newCount, averageRating: newAvg };
    });

    return { success: true, reviewId, ...stats };
  }
);

/**
 * Submits a user safety/policy report against an app or review.
 */
export const reportApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    await requireNotSuspended(ctx);
    await enforceRateLimit(ctx.uid, "report_application", 10, 10 * 60_000);
    const data = (request.data || {}) as Record<string, unknown>;
    const targetType = data.targetType === "review" ? "review" : "app";
    const targetId = requireId(data.targetId, "targetId");
    const targetName = requireString(data.targetName, "targetName", 1, 120);
    const reason = requireString(data.reason, "reason", 3, 60);
    const details = requireString(data.details, "details", 3, 1500);

    if (!REPORT_REASONS.has(reason)) {
      throw new HttpsError("invalid-argument", "Invalid report reason.");
    }

    const reportRef = db.collection("app_reports").doc();
    await reportRef.set({
      targetType,
      targetId,
      targetName,
      reporterId: ctx.uid,
      reporterName: ctx.displayName.slice(0, 100),
      reason,
      details,
      status: "open",
      resolutionNote: "",
      createdAt: serverNow(),
      updatedAt: serverNow(),
    });

    return { success: true, reportId: reportRef.id, status: "open" };
  }
);

/**
 * Secure account deletion cleaning user-owned personal records and deleting Auth account.
 */
export const deleteUserAccount = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    const batch = db.batch();

    const userRef = db.collection("users").doc(ctx.uid);
    batch.delete(userRef);

    const devices = await userRef.collection("devices").limit(100).get();
    devices.forEach((doc) => batch.delete(doc.ref));

    const notifStates = await userRef.collection("notification_state").limit(200).get();
    notifStates.forEach((doc) => batch.delete(doc.ref));

    const favs = await db
      .collection("favorites")
      .where("userId", "==", ctx.uid)
      .limit(200)
      .get();
    favs.forEach((doc) => batch.delete(doc.ref));

    const dls = await db
      .collection("downloads")
      .where("userId", "==", ctx.uid)
      .limit(200)
      .get();
    dls.forEach((doc) => batch.delete(doc.ref));

    await batch.commit();
    await authAdmin.deleteUser(ctx.uid);

    return { success: true, deletedUid: ctx.uid };
  }
);
