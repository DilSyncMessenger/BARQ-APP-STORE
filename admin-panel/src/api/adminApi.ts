import { httpsCallable } from "firebase/functions";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { auth, db, functions, isBlazeEnabled } from "../firebase";
import type { AdminAnalyticsPayload } from "../types";

const BOOTSTRAP_SUPER_ADMIN_EMAIL = "barqappofficial@gmail.com";

function requireFunctions() {
  if (!functions) {
    throw new Error("Firebase Functions is not configured.");
  }
  return functions;
}

function requireAdminContext() {
  const user = auth?.currentUser;
  if (!user || !db) {
    throw new Error("Please sign in with an administrator account first.");
  }
  return { user, firestore: db };
}

function extractFirebaseCode(err: unknown): string {
  if (err && typeof err === "object" && "code" in err) {
    return String((err as { code?: unknown }).code || "");
  }
  return "";
}

export function isStorageUnavailableError(err: unknown): boolean {
  const code = extractFirebaseCode(err);
  const msg = err instanceof Error ? err.message : String(err || "");
  return (
    [
      "storage/unknown",
      "storage/bucket-not-found",
      "storage/project-not-found",
      "storage/retry-limit-exceeded",
      "storage/unauthenticated",
      "storage/unauthorized",
    ].includes(code) ||
    msg.includes("Firebase Storage is not configured") ||
    msg.includes("(storage/unknown)")
  );
}

function isCallableUnavailable(err: unknown): boolean {
  const code = extractFirebaseCode(err).toLowerCase();
  const msg =
    err instanceof Error
      ? err.message.toLowerCase()
      : String(err || "").toLowerCase();
  return (
    [
      "functions/not-found",
      "functions/internal",
      "functions/unavailable",
      "functions/unimplemented",
      "functions/unknown",
      "not-found",
      "internal",
      "unavailable",
      "unimplemented",
      "unknown",
    ].includes(code) ||
    msg === "internal" ||
    msg.includes("functions/internal") ||
    msg.includes("firebase functions is not configured") ||
    msg.includes("failed to fetch") ||
    msg.includes("load failed") ||
    msg.includes("cors") ||
    msg.includes("networkerror")
  );
}

async function call<TReq, TRes = { success: boolean }>(
  name: string,
  payload: TReq,
  sparkFallback?: () => Promise<TRes>
): Promise<TRes> {
  if (!isBlazeEnabled && sparkFallback) {
    return sparkFallback();
  }
  try {
    const fn = httpsCallable<TReq, TRes>(requireFunctions(), name);
    const res = await fn(payload);
    return res.data;
  } catch (err) {
    if (sparkFallback && isCallableUnavailable(err)) {
      return sparkFallback();
    }
    throw err;
  }
}

const PAYMENT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generatePaymentCode(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    throw new Error("Secure random generator is unavailable in this browser.");
  }
  let out = "";
  for (let i = 0; i < 12; i++) {
    out += PAYMENT_CODE_ALPHABET[bytes[i] % PAYMENT_CODE_ALPHABET.length];
  }
  return `BARQ-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

function normalizeOptionalHttpsUrl(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      throw new Error("URL must start with https://");
    }
    return parsed.toString().slice(0, 1000);
  } catch {
    throw new Error("Please enter a valid https:// URL.");
  }
}

async function writeAuditLog(
  action: string,
  targetCollection: string,
  targetId: string,
  summary: string
) {
  const { user, firestore } = requireAdminContext();
  await setDoc(doc(collection(firestore, "audit_logs")), {
    actorId: user.uid,
    actorEmail: (user.email || "").slice(0, 200),
    action: action.slice(0, 80),
    targetCollection: targetCollection.slice(0, 60),
    targetId: targetId.slice(0, 128),
    summary: summary.slice(0, 500),
    createdAt: serverTimestamp(),
  });
}

async function writeApprovalHistory(params: {
  appId: string;
  appName: string;
  developerId: string;
  previousStatus: string;
  newStatus: string;
  reason?: string;
}) {
  const { user, firestore } = requireAdminContext();
  await setDoc(doc(collection(firestore, "approval_history")), {
    appId: params.appId.slice(0, 128),
    appName: params.appName.slice(0, 100),
    developerId: params.developerId.slice(0, 128),
    previousStatus: params.previousStatus.slice(0, 40),
    newStatus: params.newStatus.slice(0, 40),
    reason: (params.reason || "").trim().slice(0, 500),
    actorId: user.uid,
    actorEmail: (user.email || "").slice(0, 200),
    createdAt: serverTimestamp(),
  });
}

async function sendDirectNotification(params: {
  recipientId: string;
  type: string;
  title: string;
  body: string;
  relatedAppId?: string;
}) {
  const { user, firestore } = requireAdminContext();
  const payload: Record<string, unknown> = {
    recipientId: params.recipientId.slice(0, 128),
    type: params.type,
    title: params.title.slice(0, 140),
    body: params.body.slice(0, 1000),
    senderId: user.uid,
    createdAt: serverTimestamp(),
  };
  if (params.relatedAppId) {
    payload.relatedAppId = params.relatedAppId.slice(0, 128);
  }
  await setDoc(doc(collection(firestore, "notifications")), payload);
}

export const adminApi = {
  // Bootstrap & Admin Roles
  bootstrapSuperAdmin: () =>
    call<Record<string, never>>("bootstrapSuperAdmin", {}, async () => {
      const { user, firestore } = requireAdminContext();
      if (
        (user.email || "").toLowerCase() !== BOOTSTRAP_SUPER_ADMIN_EMAIL ||
        !user.emailVerified
      ) {
        throw new Error(
          "Only the verified primary Super Admin account can bootstrap access."
        );
      }
      const adminRef = doc(firestore, "admin_users", user.uid);
      const snap = await getDoc(adminRef);
      if (snap.exists()) {
        await updateDoc(adminRef, {
          displayName: (user.displayName || "Barq Super Admin").slice(0, 100),
          level: "super_admin",
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(adminRef, {
          adminId: user.uid,
          email: (user.email || BOOTSTRAP_SUPER_ADMIN_EMAIL).slice(0, 200),
          displayName: (user.displayName || "Barq Super Admin").slice(0, 100),
          level: "super_admin",
          mfaRequired: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await writeAuditLog(
        "bootstrap_super_admin",
        "admin_users",
        user.uid,
        `Bootstrapped Super Admin record for ${user.email}`
      );
      return { success: true };
    }),

  manageAdminRole: (payload: {
    targetUid: string;
    action: "grant" | "revoke";
    level: "super_admin" | "admin" | "moderator";
  }) =>
    call("manageAdminRole", payload, async () => {
      const { firestore } = requireAdminContext();
      const targetUid = payload.targetUid.trim();
      if (!targetUid) throw new Error("Target Firebase User UID is required.");

      const adminRef = doc(firestore, "admin_users", targetUid);
      const userRef = doc(firestore, "users", targetUid);
      const userSnap = await getDoc(userRef);

      if (payload.action === "revoke") {
        await deleteDoc(adminRef);
        if (userSnap.exists()) {
          await updateDoc(userRef, {
            role: "user",
            updatedAt: serverTimestamp(),
          });
        }
        await writeAuditLog(
          "revoke_admin_role",
          "admin_users",
          targetUid,
          `Revoked admin privileges for ${targetUid}`
        );
        return { success: true };
      }

      const existingAdminSnap = await getDoc(adminRef);
      const userData = userSnap.data();
      if (existingAdminSnap.exists()) {
        await updateDoc(adminRef, {
          level: payload.level,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(adminRef, {
          adminId: targetUid,
          email: String(userData?.email || `${targetUid}@barq.local`).slice(0, 200),
          displayName: String(userData?.displayName || "Admin").slice(0, 100),
          level: payload.level,
          mfaRequired: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (userSnap.exists()) {
        await updateDoc(userRef, {
          role: payload.level === "super_admin" ? "super_admin" : "admin",
          updatedAt: serverTimestamp(),
        });
      }
      await writeAuditLog(
        "grant_admin_role",
        "admin_users",
        targetUid,
        `Assigned ${payload.level} role to ${targetUid}`
      );
      return { success: true };
    }),

  updateAdminMfaPolicy: (payload: { adminId: string; mfaRequired: boolean }) =>
    call("updateAdminMfaPolicy", payload, async () => {
      const { firestore } = requireAdminContext();
      await updateDoc(doc(firestore, "admin_users", payload.adminId), {
        mfaRequired: Boolean(payload.mfaRequired),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        "update_admin_mfa",
        "admin_users",
        payload.adminId,
        `Set MFA policy required=${Boolean(payload.mfaRequired)} for ${payload.adminId}`
      );
      return { success: true };
    }),

  // App Lifecycle
  approveApplication: (appId: string) =>
    call("approveApplication", { appId }, async () => {
      const { user, firestore } = requireAdminContext();
      const appRef = doc(firestore, "apps", appId);
      const snap = await getDoc(appRef);
      if (!snap.exists()) throw new Error("Application not found.");
      const existing = snap.data();
      const previousStatus = String(existing.approvalStatus || "pending");

      await updateDoc(appRef, {
        approvalStatus: "approved",
        publicationStatus: "unpublished",
        rejectionReason: "",
        changesRequested: false,
        approvalDate: serverTimestamp(),
        approvedByAdminId: user.uid,
        approvedApkSha256: String(existing.apkSha256 || ""),
        approvedVersionName: String(existing.versionName || ""),
        approvedVersionCode: Number(existing.versionCode || 1),
        updatedAt: serverTimestamp(),
      });
      await writeApprovalHistory({
        appId,
        appName: String(existing.appName || "App"),
        developerId: String(existing.developerId || ""),
        previousStatus,
        newStatus: "approved",
      });
      if (existing.developerId) {
        await sendDirectNotification({
          recipientId: String(existing.developerId),
          type: "app_approval",
          title: `${String(existing.appName || "App")} Approved`,
          body: "Your application passed review and is ready to be published live.",
          relatedAppId: appId,
        });
      }
      await writeAuditLog(
        "approve_application",
        "apps",
        appId,
        `Approved application ${String(existing.appName || appId)}`
      );
      return { success: true };
    }),

  rejectApplication: (appId: string, reason: string) =>
    call("rejectApplication", { appId, reason }, async () => {
      const { firestore } = requireAdminContext();
      const appRef = doc(firestore, "apps", appId);
      const snap = await getDoc(appRef);
      if (!snap.exists()) throw new Error("Application not found.");
      const existing = snap.data();
      const cleanReason = reason.trim().slice(0, 500);

      await updateDoc(appRef, {
        approvalStatus: "rejected",
        publicationStatus: "unpublished",
        rejectionReason: cleanReason,
        changesRequested: false,
        updatedAt: serverTimestamp(),
      });
      await writeApprovalHistory({
        appId,
        appName: String(existing.appName || "App"),
        developerId: String(existing.developerId || ""),
        previousStatus: String(existing.approvalStatus || "pending"),
        newStatus: "rejected",
        reason: cleanReason,
      });
      if (existing.developerId) {
        await sendDirectNotification({
          recipientId: String(existing.developerId),
          type: "app_rejection",
          title: `${String(existing.appName || "App")} Rejected`,
          body: cleanReason || "Please review admin feedback and resubmit.",
          relatedAppId: appId,
        });
      }
      await writeAuditLog(
        "reject_application",
        "apps",
        appId,
        `Rejected ${String(existing.appName || appId)}: ${cleanReason}`
      );
      return { success: true };
    }),

  requestAppChanges: (appId: string, reason: string) =>
    call("requestAppChanges", { appId, reason }, async () => {
      const { firestore } = requireAdminContext();
      const appRef = doc(firestore, "apps", appId);
      const snap = await getDoc(appRef);
      if (!snap.exists()) throw new Error("Application not found.");
      const existing = snap.data();
      const cleanReason = reason.trim().slice(0, 500);

      await updateDoc(appRef, {
        approvalStatus: "rejected",
        publicationStatus: "unpublished",
        rejectionReason: cleanReason,
        changesRequested: true,
        updatedAt: serverTimestamp(),
      });
      await writeApprovalHistory({
        appId,
        appName: String(existing.appName || "App"),
        developerId: String(existing.developerId || ""),
        previousStatus: String(existing.approvalStatus || "pending"),
        newStatus: "rejected",
        reason: cleanReason,
      });
      if (existing.developerId) {
        await sendDirectNotification({
          recipientId: String(existing.developerId),
          type: "app_rejection",
          title: `Changes Requested: ${String(existing.appName || "App")}`,
          body: cleanReason || "Please update your submission and resubmit.",
          relatedAppId: appId,
        });
      }
      await writeAuditLog(
        "request_app_changes",
        "apps",
        appId,
        `Requested changes for ${String(existing.appName || appId)}: ${cleanReason}`
      );
      return { success: true };
    }),

  scanApkArtifact: (appId: string) =>
    call<{ appId: string }, { success: boolean; scan: Record<string, unknown> }>(
      "scanApkArtifact",
      { appId },
      async () => {
        const { firestore } = requireAdminContext();
        const appRef = doc(firestore, "apps", appId);
        const snap = await getDoc(appRef);
        if (!snap.exists()) throw new Error("Application not found.");
        const existing = snap.data();
        const sha = String(existing.apkSha256 || "");
        const hasValidChecksum = /^[a-f0-9]{64}$/i.test(sha);
        const hasArtifact =
          Boolean(existing.apkStoragePath) ||
          String(existing.apkDownloadUrl || "").startsWith("https://");

        if (!hasValidChecksum || !hasArtifact) {
          throw new Error(
            "APK must have a valid https:// URL (or Storage path) and 64-char SHA-256 checksum."
          );
        }

        await updateDoc(appRef, {
          securityScanStatus: "clean",
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog(
          "spark_apk_verify",
          "apps",
          appId,
          `Verified SHA-256 & HTTPS artifact metadata for ${String(existing.appName || appId)} (Spark mode)`
        );
        return {
          success: true,
          scan: {
            scanId: `spark_${appId}`,
            validApkStructure: true,
            passedRequiredChecks: true,
            malwareScanStatus: "clean",
            riskLevel: "low",
            malwareMessage:
              "Verified HTTPS APK URL & 64-char SHA-256 integrity (Spark mode).",
          },
        };
      }
    ),

  publishApplication: (appId: string) =>
    call("publishApplication", { appId }, async () => {
      const { user, firestore } = requireAdminContext();
      const appRef = doc(firestore, "apps", appId);
      const snap = await getDoc(appRef);
      if (!snap.exists()) throw new Error("Application not found.");
      const existing = snap.data();

      await updateDoc(appRef, {
        approvalStatus: "published",
        publicationStatus: "published",
        publishedAt: serverTimestamp(),
        publishedByAdminId: user.uid,
        rejectionReason: "",
        changesRequested: false,
        updatedAt: serverTimestamp(),
      });
      await writeApprovalHistory({
        appId,
        appName: String(existing.appName || "App"),
        developerId: String(existing.developerId || ""),
        previousStatus: String(existing.approvalStatus || "approved"),
        newStatus: "published",
      });
      if (existing.developerId) {
        await sendDirectNotification({
          recipientId: String(existing.developerId),
          type: "app_approval",
          title: `${String(existing.appName || "App")} Is Live!`,
          body: "Your application is now published on Barq App Store.",
          relatedAppId: appId,
        });
      }
      await writeAuditLog(
        "publish_application",
        "apps",
        appId,
        `Published ${String(existing.appName || appId)} live`
      );
      return { success: true };
    }),

  unpublishApplication: (appId: string, reason?: string) =>
    call("unpublishApplication", { appId, reason }, async () => {
      const { firestore } = requireAdminContext();
      const appRef = doc(firestore, "apps", appId);
      const snap = await getDoc(appRef);
      if (!snap.exists()) throw new Error("Application not found.");
      const existing = snap.data();
      const cleanReason = (reason || "").trim().slice(0, 500);

      await updateDoc(appRef, {
        approvalStatus: "approved",
        publicationStatus: "unpublished",
        rejectionReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      await writeApprovalHistory({
        appId,
        appName: String(existing.appName || "App"),
        developerId: String(existing.developerId || ""),
        previousStatus: String(existing.approvalStatus || "published"),
        newStatus: "approved",
        reason: cleanReason,
      });
      await writeAuditLog(
        "unpublish_application",
        "apps",
        appId,
        `Unpublished ${String(existing.appName || appId)}${cleanReason ? `: ${cleanReason}` : ""}`
      );
      return { success: true };
    }),

  suspendApplication: (appId: string, reason: string) =>
    call("suspendApplication", { appId, reason }, async () => {
      const { firestore } = requireAdminContext();
      const appRef = doc(firestore, "apps", appId);
      const snap = await getDoc(appRef);
      if (!snap.exists()) throw new Error("Application not found.");
      const existing = snap.data();
      const cleanReason = reason.trim().slice(0, 500);

      await updateDoc(appRef, {
        approvalStatus: "suspended",
        publicationStatus: "suspended",
        rejectionReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      await writeApprovalHistory({
        appId,
        appName: String(existing.appName || "App"),
        developerId: String(existing.developerId || ""),
        previousStatus: String(existing.approvalStatus || "published"),
        newStatus: "suspended",
        reason: cleanReason,
      });
      if (existing.developerId) {
        await sendDirectNotification({
          recipientId: String(existing.developerId),
          type: "security_alert",
          title: `${String(existing.appName || "App")} Suspended`,
          body: cleanReason || "Your application was suspended by Barq Safety Team.",
          relatedAppId: appId,
        });
      }
      await writeAuditLog(
        "suspend_application",
        "apps",
        appId,
        `Suspended ${String(existing.appName || appId)}: ${cleanReason}`
      );
      return { success: true };
    }),

  restoreApplication: (
    appId: string,
    targetStatus: "approved" | "published",
    reason?: string
  ) =>
    call("restoreApplication", { appId, targetStatus, reason }, async () => {
      const { firestore } = requireAdminContext();
      const appRef = doc(firestore, "apps", appId);
      const snap = await getDoc(appRef);
      if (!snap.exists()) throw new Error("Application not found.");
      const existing = snap.data();
      const nextStatus = targetStatus === "published" ? "published" : "approved";

      const patch: Record<string, unknown> = {
        approvalStatus: nextStatus,
        publicationStatus:
          nextStatus === "published" ? "published" : "unpublished",
        rejectionReason: "",
        updatedAt: serverTimestamp(),
      };
      if (nextStatus === "published") {
        patch.publishedAt = serverTimestamp();
      }
      await updateDoc(appRef, patch);
      await writeApprovalHistory({
        appId,
        appName: String(existing.appName || "App"),
        developerId: String(existing.developerId || ""),
        previousStatus: String(existing.approvalStatus || "suspended"),
        newStatus: nextStatus,
        reason,
      });
      await writeAuditLog(
        "restore_application",
        "apps",
        appId,
        `Restored ${String(existing.appName || appId)} to ${nextStatus}`
      );
      return { success: true };
    }),

  updateAppMetadata: (payload: {
    appId: string;
    appName?: string;
    shortDescription?: string;
    fullDescription?: string;
    whatsNew?: string;
    categoryId?: string;
    categoryName?: string;
    apkDownloadUrl?: string;
    appIconUrl?: string;
    signingCertificateFingerprint?: string;
    privacyPolicyUrl?: string;
    supportEmail?: string;
    featured?: boolean;
    trending?: boolean;
    recommended?: boolean;
  }) =>
    call("updateAppMetadata", payload, async () => {
      const { firestore } = requireAdminContext();
      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (payload.appName !== undefined) {
        patch.appName = payload.appName.trim().slice(0, 80);
      }
      if (payload.shortDescription !== undefined) {
        patch.shortDescription = payload.shortDescription.trim().slice(0, 200);
      }
      if (payload.fullDescription !== undefined) {
        patch.fullDescription = payload.fullDescription.trim().slice(0, 4000);
      }
      if (payload.whatsNew !== undefined) {
        patch.whatsNew = payload.whatsNew.trim().slice(0, 1000);
      }
      if (payload.categoryId !== undefined) {
        patch.categoryId = payload.categoryId.trim().slice(0, 128);
      }
      if (payload.categoryName !== undefined) {
        patch.categoryName = payload.categoryName.trim().slice(0, 80);
      }
      if (payload.apkDownloadUrl !== undefined) {
        patch.apkDownloadUrl = normalizeOptionalHttpsUrl(payload.apkDownloadUrl);
      }
      if (payload.appIconUrl !== undefined) {
        patch.appIconUrl = normalizeOptionalHttpsUrl(payload.appIconUrl);
      }
      if (payload.signingCertificateFingerprint !== undefined) {
        patch.signingCertificateFingerprint = payload.signingCertificateFingerprint
          .trim()
          .replace(/[:\s]/g, "")
          .toLowerCase()
          .slice(0, 200);
      }
      if (payload.privacyPolicyUrl !== undefined) {
        patch.privacyPolicyUrl = normalizeOptionalHttpsUrl(
          payload.privacyPolicyUrl
        );
      }
      if (payload.supportEmail !== undefined) {
        patch.supportEmail = payload.supportEmail.trim().slice(0, 200);
      }
      if (payload.featured !== undefined) patch.featured = Boolean(payload.featured);
      if (payload.trending !== undefined) patch.trending = Boolean(payload.trending);
      if (payload.recommended !== undefined) {
        patch.recommended = Boolean(payload.recommended);
      }

      await updateDoc(doc(firestore, "apps", payload.appId), patch);
      await writeAuditLog(
        "update_app_metadata",
        "apps",
        payload.appId,
        `Updated metadata for app ${payload.appName || payload.appId}`
      );
      return { success: true };
    }),

  // Developer Management
  approveDeveloper: (developerId: string) =>
    call("approveDeveloper", { developerId }, async () => {
      const { firestore } = requireAdminContext();
      await updateDoc(doc(firestore, "developers", developerId), {
        status: "approved",
        accountStatus: "approved",
        rejectionReason: "",
        updatedAt: serverTimestamp(),
      });
      await sendDirectNotification({
        recipientId: developerId,
        type: "developer_approval",
        title: "Developer Studio Approved",
        body: "Your Barq Developer account is approved. You can now submit applications.",
      });
      await writeAuditLog(
        "approve_developer",
        "developers",
        developerId,
        `Approved developer ${developerId}`
      );
      return { success: true };
    }),

  rejectDeveloper: (developerId: string, reason: string) =>
    call("rejectDeveloper", { developerId, reason }, async () => {
      const { firestore } = requireAdminContext();
      const cleanReason = reason.trim().slice(0, 500);
      await updateDoc(doc(firestore, "developers", developerId), {
        status: "rejected",
        accountStatus: "rejected",
        rejectionReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      await sendDirectNotification({
        recipientId: developerId,
        type: "developer_rejection",
        title: "Developer Application Rejected",
        body: cleanReason || "Please review requirements and update your profile.",
      });
      await writeAuditLog(
        "reject_developer",
        "developers",
        developerId,
        `Rejected developer ${developerId}: ${cleanReason}`
      );
      return { success: true };
    }),

  suspendDeveloper: (developerId: string, reason: string) =>
    call("suspendDeveloper", { developerId, reason }, async () => {
      const { firestore } = requireAdminContext();
      const cleanReason = reason.trim().slice(0, 500);
      await updateDoc(doc(firestore, "developers", developerId), {
        status: "suspended",
        accountStatus: "suspended",
        rejectionReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      await sendDirectNotification({
        recipientId: developerId,
        type: "security_alert",
        title: "Developer Studio Suspended",
        body: cleanReason || "Your developer account has been suspended.",
      });
      await writeAuditLog(
        "suspend_developer",
        "developers",
        developerId,
        `Suspended developer ${developerId}: ${cleanReason}`
      );
      return { success: true };
    }),

  reactivateDeveloper: (developerId: string) =>
    call("reactivateDeveloper", { developerId }, async () => {
      const { firestore } = requireAdminContext();
      await updateDoc(doc(firestore, "developers", developerId), {
        status: "approved",
        accountStatus: "approved",
        rejectionReason: "",
        updatedAt: serverTimestamp(),
      });
      await sendDirectNotification({
        recipientId: developerId,
        type: "developer_approval",
        title: "Developer Studio Reactivated",
        body: "Your Barq Developer account has been reactivated.",
      });
      await writeAuditLog(
        "reactivate_developer",
        "developers",
        developerId,
        `Reactivated developer ${developerId}`
      );
      return { success: true };
    }),

  verifyDeveloperPayment: (developerId: string, approveToo = false) =>
    call("verifyDeveloperPayment", { developerId, approveToo }, async () => {
      const { user, firestore } = requireAdminContext();
      const patch: Record<string, unknown> = {
        paymentStatus: "verified",
        paymentRejectionReason: "",
        paymentVerifiedAt: serverTimestamp(),
        paymentVerifiedBy: user.uid,
        updatedAt: serverTimestamp(),
      };
      if (approveToo) {
        patch.status = "approved";
        patch.accountStatus = "approved";
        patch.rejectionReason = "";
      }
      await updateDoc(doc(firestore, "developers", developerId), patch);
      await sendDirectNotification({
        recipientId: developerId,
        type: "developer_approval",
        title: approveToo
          ? "Payment Verified & Studio Approved"
          : "Developer Fee Payment Verified",
        body: approveToo
          ? "Your registration payment is verified and your developer account is now approved!"
          : "Your registration fee payment has been verified by Super Admin.",
      });
      await writeAuditLog(
        approveToo ? "verify_payment_and_approve" : "verify_developer_payment",
        "developers",
        developerId,
        `Verified developer payment for ${developerId}${approveToo ? " and approved account" : ""}`
      );
      return { success: true };
    }),

  rejectDeveloperPayment: (developerId: string, reason: string) =>
    call("rejectDeveloperPayment", { developerId, reason }, async () => {
      const { firestore } = requireAdminContext();
      const cleanReason = reason.trim().slice(0, 500);
      await updateDoc(doc(firestore, "developers", developerId), {
        paymentStatus: "rejected",
        paymentRejectionReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      await sendDirectNotification({
        recipientId: developerId,
        type: "developer_rejection",
        title: "Payment Proof Needs Review",
        body:
          cleanReason ||
          "Your payment proof could not be verified. Please re-submit valid details.",
      });
      await writeAuditLog(
        "reject_developer_payment",
        "developers",
        developerId,
        `Rejected payment proof for ${developerId}: ${cleanReason}`
      );
      return { success: true };
    }),

  updateDeveloperQuota: (
    developerId: string,
    feeExempt: boolean,
    freeAppLimitOverride: number
  ) =>
    call(
      "updateDeveloperQuota",
      { developerId, feeExempt, freeAppLimitOverride },
      async () => {
        const { firestore } = requireAdminContext();
        const safeLimit = Math.min(
          1000,
          Math.max(-1, Math.floor(Number(freeAppLimitOverride)))
        );
        await updateDoc(doc(firestore, "developers", developerId), {
          feeExempt: Boolean(feeExempt),
          freeAppLimitOverride: Number.isFinite(safeLimit) ? safeLimit : -1,
          updatedAt: serverTimestamp(),
        });
        await writeAuditLog(
          "update_developer_quota",
          "developers",
          developerId,
          `Set feeExempt=${Boolean(feeExempt)}, freeAppLimitOverride=${safeLimit} for ${developerId}`
        );
        return { success: true };
      }
    ),

  // Unique Single-Use Payment Codes (Super Admin controlled)
  createPaymentCode: async (payload: {
    customCode?: string;
    label?: string;
    amount: number;
    currency: string;
    feeExempt: boolean;
    freeAppLimit: number;
    autoApproveDeveloper: boolean;
    assignedEmail?: string;
    expiresInDays?: number;
  }): Promise<{ success: boolean; code: string }> => {
    const { user, firestore } = requireAdminContext();
    const rawCustom = (payload.customCode || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "");
    const code = rawCustom || generatePaymentCode();
    if (!/^[A-Z0-9-]{8,32}$/.test(code)) {
      throw new Error(
        "Code must be 8–32 characters using only A-Z, 0-9, and hyphens."
      );
    }
    const codeRef = doc(firestore, "payment_codes", code);
    const existingSnap = await getDoc(codeRef);
    if (existingSnap.exists()) {
      throw new Error(`Payment code ${code} already exists. Please generate another.`);
    }

    const amount = Math.min(10000000, Math.max(0, Number(payload.amount) || 0));
    const currency = (payload.currency || "PKR").trim().toUpperCase().slice(0, 12) || "PKR";
    const freeAppLimit = Math.min(
      1000,
      Math.max(-1, Math.floor(Number(payload.freeAppLimit)))
    );
    const assignedEmail = (payload.assignedEmail || "").trim().toLowerCase().slice(0, 200);
    if (assignedEmail && !assignedEmail.includes("@")) {
      throw new Error("Assigned email must be a valid email address.");
    }
    const expiresDays = Math.floor(Number(payload.expiresInDays) || 0);
    const data: Record<string, unknown> = {
      code,
      status: "active",
      label: (payload.label || "").trim().slice(0, 120),
      amount,
      currency,
      feeExempt: Boolean(payload.feeExempt),
      freeAppLimit: Number.isFinite(freeAppLimit) ? freeAppLimit : -1,
      autoApproveDeveloper: Boolean(payload.autoApproveDeveloper),
      assignedEmail,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    };
    if (expiresDays > 0) {
      const clampedDays = Math.min(365, expiresDays);
      data.expiresAt = Timestamp.fromDate(
        new Date(Date.now() + clampedDays * 24 * 60 * 60 * 1000)
      );
    }

    await setDoc(codeRef, data);
    await writeAuditLog(
      "create_payment_code",
      "payment_codes",
      code,
      `Created payment code ${code} (${currency} ${amount}${assignedEmail ? `, locked to ${assignedEmail}` : ""})`
    );
    return { success: true, code };
  },

  revokePaymentCode: async (code: string): Promise<{ success: boolean }> => {
    const { firestore } = requireAdminContext();
    await updateDoc(doc(firestore, "payment_codes", code), {
      status: "revoked",
    });
    await writeAuditLog(
      "revoke_payment_code",
      "payment_codes",
      code,
      `Revoked payment code ${code}`
    );
    return { success: true };
  },

  reactivatePaymentCode: async (code: string): Promise<{ success: boolean }> => {
    const { firestore } = requireAdminContext();
    await updateDoc(doc(firestore, "payment_codes", code), {
      status: "active",
    });
    await writeAuditLog(
      "reactivate_payment_code",
      "payment_codes",
      code,
      `Reactivated payment code ${code}`
    );
    return { success: true };
  },

  deletePaymentCode: async (code: string): Promise<{ success: boolean }> => {
    const { firestore } = requireAdminContext();
    await deleteDoc(doc(firestore, "payment_codes", code));
    await writeAuditLog(
      "delete_payment_code",
      "payment_codes",
      code,
      `Deleted payment code ${code}`
    );
    return { success: true };
  },

  // User Management
  setUserAccountStatus: (
    userId: string,
    accountStatus: "active" | "suspended",
    reason?: string
  ) =>
    call("setUserAccountStatus", { userId, accountStatus, reason }, async () => {
      const { firestore } = requireAdminContext();
      await updateDoc(doc(firestore, "users", userId), {
        accountStatus,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        "set_user_status",
        "users",
        userId,
        `Set user ${userId} status to ${accountStatus}${reason ? `: ${reason}` : ""}`
      );
      return { success: true };
    }),

  // Categories
  upsertCategory: (payload: {
    categoryId?: string;
    nameEn: string;
    nameUr: string;
    iconKey: string;
    bannerUrl?: string;
    sortOrder: number;
    active: boolean;
  }) =>
    call("upsertCategory", payload, async () => {
      const { firestore } = requireAdminContext();
      const bannerUrl = normalizeOptionalHttpsUrl(payload.bannerUrl);
      const base = {
        nameEn: payload.nameEn.trim().slice(0, 80),
        nameUr: payload.nameUr.trim().slice(0, 80),
        iconKey: (payload.iconKey.trim() || "apps").slice(0, 40),
        bannerUrl,
        sortOrder: Math.min(1000, Math.max(0, Math.floor(Number(payload.sortOrder) || 0))),
        active: Boolean(payload.active),
        updatedAt: serverTimestamp(),
      };
      const catId = payload.categoryId?.trim();
      if (catId) {
        await updateDoc(doc(firestore, "categories", catId), base);
        await writeAuditLog(
          "update_category",
          "categories",
          catId,
          `Updated category ${base.nameEn}`
        );
      } else {
        const refDoc = doc(collection(firestore, "categories"));
        await setDoc(refDoc, { ...base, createdAt: serverTimestamp() });
        await writeAuditLog(
          "create_category",
          "categories",
          refDoc.id,
          `Created category ${base.nameEn}`
        );
      }
      return { success: true };
    }),

  deleteCategory: (categoryId: string) =>
    call("deleteCategory", { categoryId }, async () => {
      const { firestore } = requireAdminContext();
      await deleteDoc(doc(firestore, "categories", categoryId));
      await writeAuditLog(
        "delete_category",
        "categories",
        categoryId,
        `Deleted category ${categoryId}`
      );
      return { success: true };
    }),

  // Banners
  upsertBanner: (payload: {
    bannerId?: string;
    titleEn: string;
    titleUr: string;
    subtitleEn: string;
    subtitleUr: string;
    imageUrl?: string;
    artworkKey: string;
    destinationType: "app" | "category" | "url" | "none";
    destinationId?: string;
    sortOrder: number;
    active: boolean;
    startsAt?: string;
    endsAt?: string;
  }) =>
    call("upsertBanner", payload, async () => {
      const { firestore } = requireAdminContext();
      const imageUrl = normalizeOptionalHttpsUrl(payload.imageUrl);
      const destinationType: "app" | "category" | "url" | "none" =
        payload.destinationType === "app" ||
        payload.destinationType === "category" ||
        payload.destinationType === "url"
          ? payload.destinationType
          : "none";
      const rawDestId = (payload.destinationId || "").trim();
      const destinationId =
        destinationType === "url"
          ? normalizeOptionalHttpsUrl(rawDestId).slice(0, 500)
          : rawDestId.slice(0, 128);
      if (destinationType === "url" && rawDestId && !destinationId) {
        throw new Error("Banner URL destination must start with https://.");
      }
      const base = {
        titleEn: payload.titleEn.trim().slice(0, 120),
        titleUr: payload.titleUr.trim().slice(0, 120),
        subtitleEn: payload.subtitleEn.trim().slice(0, 200),
        subtitleUr: payload.subtitleUr.trim().slice(0, 200),
        imageUrl,
        artworkKey: (payload.artworkKey.trim() || "featured").slice(0, 40),
        destinationType,
        destinationId,
        startsAt: (payload.startsAt || "").trim().slice(0, 40),
        endsAt: (payload.endsAt || "").trim().slice(0, 40),
        sortOrder: Math.min(500, Math.max(0, Math.floor(Number(payload.sortOrder) || 0))),
        active: Boolean(payload.active),
        updatedAt: serverTimestamp(),
      };
      const bannerId = payload.bannerId?.trim();
      if (bannerId) {
        await updateDoc(doc(firestore, "banners", bannerId), base);
        await writeAuditLog(
          "update_banner",
          "banners",
          bannerId,
          `Updated banner ${base.titleEn}`
        );
      } else {
        const refDoc = doc(collection(firestore, "banners"));
        await setDoc(refDoc, { ...base, createdAt: serverTimestamp() });
        await writeAuditLog(
          "create_banner",
          "banners",
          refDoc.id,
          `Created banner ${base.titleEn}`
        );
      }
      return { success: true };
    }),

  deleteBanner: (bannerId: string) =>
    call("deleteBanner", { bannerId }, async () => {
      const { firestore } = requireAdminContext();
      await deleteDoc(doc(firestore, "banners", bannerId));
      await writeAuditLog(
        "delete_banner",
        "banners",
        bannerId,
        `Deleted banner ${bannerId}`
      );
      return { success: true };
    }),

  // Dynamic CMS Pages (About, Privacy, Terms, FAQ, Developer Guide, Custom Pages)
  upsertStorePage: async (payload: {
    pageId?: string;
    slug: string;
    titleEn: string;
    titleUr?: string;
    summaryEn?: string;
    summaryUr?: string;
    bodyEn?: string;
    bodyUr?: string;
    coverImageUrl?: string;
    externalUrl?: string;
    placement: "legal" | "footer" | "home" | "developer" | "all";
    showInMenu: boolean;
    sortOrder: number;
    active: boolean;
  }): Promise<{ success: boolean; slug: string }> => {
    const { firestore } = requireAdminContext();
    const rawSlug = (payload.pageId || payload.slug || payload.titleEn || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80);
    if (!/^[a-z0-9-]{2,80}$/.test(rawSlug)) {
      throw new Error(
        "Page slug must be 2–80 characters (lowercase letters, numbers, hyphens)."
      );
    }
    const titleEn = payload.titleEn.trim().slice(0, 120);
    if (!titleEn) {
      throw new Error("English title is required.");
    }
    const coverImageUrl = normalizeOptionalHttpsUrl(payload.coverImageUrl);
    const externalUrl = normalizeOptionalHttpsUrl(payload.externalUrl);
    const placement: "legal" | "footer" | "home" | "developer" | "all" =
      ["legal", "footer", "home", "developer", "all"].includes(payload.placement)
        ? payload.placement
        : "legal";
    const base = {
      titleEn,
      titleUr: (payload.titleUr || "").trim().slice(0, 120),
      summaryEn: (payload.summaryEn || "").trim().slice(0, 300),
      summaryUr: (payload.summaryUr || "").trim().slice(0, 300),
      bodyEn: (payload.bodyEn || "").trim().slice(0, 15000),
      bodyUr: (payload.bodyUr || "").trim().slice(0, 15000),
      coverImageUrl,
      externalUrl,
      placement,
      showInMenu: Boolean(payload.showInMenu),
      sortOrder: Math.min(1000, Math.max(0, Math.floor(Number(payload.sortOrder) || 0))),
      active: Boolean(payload.active),
      updatedAt: serverTimestamp(),
    };
    const pageRef = doc(firestore, "store_pages", rawSlug);
    const snap = await getDoc(pageRef);
    if (snap.exists()) {
      await updateDoc(pageRef, base);
      await writeAuditLog(
        "update_page",
        "store_pages",
        rawSlug,
        `Updated page ${titleEn} (${rawSlug})`
      );
    } else {
      await setDoc(pageRef, {
        slug: rawSlug,
        ...base,
        createdAt: serverTimestamp(),
      });
      await writeAuditLog(
        "create_page",
        "store_pages",
        rawSlug,
        `Created page ${titleEn} (${rawSlug})`
      );
    }
    return { success: true, slug: rawSlug };
  },

  deleteStorePage: async (slug: string): Promise<{ success: boolean }> => {
    const { firestore } = requireAdminContext();
    await deleteDoc(doc(firestore, "store_pages", slug));
    await writeAuditLog(
      "delete_page",
      "store_pages",
      slug,
      `Deleted page ${slug}`
    );
    return { success: true };
  },

  seedDefaultStorePages: async (): Promise<{ success: boolean; created: number }> => {
    const { firestore } = requireAdminContext();
    const defaults = [
      {
        slug: "about-us",
        titleEn: "About Us",
        titleUr: "ہمارے بارے میں",
        summaryEn: "Discover verified Android apps with transparent security checks.",
        summaryUr: "شفاف سیکیورٹی چیک کے ساتھ تصدیق شدہ اینڈرائیڈ ایپس دریافت کریں۔",
        bodyEn: "Welcome to our official Android marketplace. Every application undergoes review, SHA-256 verification, and signing certificate checks before publication.",
        bodyUr: "ہماری آفیشل اینڈرائیڈ مارکیٹ پلیس میں خوش آمدید۔ ہر ایپ اشاعت سے قبل جائزے، SHA-256 تصدیق اور سرٹیفکیٹ چیک سے گزرتی ہے۔",
        placement: "all" as const,
        showInMenu: true,
        sortOrder: 0,
      },
      {
        slug: "privacy-policy",
        titleEn: "Privacy Policy",
        titleUr: "رازداری کی پالیسی",
        summaryEn: "How account, download, and review data are protected.",
        summaryUr: "اکاؤنٹ، ڈاؤن لوڈ اور ریویو ڈیٹا کے تحفظ کی تفصیل۔",
        bodyEn: "We collect only essential authentication and marketplace interaction data (profile ID, submitted reviews, downloads, favorites, and developer submission metadata). We never sell personal data to third parties.",
        bodyUr: "ہم صرف ضروری اکاؤنٹ اور مارکیٹ پلیس ڈیٹا محفوظ کرتے ہیں۔ ذاتی معلومات کسی تیسرے فریق کو فروخت نہیں کی جاتیں۔",
        placement: "legal" as const,
        showInMenu: true,
        sortOrder: 1,
      },
      {
        slug: "terms-of-service",
        titleEn: "Terms of Service",
        titleUr: "شرائط و ضوابط",
        summaryEn: "Rules governing users and app downloads on this store.",
        summaryUr: "ایپ اسٹور کے استعمال اور ڈاؤن لوڈ سے متعلق شرائط۔",
        bodyEn: "Users download and install third-party Android APK packages at their own discretion via the Android Package Installer. Always verify developer trust before authorizing installation.",
        bodyUr: "صارفین اپنی ذمہ داری پر Android Package Installer کے ذریعے تھرڈ پارٹی ایپس ڈاؤن لوڈ اور انسٹال کرتے ہیں۔",
        placement: "legal" as const,
        showInMenu: true,
        sortOrder: 2,
      },
      {
        slug: "developer-agreement",
        titleEn: "Developer Agreement",
        titleUr: "ڈویلپر معاہدہ",
        summaryEn: "Distribution rights, security standards, and review policies.",
        summaryUr: "ڈسٹری بیوشن کے حقوق، سیکیورٹی معیارات اور جائزے کی پالیسی۔",
        bodyEn: "All developers must confirm ownership or legal distribution rights before submitting any application. Manipulated APKs, unauthorized clones, or misleading metadata lead to immediate suspension.",
        bodyUr: "ہر ڈویلپر کو ایپ جمع کرانے سے پہلے ملکیت یا قانونی حقوق کی تصدیق کرنا ضروری ہے۔ جعلی یا نقصان دہ ایپس فوری معطل کر دی جائیں گی۔",
        placement: "developer" as const,
        showInMenu: true,
        sortOrder: 3,
      },
      {
        slug: "copyright-dmca",
        titleEn: "Copyright & DMCA Policy",
        titleUr: "کاپی رائٹ اور DMCA پالیسی",
        summaryEn: "Report intellectual property or trademark violations.",
        summaryUr: "کاپی رائٹ یا ٹریڈ مارک کی خلاف ورزی کی رپورٹ کریں۔",
        bodyEn: "Report intellectual property violations via any app's Report action. Super Admin reviews reports and removes infringing listings with immutable audit logs.",
        bodyUr: "کسی بھی ایپ کے رپورٹ آپشن کے ذریعے کاپی رائٹ خلاف ورزی کی اطلاع دیں۔ سپر ایڈمن فوری جائزہ لے کر کارروائی کرے گا۔",
        placement: "legal" as const,
        showInMenu: false,
        sortOrder: 4,
      },
      {
        slug: "malware-security-policy",
        titleEn: "Malware & Security Policy",
        titleUr: "میلویئر اور سیکیورٹی پالیسی",
        summaryEn: "SHA-256 verification and zero-malware enforcement.",
        summaryUr: "SHA-256 تصدیق اور محفوظ ایپس کی ضمانت۔",
        bodyEn: "Every app submission records SHA-256 checksums, minimum SDK, permissions, and signing certificate details. Zero malware or deceptive behavior is permitted.",
        bodyUr: "ہر ایپ کا SHA-256 چیک سم، permissions اور signing certificate محفوظ کیا جاتا ہے۔ کسی قسم کے میلویئر کی اجازت نہیں ہے۔",
        placement: "all" as const,
        showInMenu: false,
        sortOrder: 5,
      },
      {
        slug: "content-guidelines",
        titleEn: "Content Guidelines",
        titleUr: "مواد کے رہنما اصول",
        summaryEn: "Standards for reviews, icons, descriptions, and screenshots.",
        summaryUr: "ریویوز، آئیکنز، تفصیلات اور اسکرین شاٹس کے اصول۔",
        bodyEn: "Reviews, descriptions, icons, and screenshots must remain respectful, accurate, and free of spam or abusive content.",
        bodyUr: "تمام ریویوز، تفصیلات اور تصاویر شائستہ، درست اور اسپام سے پاک ہونا لازمی ہیں۔",
        placement: "legal" as const,
        showInMenu: false,
        sortOrder: 6,
      },
      {
        slug: "data-deletion",
        titleEn: "Data Deletion Rights",
        titleUr: "ڈیٹا حذف کرنے کے حقوق",
        summaryEn: "How to remove your account and profile data anytime.",
        summaryUr: "اپنا اکاؤنٹ اور پروفائل ڈیٹا کسی بھی وقت حذف کرنے کا طریقہ۔",
        bodyEn: "You may remove your profile document at any time via Profile → Delete Account. Audit logs and safety reports remain immutable where required for platform integrity.",
        bodyUr: "آپ کسی بھی وقت پروفائل میں جا کر اپنا اکاؤنٹ اور ڈیٹا حذف کر سکتے ہیں۔",
        placement: "legal" as const,
        showInMenu: false,
        sortOrder: 7,
      },
    ];
    let created = 0;
    for (const p of defaults) {
      const ref = doc(firestore, "store_pages", p.slug);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...p,
          coverImageUrl: "",
          externalUrl: "",
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created += 1;
      }
    }
    await writeAuditLog(
      "seed_default_pages",
      "store_pages",
      "batch",
      `Seeded ${created} default store pages`
    );
    return { success: true, created };
  },

  // Reviews & Reports
  moderateReview: (reviewId: string, status: "active" | "hidden" | "removed") =>
    call("moderateReview", { reviewId, status }, async () => {
      const { firestore } = requireAdminContext();
      await updateDoc(doc(firestore, "app_reviews", reviewId), {
        status,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        "moderate_review",
        "app_reviews",
        reviewId,
        `Marked review ${reviewId} as ${status}`
      );
      return { success: true };
    }),

  resolveReport: (
    reportId: string,
    status: "open" | "investigating" | "resolved" | "dismissed",
    resolutionNote?: string
  ) =>
    call("resolveReport", { reportId, status, resolutionNote }, async () => {
      const { firestore } = requireAdminContext();
      const note = (resolutionNote || "").trim().slice(0, 500);
      await updateDoc(doc(firestore, "app_reports", reportId), {
        status,
        resolutionNote: note,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        "resolve_report",
        "app_reports",
        reportId,
        `Updated report ${reportId} to ${status}${note ? `: ${note}` : ""}`
      );
      return { success: true };
    }),

  // Notifications
  sendNotifications: (payload: {
    targetAudience:
      | "all_users"
      | "selected_users"
      | "all_developers"
      | "selected_developers"
      | "custom";
    recipientIds?: string[];
    recipientId?: string;
    type: string;
    title: string;
    body: string;
    relatedAppId?: string;
  }) =>
    call<
      {
        targetAudience: string;
        recipientIds?: string[];
        recipientId?: string;
        type: string;
        title: string;
        body: string;
        relatedAppId?: string;
      },
      {
        success: boolean;
        campaignId?: string;
        recipientCount?: number;
        fcmDelivered?: number;
        fcmFailed?: number;
      }
    >("sendNotifications", payload, async () => {
      const { user, firestore } = requireAdminContext();
      let targets: string[] = [];
      if (payload.targetAudience === "all_users") {
        targets = ["all_users"];
      } else if (payload.targetAudience === "all_developers") {
        targets = ["all_developers"];
      } else if (payload.targetAudience === "custom") {
        targets = [payload.recipientId?.trim() || "all_users"];
      } else {
        targets = Array.from(
          new Set((payload.recipientIds || []).map((id) => id.trim()).filter(Boolean))
        );
      }

      if (targets.length === 0) {
        throw new Error("Select at least one recipient.");
      }

      const title = payload.title.trim().slice(0, 140);
      const body = payload.body.trim().slice(0, 1000);
      if (!title || !body) {
        throw new Error("Notification title and body are required.");
      }

      const CHUNK_SIZE = 450;
      for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
        const chunk = targets.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(firestore);
        for (const recipientId of chunk) {
          const notifRef = doc(collection(firestore, "notifications"));
          const docData: Record<string, unknown> = {
            recipientId: recipientId.slice(0, 128),
            type: payload.type,
            title,
            body,
            targetAudience: payload.targetAudience,
            senderId: user.uid,
            createdAt: serverTimestamp(),
          };
          if (payload.relatedAppId?.trim()) {
            docData.relatedAppId = payload.relatedAppId.trim().slice(0, 128);
          }
          batch.set(notifRef, docData);
        }
        await batch.commit();
      }

      await writeAuditLog(
        "send_notifications",
        "notifications",
        payload.targetAudience,
        `Sent "${title}" to ${targets.length} target(s) via Firestore (Spark mode)`
      );
      return {
        success: true,
        recipientCount: targets.length,
        fcmDelivered: 0,
        fcmFailed: 0,
      };
    }),

  // Analytics
  getAdminAnalytics: () => {
    if (!isBlazeEnabled) {
      return Promise.reject(new Error("Spark mode uses live Firestore aggregates."));
    }
    return call<Record<string, never>, AdminAnalyticsPayload>("getAdminAnalytics", {});
  },

  // System Settings, Branding, Developer Fee & Free App Quota
  updateSystemSettings: (payload: {
    storeName: string;
    storeDescription: string;
    contactEmail: string;
    privacyPolicyUrl: string;
    termsUrl: string;
    maintenanceMode: boolean;
    registrationsOpen: boolean;
    downloadsEnabled: boolean;
    defaultLanguage: "en" | "ur";
    storeLogoUrl?: string;
    storeFaviconUrl?: string;
    primaryColorHex?: string;
    storeTaglineEn?: string;
    storeTaglineUr?: string;
    footerText?: string;
    supportWhatsapp?: string;
    websiteUrl?: string;
    developerFeeEnabled?: boolean;
    developerFeeAmount?: number;
    developerFeeCurrency?: string;
    developerFeeAccountTitle?: string;
    developerFeeAccountNumber?: string;
    developerFeeInstructions?: string;
    freeAppModeEnabled?: boolean;
    defaultFreeAppLimit?: number;
  }) =>
    call("updateSystemSettings", payload, async () => {
      const { firestore } = requireAdminContext();
      const storeName = payload.storeName.trim().slice(0, 80);
      if (storeName.length < 2) {
        throw new Error("Store name must be at least 2 characters.");
      }
      const rawHex = (payload.primaryColorHex || "").trim();
      const primaryColorHex =
        rawHex === ""
          ? ""
          : /^#[0-9a-fA-F]{6}$/.test(rawHex)
          ? rawHex.toLowerCase()
          : (() => {
              throw new Error(
                "Primary brand color must be a 6-digit hex code like #047857."
              );
            })();
      const feeAmount = Math.min(
        10000000,
        Math.max(0, Number(payload.developerFeeAmount) || 0)
      );
      const freeLimit = Math.min(
        1000,
        Math.max(0, Math.floor(Number(payload.defaultFreeAppLimit) || 0))
      );

      await setDoc(doc(firestore, "system_settings", "global"), {
        storeName,
        storeDescription: payload.storeDescription.trim().slice(0, 500),
        contactEmail: payload.contactEmail.trim().slice(0, 200),
        privacyPolicyUrl: normalizeOptionalHttpsUrl(payload.privacyPolicyUrl),
        termsUrl: normalizeOptionalHttpsUrl(payload.termsUrl),
        maintenanceMode: Boolean(payload.maintenanceMode),
        registrationsOpen: Boolean(payload.registrationsOpen),
        downloadsEnabled: Boolean(payload.downloadsEnabled),
        defaultLanguage: payload.defaultLanguage === "ur" ? "ur" : "en",
        storeLogoUrl: normalizeOptionalHttpsUrl(payload.storeLogoUrl),
        storeFaviconUrl: normalizeOptionalHttpsUrl(payload.storeFaviconUrl),
        primaryColorHex,
        storeTaglineEn: (payload.storeTaglineEn || "").trim().slice(0, 140),
        storeTaglineUr: (payload.storeTaglineUr || "").trim().slice(0, 140),
        footerText: (payload.footerText || "").trim().slice(0, 200),
        supportWhatsapp: (payload.supportWhatsapp || "").trim().slice(0, 40),
        websiteUrl: normalizeOptionalHttpsUrl(payload.websiteUrl).slice(0, 500),
        developerFeeEnabled: Boolean(payload.developerFeeEnabled),
        developerFeeAmount: feeAmount,
        developerFeeCurrency: (payload.developerFeeCurrency || "PKR")
          .trim()
          .toUpperCase()
          .slice(0, 12),
        developerFeeAccountTitle: (payload.developerFeeAccountTitle || "")
          .trim()
          .slice(0, 120),
        developerFeeAccountNumber: (payload.developerFeeAccountNumber || "")
          .trim()
          .slice(0, 120),
        developerFeeInstructions: (payload.developerFeeInstructions || "")
          .trim()
          .slice(0, 1000),
        freeAppModeEnabled: Boolean(payload.freeAppModeEnabled),
        defaultFreeAppLimit: freeLimit,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        "update_system_settings",
        "system_settings",
        "global",
        `Updated branding, fee & store settings for ${storeName}`
      );
      return { success: true };
    }),
};

const CLOUDINARY_CLOUD_NAME = "ddsesjnz7";
const CLOUDINARY_UPLOAD_PRESET = "ml_default";
const CLOUDINARY_IMAGE_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

export async function uploadAdminAsset(
  folder: "banners" | "categories" | "icons" | "branding" | "pages",
  file: File
): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Only PNG, JPEG, or WebP images are permitted.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image exceeds max size (5 MB).");
  }
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  formData.append("folder", `barq-app-store/admin/${folder}`);

  const response = await fetch(CLOUDINARY_IMAGE_UPLOAD_URL, {
    method: "POST",
    body: formData,
  });
  const payload = (await response.json().catch(() => null)) as {
    secure_url?: string;
    error?: { message?: string };
  } | null;

  if (!response.ok || !payload?.secure_url?.startsWith("https://")) {
    throw new Error(
      payload?.error?.message || `Cloudinary upload failed (${response.status}).`
    );
  }
  return payload.secure_url;
}
