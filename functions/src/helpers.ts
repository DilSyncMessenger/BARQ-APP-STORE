import * as admin from "firebase-admin";
import { getFirestore, FieldValue, Transaction } from "firebase-admin/firestore";
import { CallableRequest, HttpsError } from "firebase-functions/v2/https";

if (admin.apps.length === 0) {
  admin.initializeApp();
}

export const DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID ||
  "ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603";

export const ENFORCE_APP_CHECK = process.env.ENFORCE_APP_CHECK === "true";

export const db = getFirestore(DATABASE_ID);
export const authAdmin = admin.auth();
export const storageAdmin = admin.storage();
export const messagingAdmin = admin.messaging();

export type UserRole =
  | "super_admin"
  | "admin"
  | "developer"
  | "user"
  | "guest";

const CONFIGURED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

export const DEFAULT_CALLABLE_OPTS = {
  cors: CONFIGURED_ORIGINS.length > 0 ? CONFIGURED_ORIGINS : true,
  enforceAppCheck: ENFORCE_APP_CHECK,
  maxInstances: 20,
} as const;

export interface AuthContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  roleClaim?: string;
}

export function requireAuth(request: CallableRequest<unknown>): AuthContext {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError(
      "unauthenticated",
      "Authentication is required to perform this action."
    );
  }
  const token = request.auth.token;
  return {
    uid: request.auth.uid,
    email: typeof token.email === "string" ? token.email.toLowerCase() : "",
    emailVerified: token.email_verified === true,
    displayName:
      typeof token.name === "string" && token.name.trim().length > 0
        ? token.name.trim()
        : "User",
    roleClaim: typeof token.role === "string" ? token.role : undefined,
  };
}

export function requireVerifiedEmail(
  request: CallableRequest<unknown>
): AuthContext {
  const ctx = requireAuth(request);
  if (!ctx.email || !ctx.emailVerified) {
    throw new HttpsError(
      "failed-precondition",
      "A verified email address is required for this operation."
    );
  }
  return ctx;
}

export function getConfiguredSuperAdminEmail(): string {
  const email = (process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  if (!email) {
    throw new HttpsError(
      "failed-precondition",
      "SUPER_ADMIN_EMAIL is not configured in the server environment."
    );
  }
  return email;
}

export async function isSuperAdminUser(ctx: AuthContext): Promise<boolean> {
  if (ctx.roleClaim === "super_admin") {
    return true;
  }
  const adminDoc = await db.collection("admin_users").doc(ctx.uid).get();
  return adminDoc.exists && adminDoc.data()?.level === "super_admin";
}

export async function requireSuperAdmin(
  request: CallableRequest<unknown>
): Promise<AuthContext> {
  const ctx = requireVerifiedEmail(request);
  if (!(await isSuperAdminUser(ctx))) {
    throw new HttpsError(
      "permission-denied",
      "Super Admin privileges are required."
    );
  }
  return ctx;
}

export async function requireAdmin(
  request: CallableRequest<unknown>
): Promise<AuthContext> {
  const ctx = requireVerifiedEmail(request);
  if (ctx.roleClaim === "super_admin" || ctx.roleClaim === "admin") {
    return ctx;
  }
  const adminDoc = await db.collection("admin_users").doc(ctx.uid).get();
  const level = adminDoc.data()?.level;
  if (adminDoc.exists && (level === "super_admin" || level === "admin" || level === "moderator")) {
    return ctx;
  }
  throw new HttpsError("permission-denied", "Admin privileges are required.");
}

export async function requireApprovedDeveloper(
  request: CallableRequest<unknown>
): Promise<{ ctx: AuthContext; developerData: FirebaseFirestore.DocumentData }> {
  const ctx = requireVerifiedEmail(request);
  const devDoc = await db.collection("developers").doc(ctx.uid).get();
  if (!devDoc.exists) {
    throw new HttpsError(
      "failed-precondition",
      "Developer registration is required before submitting applications."
    );
  }
  const devData = devDoc.data() || {};
  const status = devData.status || devData.accountStatus;
  if (status !== "approved") {
    throw new HttpsError(
      "permission-denied",
      `Developer account is currently '${status}'. Only approved developers can manage applications.`
    );
  }
  return { ctx, developerData: devData };
}

export async function requireNotSuspended(ctx: AuthContext): Promise<void> {
  const userSnap = await db.collection("users").doc(ctx.uid).get();
  if (userSnap.exists && userSnap.data()?.accountStatus === "suspended") {
    throw new HttpsError(
      "permission-denied",
      "Your account has been suspended and cannot perform this action."
    );
  }
}

const SAFE_APK_PATH_REGEX =
  /^apks\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9._-]+\.apk)$/i;

export function isValidApkStoragePath(
  path: string,
  expectedDeveloperId?: string
): boolean {
  if (!path || path.length > 500) return false;
  if (path.includes("..") || path.includes("\\") || path.startsWith("/")) {
    return false;
  }
  const match = path.match(SAFE_APK_PATH_REGEX);
  if (!match) return false;
  if (expectedDeveloperId && match[1] !== expectedDeveloperId) {
    return false;
  }
  return true;
}

/**
 * Atomic per-user, per-action fixed-window rate limiter stored in server-only
 * `rate_limits` collection to mitigate spam, abuse, and download/review flooding.
 */
export async function enforceRateLimit(
  uid: string,
  action: string,
  maxRequests: number,
  windowMs: number
): Promise<void> {
  const safeKey = `${uid}_${action}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  const limitRef = db.collection("rate_limits").doc(safeKey);
  const now = Date.now();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(limitRef);
    const data = snap.data() || {};
    const windowStart = Number(data.windowStart || 0);
    const count = Number(data.count || 0);

    if (!snap.exists || now - windowStart >= windowMs) {
      tx.set(limitRef, {
        uid,
        action,
        windowStart: now,
        count: 1,
        updatedAt: serverNow(),
      });
      return;
    }

    if (count >= maxRequests) {
      throw new HttpsError(
        "resource-exhausted",
        `Rate limit exceeded for ${action}. Please wait and try again.`
      );
    }

    tx.update(limitRef, {
      count: count + 1,
      updatedAt: serverNow(),
    });
  });
}

export function isValidId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    id.length >= 1 &&
    id.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(id)
  );
}

export function requireId(value: unknown, fieldName: string): string {
  if (!isValidId(value)) {
    throw new HttpsError("invalid-argument", `Invalid ${fieldName}.`);
  }
  return value;
}

export function requireString(
  value: unknown,
  fieldName: string,
  minLen: number,
  maxLen: number
): string {
  if (typeof value !== "string") {
    throw new HttpsError("invalid-argument", `${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw new HttpsError(
      "invalid-argument",
      `${fieldName} must be between ${minLen} and ${maxLen} characters.`
    );
  }
  return trimmed;
}

export function optionalString(
  value: unknown,
  maxLen: number
): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

export function safeHttpsUrl(value: unknown, fieldName: string): string {
  const raw = optionalString(value, 1500);
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") {
      throw new HttpsError(
        "invalid-argument",
        `${fieldName} must use HTTPS.`
      );
    }
    if (parsed.username || parsed.password) {
      throw new HttpsError(
        "invalid-argument",
        `${fieldName} must not include embedded credentials.`
      );
    }
    return parsed.toString();
  } catch (err) {
    if (err instanceof HttpsError) throw err;
    throw new HttpsError("invalid-argument", `Invalid URL for ${fieldName}.`);
  }
}

export function isValidPackageName(pkg: string): boolean {
  return (
    pkg.length >= 3 &&
    pkg.length <= 150 &&
    /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(pkg)
  );
}

export function safePackageId(pkg: string): string {
  return pkg.trim().toLowerCase().replace(/\./g, "_");
}

export function requireSha256(value: unknown): string {
  const sha = optionalString(value, 128).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sha)) {
    throw new HttpsError(
      "invalid-argument",
      "A valid 64-character hexadecimal SHA-256 checksum is required."
    );
  }
  return sha;
}

export function serverNow(): FieldValue {
  return FieldValue.serverTimestamp();
}

export async function writeAuditLog(
  tx: Transaction | null,
  params: {
    actorId: string;
    actorEmail?: string;
    action: string;
    targetCollection: string;
    targetId: string;
    summary: string;
  }
): Promise<void> {
  const ref = db.collection("audit_logs").doc();
  const payload = {
    actorId: params.actorId,
    actorEmail: (params.actorEmail || "").slice(0, 200),
    action: params.action.slice(0, 80),
    targetCollection: params.targetCollection.slice(0, 60),
    targetId: params.targetId.slice(0, 128),
    summary: params.summary.slice(0, 500),
    createdAt: serverNow(),
  };
  if (tx) {
    tx.set(ref, payload);
  } else {
    await ref.set(payload);
  }
}

export function writeApprovalHistory(
  tx: Transaction,
  params: {
    appId: string;
    appName: string;
    developerId: string;
    previousStatus: string;
    newStatus: string;
    reason?: string;
    actorId: string;
    actorEmail?: string;
  }
): void {
  const ref = db.collection("approval_history").doc();
  tx.set(ref, {
    appId: params.appId.slice(0, 128),
    appName: params.appName.slice(0, 100),
    developerId: params.developerId.slice(0, 128),
    previousStatus: params.previousStatus.slice(0, 40),
    newStatus: params.newStatus.slice(0, 40),
    reason: (params.reason || "").slice(0, 500),
    actorId: params.actorId.slice(0, 128),
    actorEmail: (params.actorEmail || "").slice(0, 200),
    createdAt: serverNow(),
  });
}

export type NotificationType =
  | "new_app"
  | "app_update"
  | "featured_app"
  | "developer_approval"
  | "developer_rejection"
  | "app_approval"
  | "app_rejection"
  | "security_alert"
  | "maintenance_alert"
  | "developer_announcement"
  | "approval"
  | "rejection";

export const PREFERENCE_KEY_BY_TYPE: Record<NotificationType, string> = {
  new_app: "newApps",
  app_update: "appUpdates",
  featured_app: "featuredApps",
  developer_approval: "developerStatus",
  developer_rejection: "developerStatus",
  app_approval: "appStatus",
  app_rejection: "appStatus",
  security_alert: "securityAlerts",
  maintenance_alert: "maintenanceAlerts",
  developer_announcement: "featuredApps",
  approval: "appStatus",
  rejection: "appStatus",
};

export function writeNotification(
  tx: Transaction,
  params: {
    recipientId: string;
    type: NotificationType;
    title: string;
    body: string;
    relatedAppId?: string;
    targetAudience?: string;
    campaignId?: string;
    senderId: string;
  }
): string {
  const ref = db.collection("notifications").doc();
  const payload: Record<string, unknown> = {
    recipientId: params.recipientId.slice(0, 128),
    type: params.type,
    title: params.title.slice(0, 140),
    body: params.body.slice(0, 1000),
    relatedAppId: (params.relatedAppId || "").slice(0, 128),
    senderId: params.senderId.slice(0, 128),
    createdAt: serverNow(),
  };
  if (params.targetAudience) {
    payload.targetAudience = params.targetAudience.slice(0, 40);
  }
  if (params.campaignId) {
    payload.campaignId = params.campaignId.slice(0, 128);
  }
  tx.set(ref, payload);
  return ref.id;
}

export async function dispatchFcmToTopicSafe(params: {
  topic: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedAppId?: string;
  notificationId?: string;
}): Promise<string> {
  try {
    return await messagingAdmin.send({
      topic: params.topic,
      notification: { title: params.title.slice(0, 140), body: params.body.slice(0, 240) },
      data: {
        type: params.type,
        relatedAppId: (params.relatedAppId || "").slice(0, 128),
        notificationId: (params.notificationId || "").slice(0, 128),
      },
      android: {
        priority: params.type === "security_alert" || params.type === "maintenance_alert" ? "high" : "normal",
      },
    });
  } catch (err) {
    console.warn(`FCM topic '${params.topic}' dispatch skipped:`, err);
    return "";
  }
}

export async function dispatchFcmToUsersSafe(params: {
  userIds: string[];
  type: NotificationType;
  title: string;
  body: string;
  relatedAppId?: string;
  notificationId?: string;
}): Promise<{ deliveredCount: number; failedCount: number }> {
  const uniqueIds = Array.from(new Set(params.userIds.filter((id) => isValidId(id))));
  const prefKey = PREFERENCE_KEY_BY_TYPE[params.type];
  const isCritical = params.type === "security_alert";
  const tokens: string[] = [];

  for (const uid of uniqueIds) {
    try {
      const userSnap = await db.collection("users").doc(uid).get();
      const prefs = (userSnap.data()?.notificationPrefs || {}) as Record<string, unknown>;
      if (!isCritical) {
        if (prefs.pushEnabled === false) continue;
        if (prefs[prefKey] === false) continue;
      }
      const devicesSnap = await db
        .collection("users")
        .doc(uid)
        .collection("devices")
        .limit(10)
        .get();
      devicesSnap.forEach((doc) => {
        const token = doc.data()?.token;
        if (typeof token === "string" && token.length >= 20) {
          tokens.push(token);
        }
      });
    } catch (err) {
      console.warn(`Skipping FCM lookup for user ${uid}:`, err);
    }
  }

  if (tokens.length === 0) {
    return { deliveredCount: 0, failedCount: 0 };
  }

  let deliveredCount = 0;
  let failedCount = 0;
  // FCM multicast accepts up to 500 tokens per batch
  for (let i = 0; i < tokens.length; i += 500) {
    const batchTokens = tokens.slice(i, i + 500);
    try {
      const res = await messagingAdmin.sendEachForMulticast({
        tokens: batchTokens,
        notification: {
          title: params.title.slice(0, 140),
          body: params.body.slice(0, 240),
        },
        data: {
          type: params.type,
          relatedAppId: (params.relatedAppId || "").slice(0, 128),
          notificationId: (params.notificationId || "").slice(0, 128),
        },
        android: {
          priority: isCritical || params.type === "maintenance_alert" ? "high" : "normal",
        },
      });
      deliveredCount += res.successCount;
      failedCount += res.failureCount;
    } catch (err) {
      console.warn("FCM multicast batch failed:", err);
      failedCount += batchTokens.length;
    }
  }

  return { deliveredCount, failedCount };
}

