import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
  DEFAULT_CALLABLE_OPTS,
  db,
  dispatchFcmToTopicSafe,
  dispatchFcmToUsersSafe,
  enforceRateLimit,
  isValidApkStoragePath,
  isValidPackageName,
  optionalString,
  requireAdmin,
  requireApprovedDeveloper,
  requireId,
  requireSha256,
  requireString,
  safeHttpsUrl,
  safePackageId,
  serverNow,
  writeApprovalHistory,
  writeAuditLog,
  writeNotification,
} from "./helpers";

/**
 * Creates a new draft application while atomically locking packageName in package_registry.
 */
export const createApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const { ctx, developerData } = await requireApprovedDeveloper(request);
    await enforceRateLimit(ctx.uid, "create_application", 10, 3_600_000);
    const data = (request.data || {}) as Record<string, unknown>;

    const appName = requireString(data.appName, "appName", 2, 80);
    const packageName = requireString(data.packageName, "packageName", 3, 150);
    if (!isValidPackageName(packageName)) {
      throw new HttpsError(
        "invalid-argument",
        "Package name must follow reverse-DNS format (e.g., com.studio.app)."
      );
    }

    const categoryId = requireId(data.categoryId, "categoryId");
    const categoryName = requireString(data.categoryName, "categoryName", 1, 80);
    const shortDescription = requireString(
      data.shortDescription,
      "shortDescription",
      5,
      200
    );
    const fullDescription = requireString(
      data.fullDescription,
      "fullDescription",
      10,
      4000
    );
    const versionName = requireString(data.versionName, "versionName", 1, 40);
    const versionCode = Number(data.versionCode);
    const minimumSdk = Number(data.minimumSdk || 24);
    const fileSize = Math.max(0, Number(data.fileSize || 0));
    const apkSha256 = data.apkSha256 ? requireSha256(data.apkSha256) : "";
    const apkStoragePath = optionalString(data.apkStoragePath, 500);
    if (apkStoragePath && !isValidApkStoragePath(apkStoragePath, ctx.uid)) {
      throw new HttpsError(
        "invalid-argument",
        "apkStoragePath must reference an .apk file inside your own developer storage folder."
      );
    }
    const apkDownloadUrl = safeHttpsUrl(data.apkDownloadUrl, "apkDownloadUrl");
    const rightsConfirmed = data.rightsConfirmed === true;

    if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > 2_000_000_000) {
      throw new HttpsError("invalid-argument", "Invalid versionCode.");
    }
    if (!Number.isInteger(minimumSdk) || minimumSdk < 16 || minimumSdk > 40) {
      throw new HttpsError("invalid-argument", "minimumSdk must be 16–40.");
    }
    if (!rightsConfirmed) {
      throw new HttpsError(
        "failed-precondition",
        "Ownership and distribution rights must be confirmed."
      );
    }

    const screenshots = Array.isArray(data.screenshots)
      ? data.screenshots
          .filter((s): s is string => typeof s === "string" && s.startsWith("https://"))
          .slice(0, 8)
      : [];
    const permissionsList = Array.isArray(data.permissionsList)
      ? data.permissionsList
          .filter((p): p is string => typeof p === "string")
          .slice(0, 25)
      : [];

    const pkgLockRef = db
      .collection("package_registry")
      .doc(safePackageId(packageName));
    const appRef = db.collection("apps").doc();

    await db.runTransaction(async (tx) => {
      const existingLock = await tx.get(pkgLockRef);
      if (existingLock.exists) {
        throw new HttpsError(
          "already-exists",
          `Package name '${packageName}' is already registered.`
        );
      }

      tx.set(pkgLockRef, {
        packageName,
        appId: appRef.id,
        developerId: ctx.uid,
        createdAt: serverNow(),
      });

      tx.set(appRef, {
        appName,
        packageName,
        developerId: ctx.uid,
        developerName: String(developerData.developerName || ctx.displayName).slice(0, 100),
        categoryId,
        categoryName,
        appIconUrl: safeHttpsUrl(data.appIconUrl, "appIconUrl"),
        screenshots,
        shortDescription,
        fullDescription,
        whatsNew: optionalString(data.whatsNew, 1000),
        versionName,
        versionCode,
        minimumSdk,
        apkDownloadUrl,
        apkStoragePath,
        apkSha256,
        signingCertificateFingerprint: optionalString(
          data.signingCertificateFingerprint,
          200
        ),
        fileSize,
        privacyPolicyUrl: safeHttpsUrl(
          data.privacyPolicyUrl,
          "privacyPolicyUrl"
        ),
        supportEmail: optionalString(data.supportEmail, 200),
        permissionsList,
        approvalStatus: "draft",
        publicationStatus: "unpublished",
        rejectionReason: "",
        featured: false,
        trending: false,
        recommended: false,
        rightsConfirmed: true,
        totalDownloads: 0,
        averageRating: 0,
        reviewCount: 0,
        createdAt: serverNow(),
        updatedAt: serverNow(),
      });

      await writeAuditLog(tx, {
        actorId: ctx.uid,
        actorEmail: ctx.email,
        action: "CREATE_APP",
        targetCollection: "apps",
        targetId: appRef.id,
        summary: `Created draft app ${appName} (${packageName})`,
      });
    });

    return { success: true, appId: appRef.id, approvalStatus: "draft" };
  }
);

/**
 * Transitions a draft/rejected application into the review queue.
 */
export const submitApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const { ctx } = await requireApprovedDeveloper(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const appRef = db.collection("apps").doc(appId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      if (app.developerId !== ctx.uid) {
        throw new HttpsError(
          "permission-denied",
          "You can only submit your own applications."
        );
      }
      if (!["draft", "rejected"].includes(app.approvalStatus)) {
        throw new HttpsError(
          "failed-precondition",
          `Application in status '${app.approvalStatus}' cannot be submitted.`
        );
      }
      if (!app.apkSha256 || !app.apkStoragePath) {
        throw new HttpsError(
          "failed-precondition",
          "Upload an APK with a verified SHA-256 checksum before submitting."
        );
      }

      tx.update(appRef, {
        approvalStatus: "pending",
        publicationStatus: "unpublished",
        rejectionReason: "",
        updatedAt: serverNow(),
      });

      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: ctx.uid,
        previousStatus: String(app.approvalStatus),
        newStatus: "pending",
        actorId: ctx.uid,
        actorEmail: ctx.email,
      });
    });

    return { success: true, appId, approvalStatus: "pending" };
  }
);

/**
 * Admin approves a submitted application (does not publish until publishApplication runs).
 */
export const approveApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const appRef = db.collection("apps").doc(appId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      if (app.developerId === actor.uid) {
        throw new HttpsError(
          "permission-denied",
          "Admins cannot self-approve their own applications without secondary review."
        );
      }
      if (!["pending", "scanning", "security_review"].includes(app.approvalStatus)) {
        throw new HttpsError(
          "failed-precondition",
          `Cannot approve application in status '${app.approvalStatus}'.`
        );
      }
      if (!app.apkSha256) {
        throw new HttpsError(
          "failed-precondition",
          "SHA-256 integrity hash must be recorded before approval."
        );
      }

      // Enforce real server-side security scan gate
      if (!app.latestScanId) {
        throw new HttpsError(
          "failed-precondition",
          "Run the server-side APK security scan before approving this application."
        );
      }
      const scanSnap = await tx.get(
        db.collection("security_scans").doc(String(app.latestScanId))
      );
      if (!scanSnap.exists) {
        throw new HttpsError(
          "failed-precondition",
          "Referenced security scan record was not found."
        );
      }
      const scanData = scanSnap.data() || {};
      if (scanData.passedRequiredChecks !== true) {
        throw new HttpsError(
          "failed-precondition",
          "Application failed required structural or malware security checks and cannot be approved."
        );
      }
      if (scanData.sha256 && scanData.sha256 !== app.apkSha256) {
        throw new HttpsError(
          "failed-precondition",
          "APK SHA-256 mismatch between app record and latest security scan."
        );
      }

      tx.update(appRef, {
        approvalStatus: "approved",
        changesRequested: false,
        rejectionReason: "",
        approvalDate: serverNow(),
        approvedByAdminId: actor.uid,
        approvedApkSha256: String(app.apkSha256),
        approvedVersionName: String(app.versionName || ""),
        approvedVersionCode: Number(app.versionCode || 1),
        updatedAt: serverNow(),
      });

      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: String(app.developerId || ""),
        previousStatus: String(app.approvalStatus),
        newStatus: "approved",
        reason: `Verified scan=${String(app.latestScanId)}, sha256=${String(app.apkSha256).slice(0, 12)}..., v${String(app.versionName || "")} (${Number(app.versionCode || 1)})`,
        actorId: actor.uid,
        actorEmail: actor.email,
      });

      writeNotification(tx, {
        recipientId: String(app.developerId || ""),
        type: "app_approval",
        title: `App Approved: ${String(app.appName || "")}`,
        body: "Your application passed security checks and Admin review and is ready to publish.",
        relatedAppId: appId,
        targetAudience: "selected_developers",
        senderId: actor.uid,
      });

      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "APPROVE_APP",
        targetCollection: "apps",
        targetId: appId,
        summary: `Approved ${String(app.appName || appId)} v${String(app.versionName || "")} (sha256=${String(app.apkSha256).slice(0, 12)}...)`,
      });
    });

    const appSnap = await appRef.get();
    const approvedData = appSnap.data() || {};
    if (approvedData.developerId) {
      await dispatchFcmToUsersSafe({
        userIds: [String(approvedData.developerId)],
        type: "app_approval",
        title: `App Approved: ${String(approvedData.appName || "")}`,
        body: "Your application passed security checks and Admin review and is ready to publish.",
        relatedAppId: appId,
      });
    }

    return { success: true, appId, approvalStatus: "approved" };
  }
);

/**
 * Admin requests revisions from developer before approval (distinct from permanent rejection).
 */
export const requestAppChanges = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const reason = requireString(data.reason, "reason", 3, 500);
    const appRef = db.collection("apps").doc(appId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      tx.update(appRef, {
        approvalStatus: "rejected",
        publicationStatus: "unpublished",
        changesRequested: true,
        rejectionReason: reason,
        updatedAt: serverNow(),
      });

      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: String(app.developerId || ""),
        previousStatus: String(app.approvalStatus),
        newStatus: "changes_requested",
        reason,
        actorId: actor.uid,
        actorEmail: actor.email,
      });

      writeNotification(tx, {
        recipientId: String(app.developerId || ""),
        type: "app_rejection",
        title: `Changes Requested: ${String(app.appName || "")}`,
        body: `Reviewer requested revisions before approval: ${reason}`,
        relatedAppId: appId,
        targetAudience: "selected_developers",
        senderId: actor.uid,
      });

      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "REQUEST_APP_CHANGES",
        targetCollection: "apps",
        targetId: appId,
        summary: `Requested changes for ${String(app.appName || appId)}: ${reason}`,
      });
    });

    return { success: true, appId, approvalStatus: "rejected", changesRequested: true };
  }
);

/**
 * Admin rejects a submitted application with a required reason.
 */
export const rejectApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const reason = requireString(data.reason, "reason", 3, 500);
    const appRef = db.collection("apps").doc(appId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      tx.update(appRef, {
        approvalStatus: "rejected",
        publicationStatus: "unpublished",
        changesRequested: false,
        rejectionReason: reason,
        updatedAt: serverNow(),
      });

      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: String(app.developerId || ""),
        previousStatus: String(app.approvalStatus),
        newStatus: "rejected",
        reason,
        actorId: actor.uid,
        actorEmail: actor.email,
      });

      writeNotification(tx, {
        recipientId: String(app.developerId || ""),
        type: "app_rejection",
        title: `App Rejected: ${String(app.appName || "")}`,
        body: `Your submission was rejected: ${reason}`,
        relatedAppId: appId,
        targetAudience: "selected_developers",
        senderId: actor.uid,
      });

      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "REJECT_APP",
        targetCollection: "apps",
        targetId: appId,
        summary: `Rejected ${String(app.appName || appId)}: ${reason}`,
      });
    });

    const rejectedSnap = await appRef.get();
    const rejectedData = rejectedSnap.data() || {};
    if (rejectedData.developerId) {
      await dispatchFcmToUsersSafe({
        userIds: [String(rejectedData.developerId)],
        type: "app_rejection",
        title: `App Rejected: ${String(rejectedData.appName || "")}`,
        body: `Your submission was rejected: ${reason}`,
        relatedAppId: appId,
      });
    }

    return { success: true, appId, approvalStatus: "rejected" };
  }
);

/**
 * Trusted backend-only publication of an approved application.
 * Verifies approvedApkSha256 matches current apkSha256 to prevent post-approval binary swaps.
 */
export const publishApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const appRef = db.collection("apps").doc(appId);

    let publishedIsUpdate = false;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      if (app.approvalStatus !== "approved") {
        throw new HttpsError(
          "failed-precondition",
          "Only approved applications can be published."
        );
      }
      if (
        app.approvedApkSha256 &&
        app.apkSha256 !== app.approvedApkSha256
      ) {
        throw new HttpsError(
          "failed-precondition",
          "APK hash changed after approval. Re-scan and re-approve before publishing."
        );
      }

      tx.update(appRef, {
        approvalStatus: "published",
        publicationStatus: "published",
        publishedAt: serverNow(),
        publishedByAdminId: actor.uid,
        updatedAt: serverNow(),
      });

      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: String(app.developerId || ""),
        previousStatus: String(app.approvalStatus),
        newStatus: "published",
        reason: `Published v${String(app.versionName || "")} (sha256=${String(app.apkSha256 || "").slice(0, 12)}...)`,
        actorId: actor.uid,
        actorEmail: actor.email,
      });

      publishedIsUpdate = Boolean(app.publishedAt) && Number(app.versionCode || 1) > 1;
      const notifType = publishedIsUpdate ? "app_update" : "new_app";
      const notifTitle = publishedIsUpdate
        ? `Update Available: ${String(app.appName || "")} v${String(app.versionName || "")}`
        : `New on Barq: ${String(app.appName || "")}`;
      const notifBody = publishedIsUpdate
        ? String(app.whatsNew || "A new verified version is ready to download.")
        : String(app.shortDescription || "Check out the latest verified app!");

      writeNotification(tx, {
        recipientId: "all_users",
        type: notifType,
        title: notifTitle,
        body: notifBody,
        relatedAppId: appId,
        targetAudience: "all_users",
        senderId: actor.uid,
      });

      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "PUBLISH_APP",
        targetCollection: "apps",
        targetId: appId,
        summary: `Published ${String(app.appName || appId)} v${String(app.versionName || "")} (sha256=${String(app.apkSha256 || "").slice(0, 12)}...)`,
      });
    });

    const pubSnap = await appRef.get();
    const pubData = pubSnap.data() || {};
    await dispatchFcmToTopicSafe({
      topic: publishedIsUpdate ? "barq_app_updates" : "barq_new_apps",
      type: publishedIsUpdate ? "app_update" : "new_app",
      title: publishedIsUpdate
        ? `Update Available: ${String(pubData.appName || "")} v${String(pubData.versionName || "")}`
        : `New on Barq: ${String(pubData.appName || "")}`,
      body: publishedIsUpdate
        ? String(pubData.whatsNew || "A new verified version is ready to download.")
        : String(pubData.shortDescription || "Check out the latest verified app!"),
      relatedAppId: appId,
    });

    return { success: true, appId, approvalStatus: "published" };
  }
);

/**
 * Approved developer uploads a newer release version with strict monotonic versionCode.
 */
export const uploadNewVersion = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const { ctx } = await requireApprovedDeveloper(request);
    await enforceRateLimit(ctx.uid, "upload_new_version", 20, 3_600_000);
    const data = (request.data || {}) as Record<string, unknown>;

    const appId = requireId(data.appId, "appId");
    const versionName = requireString(data.versionName, "versionName", 1, 40);
    const versionCode = Number(data.versionCode);
    const minimumSdk = Number(data.minimumSdk || 24);
    const fileSize = Math.max(0, Number(data.fileSize || 0));
    const apkSha256 = requireSha256(data.apkSha256);
    const apkStoragePath = requireString(
      data.apkStoragePath,
      "apkStoragePath",
      5,
      500
    );
    if (!isValidApkStoragePath(apkStoragePath, ctx.uid)) {
      throw new HttpsError(
        "invalid-argument",
        "apkStoragePath must reference an .apk file inside your own developer storage folder."
      );
    }
    const apkDownloadUrl = safeHttpsUrl(data.apkDownloadUrl, "apkDownloadUrl");
    const whatsNew = optionalString(data.whatsNew, 1000);
    const signingCert = optionalString(data.signingCertificateFingerprint, 200);

    if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > 2_000_000_000) {
      throw new HttpsError("invalid-argument", "Invalid versionCode.");
    }
    if (!Number.isInteger(minimumSdk) || minimumSdk < 16 || minimumSdk > 40) {
      throw new HttpsError("invalid-argument", "minimumSdk must be 16–40.");
    }

    const appRef = db.collection("apps").doc(appId);
    const versionRef = db.collection("app_versions").doc();

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      if (app.developerId !== ctx.uid) {
        throw new HttpsError(
          "permission-denied",
          "You can only upload versions for your own applications."
        );
      }
      if (app.approvalStatus === "suspended") {
        throw new HttpsError(
          "permission-denied",
          "Suspended applications cannot receive new versions."
        );
      }

      const currentCode = Number(app.versionCode || 0);
      if (versionCode <= currentCode) {
        throw new HttpsError(
          "failed-precondition",
          `New versionCode (${versionCode}) must be strictly greater than current versionCode (${currentCode}).`
        );
      }

      if (
        app.signingCertificateFingerprint &&
        signingCert &&
        app.signingCertificateFingerprint !== signingCert
      ) {
        throw new HttpsError(
          "failed-precondition",
          "Signing certificate fingerprint does not match the existing application."
        );
      }

      tx.set(versionRef, {
        appId,
        developerId: ctx.uid,
        packageName: String(app.packageName),
        versionName,
        versionCode,
        minimumSdk,
        whatsNew,
        apkDownloadUrl,
        apkStoragePath,
        apkSha256,
        signingCertificateFingerprint:
          signingCert || String(app.signingCertificateFingerprint || ""),
        fileSize,
        approvalStatus: "pending",
        rejectionReason: "",
        createdAt: serverNow(),
        updatedAt: serverNow(),
      });

      tx.update(appRef, {
        versionName,
        versionCode,
        minimumSdk,
        whatsNew,
        apkDownloadUrl,
        apkStoragePath,
        apkSha256,
        fileSize,
        approvalStatus: "pending",
        publicationStatus: "unpublished",
        updatedAt: serverNow(),
      });

      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: ctx.uid,
        previousStatus: String(app.approvalStatus),
        newStatus: "pending",
        reason: `Uploaded version ${versionName} (${versionCode})`,
        actorId: ctx.uid,
        actorEmail: ctx.email,
      });
    });

    return {
      success: true,
      appId,
      versionId: versionRef.id,
      versionCode,
      approvalStatus: "pending",
    };
  }
);

/**
 * Admin suspends an application, immediately removing it from public store listings.
 */
export const suspendApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const reason = requireString(data.reason, "reason", 3, 500);
    const appRef = db.collection("apps").doc(appId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      tx.update(appRef, {
        approvalStatus: "suspended",
        publicationStatus: "suspended",
        featured: false,
        trending: false,
        rejectionReason: reason,
        updatedAt: serverNow(),
      });

      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: String(app.developerId || ""),
        previousStatus: String(app.approvalStatus),
        newStatus: "suspended",
        reason,
        actorId: actor.uid,
        actorEmail: actor.email,
      });

      writeNotification(tx, {
        recipientId: String(app.developerId || ""),
        type: "security_alert",
        title: `App Suspended: ${String(app.appName || "")}`,
        body: `Your application has been suspended: ${reason}`,
        relatedAppId: appId,
        senderId: actor.uid,
      });

      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "SUSPEND_APP",
        targetCollection: "apps",
        targetId: appId,
        summary: `Suspended ${String(app.appName || appId)}: ${reason}`,
      });
    });

    return { success: true, appId, approvalStatus: "suspended" };
  }
);
