import * as crypto from "crypto";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
  DEFAULT_CALLABLE_OPTS,
  NotificationType,
  db,
  dispatchFcmToTopicSafe,
  dispatchFcmToUsersSafe,
  enforceRateLimit,
  isValidId,
  optionalString,
  requireAdmin,
  requireAuth,
  requireId,
  requireNotSuspended,
  requireString,
  serverNow,
  writeAuditLog,
} from "./helpers";

const VALID_TYPES = new Set<NotificationType>([
  "new_app",
  "app_update",
  "featured_app",
  "developer_approval",
  "developer_rejection",
  "app_approval",
  "app_rejection",
  "security_alert",
  "maintenance_alert",
  "developer_announcement",
  "approval",
  "rejection",
]);

const VALID_AUDIENCES = new Set([
  "all_users",
  "selected_users",
  "all_developers",
  "selected_developers",
  "custom",
]);

const TOPIC_BY_TYPE: Partial<Record<NotificationType, string>> = {
  new_app: "barq_new_apps",
  app_update: "barq_app_updates",
  featured_app: "barq_featured_apps",
  security_alert: "barq_security_alerts",
  maintenance_alert: "barq_maintenance_alerts",
};

function sanitizePrefs(raw: unknown): Record<string, boolean> {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const boolOrDefault = (v: unknown, fallback = true) =>
    typeof v === "boolean" ? v : fallback;
  return {
    pushEnabled: boolOrDefault(input.pushEnabled, true),
    newApps: boolOrDefault(input.newApps, true),
    appUpdates: boolOrDefault(input.appUpdates, true),
    featuredApps: boolOrDefault(input.featuredApps, true),
    developerStatus: boolOrDefault(input.developerStatus, true),
    appStatus: boolOrDefault(input.appStatus, true),
    securityAlerts: true, // Critical security alerts cannot be silently disabled
    maintenanceAlerts: boolOrDefault(input.maintenanceAlerts, true),
  };
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex").slice(0, 40);
}

/**
 * Admin-only notification broadcaster & targeted sender.
 * Supports: all_users, selected_users, all_developers, selected_developers, and custom.
 * Records an immutable summary entry in notification_campaigns plus recipient docs in notifications.
 */
export const sendNotifications = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    await enforceRateLimit(actor.uid, "send_notifications", 15, 60_000);
    const data = (request.data || {}) as Record<string, unknown>;

    const type = requireString(data.type, "type", 3, 40) as NotificationType;
    if (!VALID_TYPES.has(type)) {
      throw new HttpsError("invalid-argument", `Invalid notification type '${type}'.`);
    }

    const title = requireString(data.title, "title", 1, 140);
    const body = requireString(data.body, "body", 1, 1000);
    const relatedAppId = optionalString(data.relatedAppId, 128);

    // Backwards-compatible audience resolution
    const rawAudience = optionalString(data.targetAudience, 40);
    const legacyRecipientId = optionalString(data.recipientId, 128);
    let targetAudience = rawAudience;
    if (!targetAudience) {
      if (legacyRecipientId === "all_users") targetAudience = "all_users";
      else if (legacyRecipientId === "all_developers") targetAudience = "all_developers";
      else if (legacyRecipientId && isValidId(legacyRecipientId)) targetAudience = "custom";
      else targetAudience = "all_users";
    }
    if (!VALID_AUDIENCES.has(targetAudience)) {
      throw new HttpsError("invalid-argument", `Invalid targetAudience '${targetAudience}'.`);
    }

    const rawRecipientIds = Array.isArray(data.recipientIds)
      ? data.recipientIds.filter((id): id is string => typeof id === "string" && isValidId(id))
      : [];
    const recipientIds =
      rawRecipientIds.length > 0
        ? Array.from(new Set(rawRecipientIds)).slice(0, 500)
        : legacyRecipientId &&
            legacyRecipientId !== "all_users" &&
            legacyRecipientId !== "all_developers" &&
            isValidId(legacyRecipientId)
          ? [legacyRecipientId]
          : [];

    if (
      (targetAudience === "selected_users" ||
        targetAudience === "selected_developers" ||
        targetAudience === "custom") &&
      recipientIds.length === 0
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Select at least one valid recipient ID for targeted notifications."
      );
    }

    const campaignRef = db.collection("notification_campaigns").doc();
    let fcmMessageId = "";
    let deliveredCount = 0;
    let failedCount = 0;
    let recipientCount = recipientIds.length;
    const createdNotifIds: string[] = [];

    if (targetAudience === "all_users" || targetAudience === "all_developers") {
      recipientCount = targetAudience === "all_users" ? -1 : -2; // Sentinel: full topic broadcast
      const notifRef = db.collection("notifications").doc();
      await notifRef.set({
        recipientId: targetAudience,
        targetAudience,
        campaignId: campaignRef.id,
        type,
        title,
        body,
        relatedAppId,
        senderId: actor.uid,
        createdAt: serverNow(),
      });
      createdNotifIds.push(notifRef.id);

      const topic =
        targetAudience === "all_developers"
          ? "all_developers"
          : TOPIC_BY_TYPE[type] || "all_users";
      fcmMessageId = await dispatchFcmToTopicSafe({
        topic,
        type,
        title,
        body,
        relatedAppId,
        notificationId: notifRef.id,
      });
      // Also mirror to all_users topic when sending critical alerts
      if (topic !== "all_users" && targetAudience === "all_users" && type === "maintenance_alert") {
        await dispatchFcmToTopicSafe({
          topic: "all_users",
          type,
          title,
          body,
          relatedAppId,
          notificationId: notifRef.id,
        });
      }
      if (fcmMessageId) deliveredCount = 1;
    } else {
      // Targeted delivery to selected users / developers (batch write max 450 per commit)
      for (let i = 0; i < recipientIds.length; i += 450) {
        const chunk = recipientIds.slice(i, i + 450);
        const batch = db.batch();
        for (const uid of chunk) {
          const notifRef = db.collection("notifications").doc();
          createdNotifIds.push(notifRef.id);
          batch.set(notifRef, {
            recipientId: uid,
            targetAudience,
            campaignId: campaignRef.id,
            type,
            title,
            body,
            relatedAppId,
            senderId: actor.uid,
            createdAt: serverNow(),
          });
        }
        await batch.commit();
      }

      const fcmResult = await dispatchFcmToUsersSafe({
        userIds: recipientIds,
        type,
        title,
        body,
        relatedAppId,
        notificationId: createdNotifIds[0] || "",
      });
      deliveredCount = fcmResult.deliveredCount;
      failedCount = fcmResult.failedCount;
    }

    await campaignRef.set({
      targetAudience,
      recipientIds: recipientIds.slice(0, 50),
      recipientCount: targetAudience === "all_users" || targetAudience === "all_developers" ? 0 : recipientCount,
      type,
      title,
      body,
      relatedAppId,
      senderId: actor.uid,
      senderEmail: actor.email.slice(0, 200),
      fcmMessageId,
      deliveredCount,
      failedCount,
      createdAt: serverNow(),
    });

    await writeAuditLog(null, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: "SEND_NOTIFICATION",
      targetCollection: "notification_campaigns",
      targetId: campaignRef.id,
      summary: `Sent '${type}' (${targetAudience}, targets=${recipientIds.length || "topic"})`,
    });

    return {
      success: true,
      campaignId: campaignRef.id,
      notificationId: createdNotifIds[0] || "",
      notificationCount: createdNotifIds.length,
      fcmMessageId,
      deliveredCount,
      failedCount,
    };
  }
);

/**
 * Stores or refreshes the signed-in user's FCM device token under their private subcollection.
 */
export const registerFcmToken = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    await requireNotSuspended(ctx);
    await enforceRateLimit(ctx.uid, "register_fcm_token", 20, 60_000);
    const data = (request.data || {}) as Record<string, unknown>;
    const token = requireString(data.token, "token", 20, 4096);
    const platform = optionalString(data.platform, 24) || "android";
    const appVersion = optionalString(data.appVersion, 40);

    const tokenId = hashToken(token);
    await db
      .collection("users")
      .doc(ctx.uid)
      .collection("devices")
      .doc(tokenId)
      .set(
        {
          token,
          platform,
          appVersion,
          updatedAt: serverNow(),
        },
        { merge: true }
      );

    await db.collection("users").doc(ctx.uid).set(
      {
        lastActiveAt: serverNow(),
        updatedAt: serverNow(),
      },
      { merge: true }
    );

    return { success: true, deviceId: tokenId };
  }
);

/**
 * Removes a signed-out/revoked FCM token from the authenticated user's private device subcollection.
 */
export const unregisterFcmToken = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const token = requireString(data.token, "token", 20, 4096);
    const tokenId = hashToken(token);
    await db
      .collection("users")
      .doc(ctx.uid)
      .collection("devices")
      .doc(tokenId)
      .delete();
    return { success: true };
  }
);

/**
 * Updates the authenticated user's notification category preferences.
 */
export const updateNotificationPreferences = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    const prefs = sanitizePrefs((request.data || {}) as Record<string, unknown>);
    await db.collection("users").doc(ctx.uid).set(
      {
        notificationPrefs: prefs,
        updatedAt: serverNow(),
      },
      { merge: true }
    );
    return { success: true, notificationPrefs: prefs };
  }
);

/**
 * Persists a per-user read marker for a personal or broadcast notification.
 */
export const markNotificationRead = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireAuth(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const notificationId = requireId(data.notificationId, "notificationId");
    await db
      .collection("users")
      .doc(ctx.uid)
      .collection("notification_state")
      .doc(notificationId)
      .set(
        {
          notificationId,
          read: true,
          readAt: serverNow(),
        },
        { merge: true }
      );
    return { success: true, notificationId };
  }
);
