import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
  DEFAULT_CALLABLE_OPTS,
  authAdmin,
  db,
  dispatchFcmToUsersSafe,
  optionalString,
  requireAdmin,
  requireId,
  requireString,
  requireVerifiedEmail,
  safeHttpsUrl,
  serverNow,
  writeAuditLog,
  writeNotification,
} from "./helpers";

/**
 * Registers a verified user as a developer with mandatory status/accountStatus = 'pending'.
 */
export const registerDeveloper = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireVerifiedEmail(request);
    const data = (request.data || {}) as Record<string, unknown>;

    const fullName = requireString(data.fullName, "fullName", 2, 100);
    const developerName = requireString(
      data.developerName,
      "developerName",
      2,
      100
    );
    const country = requireString(data.country, "country", 2, 80);
    const description = requireString(data.description, "description", 5, 1000);
    const mobileNumber = optionalString(data.mobileNumber, 40);
    const website = safeHttpsUrl(data.website, "website");
    const profileImageUrl = safeHttpsUrl(
      data.profileImageUrl,
      "profileImageUrl"
    );

    const devRef = db.collection("developers").doc(ctx.uid);

    await db.runTransaction(async (tx) => {
      const existingSnap = await tx.get(devRef);
      if (existingSnap.exists) {
        const curStatus = existingSnap.data()?.status;
        if (curStatus === "suspended") {
          throw new HttpsError(
            "permission-denied",
            "Suspended developer accounts cannot resubmit registration."
          );
        }
        tx.update(devRef, {
          fullName,
          developerName,
          mobileNumber,
          country,
          description,
          website,
          profileImageUrl,
          updatedAt: serverNow(),
        });
      } else {
        tx.set(devRef, {
          developerId: ctx.uid,
          fullName,
          developerName,
          email: ctx.email,
          mobileNumber,
          country,
          description,
          website,
          profileImageUrl,
          status: "pending",
          accountStatus: "pending",
          rejectionReason: "",
          createdAt: serverNow(),
          updatedAt: serverNow(),
        });
      }
    });

    return { success: true, developerId: ctx.uid, accountStatus: "pending" };
  }
);

/**
 * Approves a developer registration (Admin / Super Admin only).
 */
export const approveDeveloper = onCall(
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
        type: "developer_approval",
        title: "Developer Account Approved",
        body: "Your Barq App Store developer account has been approved. You can now submit applications.",
        targetAudience: "selected_developers",
        senderId: actor.uid,
      });
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "APPROVE_DEVELOPER",
        targetCollection: "developers",
        targetId: developerId,
        summary: `Approved developer account ${developerId}`,
      });
    });

    // Preserve admin/super_admin claim if the developer is already an admin
    const targetAdmin = await db.collection("admin_users").doc(developerId).get();
    if (!targetAdmin.exists) {
      await authAdmin.setCustomUserClaims(developerId, { role: "developer" });
    }

    await dispatchFcmToUsersSafe({
      userIds: [developerId],
      type: "developer_approval",
      title: "Developer Account Approved",
      body: "Your Barq App Store developer account has been approved. You can now submit applications.",
    });

    return { success: true, developerId, accountStatus: "approved" };
  }
);

/**
 * Rejects a developer registration with a mandatory reason.
 */
export const rejectDeveloper = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const developerId = requireId(data.developerId, "developerId");
    const reason = requireString(data.reason, "reason", 3, 500);

    const devRef = db.collection("developers").doc(developerId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(devRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Developer profile not found.");
      }
      tx.update(devRef, {
        status: "rejected",
        accountStatus: "rejected",
        rejectionReason: reason,
        updatedAt: serverNow(),
      });
      writeNotification(tx, {
        recipientId: developerId,
        type: "developer_rejection",
        title: "Developer Registration Rejected",
        body: `Your developer registration was rejected: ${reason}`,
        targetAudience: "selected_developers",
        senderId: actor.uid,
      });
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "REJECT_DEVELOPER",
        targetCollection: "developers",
        targetId: developerId,
        summary: `Rejected developer ${developerId}: ${reason}`,
      });
    });

    await dispatchFcmToUsersSafe({
      userIds: [developerId],
      type: "developer_rejection",
      title: "Developer Registration Rejected",
      body: `Your developer registration was rejected: ${reason}`,
    });

    return { success: true, developerId, accountStatus: "rejected" };
  }
);

/**
 * Suspends a developer account and revokes developer custom claims.
 */
export const suspendDeveloper = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const developerId = requireId(data.developerId, "developerId");
    const reason = requireString(data.reason, "reason", 3, 500);

    const devRef = db.collection("developers").doc(developerId);
    const userRef = db.collection("users").doc(developerId);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(devRef);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Developer profile not found.");
      }
      tx.update(devRef, {
        status: "suspended",
        accountStatus: "suspended",
        rejectionReason: reason,
        updatedAt: serverNow(),
      });
      tx.set(
        userRef,
        { role: "user", updatedAt: serverNow() },
        { merge: true }
      );
      writeNotification(tx, {
        recipientId: developerId,
        type: "security_alert",
        title: "Developer Account Suspended",
        body: `Your developer account has been suspended: ${reason}`,
        senderId: actor.uid,
      });
      await writeAuditLog(tx, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: "SUSPEND_DEVELOPER",
        targetCollection: "developers",
        targetId: developerId,
        summary: `Suspended developer ${developerId}: ${reason}`,
      });
    });

    const targetAdmin = await db.collection("admin_users").doc(developerId).get();
    if (!targetAdmin.exists) {
      await authAdmin.setCustomUserClaims(developerId, { role: "user" });
    }

    return { success: true, developerId, accountStatus: "suspended" };
  }
);

/**
 * Allows an authenticated developer to update editable studio profile fields
 * without ever altering status, accountStatus, or role.
 */
export const updateDeveloperProfile = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireVerifiedEmail(request);
    const data = (request.data || {}) as Record<string, unknown>;

    const fullName = requireString(data.fullName, "fullName", 2, 100);
    const developerName = requireString(
      data.developerName,
      "developerName",
      2,
      100
    );
    const country = requireString(data.country, "country", 2, 80);
    const description = requireString(data.description, "description", 5, 1000);
    const mobileNumber = optionalString(data.mobileNumber, 40);
    const website = safeHttpsUrl(data.website, "website");
    const profileImageUrl = safeHttpsUrl(
      data.profileImageUrl,
      "profileImageUrl"
    );

    const devRef = db.collection("developers").doc(ctx.uid);
    const snap = await devRef.get();
    if (!snap.exists) {
      throw new HttpsError("not-found", "Developer profile not found.");
    }
    await devRef.update({
      fullName,
      developerName,
      mobileNumber,
      country,
      description,
      website,
      profileImageUrl,
      updatedAt: serverNow(),
    });

    return { success: true, developerId: ctx.uid };
  }
);

/**
 * Records a formal developer account deletion request for admin compliance review.
 */
export const requestDeveloperDeletion = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireVerifiedEmail(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const reason = requireString(data.reason, "reason", 5, 1000);

    const reqRef = db.collection("developer_requests").doc();
    await db.runTransaction(async (tx) => {
      tx.set(reqRef, {
        developerId: ctx.uid,
        subject: "Account Deletion Request",
        message: reason,
        status: "open",
        createdAt: serverNow(),
        updatedAt: serverNow(),
      });
      await writeAuditLog(tx, {
        actorId: ctx.uid,
        actorEmail: ctx.email,
        action: "DEVELOPER_DELETION_REQUEST",
        targetCollection: "developer_requests",
        targetId: reqRef.id,
        summary: `Developer ${ctx.email} requested account deletion`,
      });
    });

    return { success: true, requestId: reqRef.id };
  }
);
