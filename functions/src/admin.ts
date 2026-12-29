import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
  DEFAULT_CALLABLE_OPTS,
  authAdmin,
  db,
  dispatchFcmToTopicSafe,
  optionalString,
  requireAdmin,
  requireId,
  requireString,
  requireSuperAdmin,
  safeHttpsUrl,
  serverNow,
  writeApprovalHistory,
  writeAuditLog,
  writeNotification,
} from "./helpers";

/**
 * Unpublishes a live application while preserving its approved status.
 */
export const unpublishApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const reason = optionalString(data.reason, 500) || "Unpublished by admin";
    const appRef = db.collection("apps").doc(appId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      tx.update(appRef, {
        approvalStatus: "approved",
        publicationStatus: "unpublished",
        featured: false,
        trending: false,
        updatedAt: serverNow(),
      });
      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: String(app.developerId || ""),
        previousStatus: String(app.approvalStatus || ""),
        newStatus: "approved",
        reason,
        actorId: actor.uid,
        actorEmail: actor.email,
      });
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "UNPUBLISH_APP",
        targetCollection: "apps",
        targetId: appId,
        summary: `Unpublished ${String(app.appName || appId)}: ${reason}`,
      });
    });

    return { success: true, appId, publicationStatus: "unpublished" };
  }
);

/**
 * Restores a suspended or rejected application back into approved/unpublished state.
 */
export const restoreApplication = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const targetStatus =
      data.targetStatus === "published" ? "published" : "approved";
    const reason = optionalString(data.reason, 500) || "Restored by admin";
    const appRef = db.collection("apps").doc(appId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      tx.update(appRef, {
        approvalStatus: targetStatus,
        publicationStatus:
          targetStatus === "published" ? "published" : "unpublished",
        rejectionReason: "",
        ...(targetStatus === "published" ? { publishedAt: serverNow() } : {}),
        updatedAt: serverNow(),
      });
      writeApprovalHistory(tx, {
        appId,
        appName: String(app.appName || ""),
        developerId: String(app.developerId || ""),
        previousStatus: String(app.approvalStatus || ""),
        newStatus: targetStatus,
        reason,
        actorId: actor.uid,
        actorEmail: actor.email,
      });
      writeNotification(tx, {
        recipientId: String(app.developerId || ""),
        type: "approval",
        title: `App Restored: ${String(app.appName || "")}`,
        body: `Your application has been restored by an administrator (${targetStatus}).`,
        relatedAppId: appId,
        senderId: actor.uid,
      });
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "RESTORE_APP",
        targetCollection: "apps",
        targetId: appId,
        summary: `Restored ${String(app.appName || appId)} to ${targetStatus}`,
      });
    });

    return { success: true, appId, approvalStatus: targetStatus };
  }
);

/**
 * Updates application metadata and merchandising flags (featured, trending, recommended).
 */
export const updateAppMetadata = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");
    const appRef = db.collection("apps").doc(appId);

    const updates: Record<string, unknown> = { updatedAt: serverNow() };
    if (typeof data.appName === "string") {
      updates.appName = requireString(data.appName, "appName", 2, 80);
    }
    if (typeof data.shortDescription === "string") {
      updates.shortDescription = requireString(
        data.shortDescription,
        "shortDescription",
        5,
        200
      );
    }
    if (typeof data.fullDescription === "string") {
      updates.fullDescription = requireString(
        data.fullDescription,
        "fullDescription",
        10,
        4000
      );
    }
    if (typeof data.whatsNew === "string") {
      updates.whatsNew = optionalString(data.whatsNew, 1000);
    }
    if (typeof data.categoryId === "string" && data.categoryId.trim()) {
      updates.categoryId = requireId(data.categoryId, "categoryId");
    }
    if (typeof data.categoryName === "string" && data.categoryName.trim()) {
      updates.categoryName = requireString(
        data.categoryName,
        "categoryName",
        1,
        80
      );
    }
    if (typeof data.privacyPolicyUrl === "string") {
      updates.privacyPolicyUrl = safeHttpsUrl(
        data.privacyPolicyUrl,
        "privacyPolicyUrl"
      );
    }
    if (typeof data.supportEmail === "string") {
      updates.supportEmail = optionalString(data.supportEmail, 200);
    }
    if (typeof data.featured === "boolean") updates.featured = data.featured;
    if (typeof data.trending === "boolean") updates.trending = data.trending;
    if (typeof data.recommended === "boolean") {
      updates.recommended = data.recommended;
    }

    let newlyFeaturedAppName = "";
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Application not found.");
      }
      const app = snap.data() || {};
      tx.update(appRef, updates);
      if (data.featured === true && app.featured !== true && app.approvalStatus === "published") {
        newlyFeaturedAppName = String(app.appName || appId);
        writeNotification(tx, {
          recipientId: "all_users",
          type: "featured_app",
          title: `Featured App: ${newlyFeaturedAppName}`,
          body: String(app.shortDescription || "Discover today's featured verified app on Barq."),
          relatedAppId: appId,
          targetAudience: "all_users",
          senderId: actor.uid,
        });
      }
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "UPDATE_APP_METADATA",
        targetCollection: "apps",
        targetId: appId,
        summary: `Updated metadata/flags for ${String(app.appName || appId)}`,
      });
    });

    if (newlyFeaturedAppName) {
      await dispatchFcmToTopicSafe({
        topic: "barq_featured_apps",
        type: "featured_app",
        title: `Featured App: ${newlyFeaturedAppName}`,
        body: "Discover today's featured verified app on Barq.",
        relatedAppId: appId,
      });
    }

    return { success: true, appId };
  }
);

/**
 * Reactivates a suspended or rejected developer account.
 */
export const reactivateDeveloper = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const developerId = requireId(data.developerId, "developerId");
    const devRef = db.collection("developers").doc(developerId);
    const userRef = db.collection("users").doc(developerId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(devRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Developer profile not found.");
      }
      tx.update(devRef, {
        status: "approved",
        accountStatus: "approved",
        rejectionReason: "",
        updatedAt: serverNow(),
      });
      tx.set(
        userRef,
        { role: "developer", updatedAt: serverNow() },
        { merge: true }
      );
      writeNotification(tx, {
        recipientId: developerId,
        type: "approval",
        title: "Developer Account Reactivated",
        body: "Your Barq App Store developer account has been reactivated.",
        senderId: actor.uid,
      });
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "REACTIVATE_DEVELOPER",
        targetCollection: "developers",
        targetId: developerId,
        summary: `Reactivated developer ${developerId}`,
      });
    });

    const targetAdmin = await db.collection("admin_users").doc(developerId).get();
    if (!targetAdmin.exists) {
      await authAdmin.setCustomUserClaims(developerId, { role: "developer" });
    }

    return { success: true, developerId, accountStatus: "approved" };
  }
);

/**
 * Suspends or reactivates an end-user account (syncs Firebase Auth disabled state).
 */
export const setUserAccountStatus = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const userId = requireId(data.userId, "userId");
    const status = data.accountStatus === "suspended" ? "suspended" : "active";
    const reason = optionalString(data.reason, 500);

    if (userId === actor.uid && status === "suspended") {
      throw new HttpsError(
        "failed-precondition",
        "You cannot suspend your own administrator account."
      );
    }

    const userRef = db.collection("users").doc(userId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "User profile not found.");
      }
      tx.update(userRef, {
        accountStatus: status,
        updatedAt: serverNow(),
      });
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: status === "suspended" ? "SUSPEND_USER" : "REACTIVATE_USER",
        targetCollection: "users",
        targetId: userId,
        summary: `${status === "suspended" ? "Suspended" : "Reactivated"} user ${userId}${reason ? `: ${reason}` : ""}`,
      });
    });

    try {
      await authAdmin.updateUser(userId, { disabled: status === "suspended" });
    } catch (err) {
      console.warn("Auth disabled sync skipped:", err);
    }

    return { success: true, userId, accountStatus: status };
  }
);

/**
 * Creates or updates a store category.
 */
export const upsertCategory = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const categoryId = data.categoryId
      ? requireId(data.categoryId, "categoryId")
      : db.collection("categories").doc().id;
    const nameEn = requireString(data.nameEn, "nameEn", 1, 80);
    const nameUr = requireString(data.nameUr, "nameUr", 1, 80);
    const iconKey = requireString(data.iconKey || "apps", "iconKey", 1, 40);
    const bannerUrl = safeHttpsUrl(data.bannerUrl, "bannerUrl");
    const sortOrder = Math.max(0, Math.min(1000, Number(data.sortOrder || 0)));
    const active = data.active !== false;

    const ref = db.collection("categories").doc(categoryId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const basePayload = {
        nameEn,
        nameUr,
        iconKey,
        bannerUrl,
        sortOrder: Math.round(sortOrder),
        active,
        updatedAt: serverNow(),
      };
      if (snap.exists) {
        tx.update(ref, basePayload);
      } else {
        tx.set(ref, { ...basePayload, createdAt: serverNow() });
      }
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: snap.exists ? "UPDATE_CATEGORY" : "CREATE_CATEGORY",
        targetCollection: "categories",
        targetId: categoryId,
        summary: `${snap.exists ? "Updated" : "Created"} category '${nameEn}'`,
      });
    });

    return { success: true, categoryId };
  }
);

/**
 * Deletes a store category.
 */
export const deleteCategory = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const categoryId = requireId(data.categoryId, "categoryId");
    const ref = db.collection("categories").doc(categoryId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Category not found.");
      }
      tx.delete(ref);
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "DELETE_CATEGORY",
        targetCollection: "categories",
        targetId: categoryId,
        summary: `Deleted category '${String(snap.data()?.nameEn || categoryId)}'`,
      });
    });

    return { success: true, categoryId };
  }
);

/**
 * Creates or updates a promotional banner with optional scheduling and destination URL.
 */
export const upsertBanner = onCall(DEFAULT_CALLABLE_OPTS, async (request) => {
  const actor = await requireAdmin(request);
  const data = (request.data || {}) as Record<string, unknown>;
  const bannerId = data.bannerId
    ? requireId(data.bannerId, "bannerId")
    : db.collection("banners").doc().id;
  const titleEn = requireString(data.titleEn, "titleEn", 1, 120);
  const titleUr = requireString(data.titleUr, "titleUr", 1, 120);
  const subtitleEn = optionalString(data.subtitleEn, 200);
  const subtitleUr = optionalString(data.subtitleUr, 200);
  const imageUrl = safeHttpsUrl(data.imageUrl, "imageUrl");
  const artworkKey = requireString(
    data.artworkKey || "featured",
    "artworkKey",
    1,
    40
  );
  const destinationType =
    data.destinationType === "app" ||
    data.destinationType === "category" ||
    data.destinationType === "url"
      ? data.destinationType
      : "none";
  const destinationId = optionalString(data.destinationId, 500);
  if (destinationType === "url" && destinationId) {
    safeHttpsUrl(destinationId, "destinationUrl");
  }
  const sortOrder = Math.max(0, Math.min(500, Number(data.sortOrder || 0)));
  const active = data.active !== false;
  const startsAt = optionalString(data.startsAt, 40);
  const endsAt = optionalString(data.endsAt, 40);

  const ref = db.collection("banners").doc(bannerId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const payload: Record<string, unknown> = {
      titleEn,
      titleUr,
      subtitleEn,
      subtitleUr,
      imageUrl,
      artworkKey,
      destinationType: destinationType === "url" ? "none" : destinationType,
      destinationId,
      sortOrder: Math.round(sortOrder),
      active,
      updatedAt: serverNow(),
    };
    if (startsAt) payload.startsAt = startsAt;
    if (endsAt) payload.endsAt = endsAt;
    if (snap.exists) {
      tx.update(ref, payload);
    } else {
      tx.set(ref, { ...payload, createdAt: serverNow() });
    }
    await writeAuditLog(tx, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: snap.exists ? "UPDATE_BANNER" : "CREATE_BANNER",
      targetCollection: "banners",
      targetId: bannerId,
      summary: `${snap.exists ? "Updated" : "Created"} banner '${titleEn}'`,
    });
  });

  return { success: true, bannerId };
});

/**
 * Deletes a promotional banner.
 */
export const deleteBanner = onCall(DEFAULT_CALLABLE_OPTS, async (request) => {
  const actor = await requireAdmin(request);
  const data = (request.data || {}) as Record<string, unknown>;
  const bannerId = requireId(data.bannerId, "bannerId");
  const ref = db.collection("banners").doc(bannerId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new HttpsError("not-found", "Banner not found.");
    }
    tx.delete(ref);
    await writeAuditLog(tx, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: "DELETE_BANNER",
      targetCollection: "banners",
      targetId: bannerId,
      summary: `Deleted banner '${String(snap.data()?.titleEn || bannerId)}'`,
    });
  });

  return { success: true, bannerId };
});

/**
 * Moderates a review (active, hidden, removed) and recalculates app rating atomically.
 */
export const moderateReview = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const reviewId = requireId(data.reviewId, "reviewId");
    const newStatus =
      data.status === "hidden" || data.status === "removed"
        ? data.status
        : "active";

    const reviewRef = db.collection("app_reviews").doc(reviewId);
    await db.runTransaction(async (tx) => {
      const reviewSnap = await tx.get(reviewRef);
      if (!reviewSnap.exists) {
        throw new HttpsError("not-found", "Review not found.");
      }
      const review = reviewSnap.data() || {};
      const oldStatus = String(review.status || "active");
      const appId = String(review.appId || "");
      const rating = Number(review.rating || 0);

      tx.update(reviewRef, {
        status: newStatus,
        updatedAt: serverNow(),
      });

      if (appId && oldStatus !== newStatus) {
        const appRef = db.collection("apps").doc(appId);
        const appSnap = await tx.get(appRef);
        if (appSnap.exists) {
          const app = appSnap.data() || {};
          let count = Number(app.reviewCount || 0);
          let sum = Number(app.averageRating || 0) * count;
          if (oldStatus === "active" && newStatus !== "active") {
            count = Math.max(0, count - 1);
            sum = Math.max(0, sum - rating);
          } else if (oldStatus !== "active" && newStatus === "active") {
            count += 1;
            sum += rating;
          }
          const avg = count > 0 ? Math.round((sum / count) * 100) / 100 : 0;
          tx.update(appRef, {
            reviewCount: count,
            averageRating: Math.max(0, Math.min(5, avg)),
            updatedAt: serverNow(),
          });
        }
      }

      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "MODERATE_REVIEW",
        targetCollection: "app_reviews",
        targetId: reviewId,
        summary: `Set review ${reviewId} status from '${oldStatus}' to '${newStatus}'`,
      });
    });

    return { success: true, reviewId, status: newStatus };
  }
);

/**
 * Updates moderation status and resolution note on an app or review report.
 */
export const resolveReport = onCall(DEFAULT_CALLABLE_OPTS, async (request) => {
  const actor = await requireAdmin(request);
  const data = (request.data || {}) as Record<string, unknown>;
  const reportId = requireId(data.reportId, "reportId");
  const status =
    data.status === "investigating" ||
    data.status === "resolved" ||
    data.status === "dismissed"
      ? data.status
      : "open";
  const resolutionNote = optionalString(data.resolutionNote, 500);

  const reportRef = db.collection("app_reports").doc(reportId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(reportRef);
    if (!snap.exists) {
      throw new HttpsError("not-found", "Report not found.");
    }
    tx.update(reportRef, {
      status,
      resolutionNote,
      updatedAt: serverNow(),
    });
    await writeAuditLog(tx, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: "RESOLVE_REPORT",
      targetCollection: "app_reports",
      targetId: reportId,
      summary: `Marked report ${reportId} as '${status}'`,
    });
  });

  return { success: true, reportId, status };
});

/**
 * Updates global Barq App Store system settings (branding, maintenance mode, legal URLs).
 */
export const updateSystemSettings = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;

    const payload = {
      storeName: requireString(
        data.storeName || "Barq App Store",
        "storeName",
        2,
        80
      ),
      storeDescription: optionalString(data.storeDescription, 500),
      contactEmail: requireString(
        data.contactEmail || "barqappofficial@gmail.com",
        "contactEmail",
        3,
        200
      ),
      privacyPolicyUrl: safeHttpsUrl(
        data.privacyPolicyUrl,
        "privacyPolicyUrl"
      ),
      termsUrl: safeHttpsUrl(data.termsUrl, "termsUrl"),
      maintenanceMode: data.maintenanceMode === true,
      registrationsOpen: data.registrationsOpen !== false,
      downloadsEnabled: data.downloadsEnabled !== false,
      defaultLanguage: data.defaultLanguage === "ur" ? "ur" : "en",
      updatedAt: serverNow(),
    };

    const ref = db.collection("system_settings").doc("global");
    let triggeredMaintenance = false;
    await db.runTransaction(async (tx) => {
      const prevSnap = await tx.get(ref);
      const prevMaint = prevSnap.exists && prevSnap.data()?.maintenanceMode === true;
      tx.set(ref, payload, { merge: true });
      if (payload.maintenanceMode && !prevMaint) {
        triggeredMaintenance = true;
        writeNotification(tx, {
          recipientId: "all_users",
          type: "maintenance_alert",
          title: "Scheduled Maintenance Active",
          body: "Barq App Store is undergoing maintenance. Downloads may be temporarily paused.",
          targetAudience: "all_users",
          senderId: actor.uid,
        });
      }
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "UPDATE_SYSTEM_SETTINGS",
        targetCollection: "system_settings",
        targetId: "global",
        summary: `Updated system settings (maintenanceMode=${payload.maintenanceMode}, registrationsOpen=${payload.registrationsOpen})`,
      });
    });

    if (triggeredMaintenance) {
      await dispatchFcmToTopicSafe({
        topic: "barq_maintenance_alerts",
        type: "maintenance_alert",
        title: "Scheduled Maintenance Active",
        body: "Barq App Store is undergoing maintenance. Downloads may be temporarily paused.",
      });
    }

    return { success: true };
  }
);

/**
 * Super Admin toggles MFA enforcement policy flag on an admin record.
 */
export const updateAdminMfaPolicy = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireSuperAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const adminId = requireId(data.adminId, "adminId");
    const mfaRequired = data.mfaRequired !== false;
    const ref = db.collection("admin_users").doc(adminId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Admin record not found.");
      }
      tx.update(ref, { mfaRequired, updatedAt: serverNow() });
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "UPDATE_ADMIN_MFA_POLICY",
        targetCollection: "admin_users",
        targetId: adminId,
        summary: `Set mfaRequired=${mfaRequired} for admin ${adminId}`,
      });
    });

    return { success: true, adminId, mfaRequired };
  }
);
