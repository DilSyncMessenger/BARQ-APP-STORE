import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
  DEFAULT_CALLABLE_OPTS,
  authAdmin,
  db,
  getConfiguredSuperAdminEmail,
  requireId,
  requireSuperAdmin,
  requireVerifiedEmail,
  serverNow,
  writeAuditLog,
} from "./helpers";

/**
 * One-time authorized bootstrap assigning the initial super_admin role.
 * Requires caller email to match server env SUPER_ADMIN_EMAIL with email_verified == true.
 * Never accepts passwords or client-supplied role overrides.
 */
export const bootstrapSuperAdmin = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const ctx = requireVerifiedEmail(request);
    const configuredEmail = getConfiguredSuperAdminEmail();

    if (ctx.email !== configuredEmail) {
      throw new HttpsError(
        "permission-denied",
        "Caller is not authorized to run the Super Admin bootstrap."
      );
    }

    const lockRef = db.collection("system_settings").doc("bootstrap_lock");
    const adminRef = db.collection("admin_users").doc(ctx.uid);
    const userRef = db.collection("users").doc(ctx.uid);

    await db.runTransaction(async (tx) => {
      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists && lockSnap.data()?.superAdminUid !== ctx.uid) {
        throw new HttpsError(
          "already-exists",
          "Super Admin bootstrap has already been completed for another account."
        );
      }

      tx.set(
        adminRef,
        {
          adminId: ctx.uid,
          email: ctx.email,
          displayName: ctx.displayName.slice(0, 100),
          level: "super_admin",
          mfaRequired: true,
          createdAt: serverNow(),
          updatedAt: serverNow(),
        },
        { merge: true }
      );

      tx.set(
        userRef,
        {
          userId: ctx.uid,
          displayName: ctx.displayName.slice(0, 100),
          email: ctx.email,
          role: "super_admin",
          accountStatus: "active",
          preferredLanguage: "en",
          createdAt: serverNow(),
          updatedAt: serverNow(),
        },
        { merge: true }
      );

      tx.set(
        lockRef,
        {
          storeName: "Barq App Store",
          storeDescription: "Authorized bootstrap lock record",
          contactEmail: ctx.email,
          privacyPolicyUrl: "",
          termsUrl: "",
          maintenanceMode: false,
          registrationsOpen: true,
          downloadsEnabled: true,
          defaultLanguage: "en",
          superAdminUid: ctx.uid,
          bootstrappedAt: serverNow(),
          updatedAt: serverNow(),
        },
        { merge: true }
      );

      await writeAuditLog(tx, {
        actorId: ctx.uid,
        actorEmail: ctx.email,
        action: "BOOTSTRAP_SUPER_ADMIN",
        targetCollection: "admin_users",
        targetId: ctx.uid,
        summary: `Initialized super_admin privileges for ${ctx.email}`,
      });
    });

    await authAdmin.setCustomUserClaims(ctx.uid, { role: "super_admin" });

    return {
      success: true,
      uid: ctx.uid,
      role: "super_admin",
      mfaRecommended: true,
    };
  }
);

/**
 * Assign or revoke admin/moderator roles. Exclusively restricted to super_admin.
 */
export const manageAdminRole = onCall(
  DEFAULT_CALLABLE_OPTS,
  async (request) => {
    const actor = await requireSuperAdmin(request);
    const data = (request.data || {}) as Record<string, unknown>;
    const targetUid = requireId(data.targetUid, "targetUid");
    const action = data.action === "revoke" ? "revoke" : "grant";
    const level =
      data.level === "super_admin" || data.level === "moderator"
        ? data.level
        : "admin";

    if (action === "revoke" && targetUid === actor.uid) {
      throw new HttpsError(
        "failed-precondition",
        "Super Admin cannot revoke their own privileges."
      );
    }

    const targetUser = await authAdmin.getUser(targetUid);
    const targetEmail = (targetUser.email || "").toLowerCase();
    const adminRef = db.collection("admin_users").doc(targetUid);
    const userRef = db.collection("users").doc(targetUid);

    await db.runTransaction(async (tx) => {
      if (action === "revoke") {
        tx.delete(adminRef);
        tx.set(
          userRef,
          { role: "user", updatedAt: serverNow() },
          { merge: true }
        );
        await writeAuditLog(tx, {
          actorId: actor.uid,
          actorEmail: actor.email,
          action: "REVOKE_ADMIN_ROLE",
          targetCollection: "admin_users",
          targetId: targetUid,
          summary: `Revoked admin privileges for ${targetEmail || targetUid}`,
        });
      } else {
        tx.set(
          adminRef,
          {
            adminId: targetUid,
            email: targetEmail,
            displayName: (targetUser.displayName || "Admin").slice(0, 100),
            level,
            mfaRequired: true,
            createdAt: serverNow(),
            updatedAt: serverNow(),
          },
          { merge: true }
        );
        tx.set(
          userRef,
          {
            role: level === "super_admin" ? "super_admin" : "admin",
            updatedAt: serverNow(),
          },
          { merge: true }
        );
        await writeAuditLog(tx, {
          actorId: actor.uid,
          actorEmail: actor.email,
          action: "GRANT_ADMIN_ROLE",
          targetCollection: "admin_users",
          targetId: targetUid,
          summary: `Assigned role '${level}' to ${targetEmail || targetUid}`,
        });
      }
    });

    await authAdmin.setCustomUserClaims(targetUid, {
      role: action === "revoke" ? "user" : level === "super_admin" ? "super_admin" : "admin",
    });

    return { success: true, targetUid, action, level };
  }
);
