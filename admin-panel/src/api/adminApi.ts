import { httpsCallable } from "firebase/functions";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { functions, storage } from "../firebase";
import type { AdminAnalyticsPayload } from "../types";

function requireFunctions() {
  if (!functions) {
    throw new Error("Firebase Functions is not configured.");
  }
  return functions;
}

async function call<TReq, TRes = { success: boolean }>(
  name: string,
  payload: TReq
): Promise<TRes> {
  const fn = httpsCallable<TReq, TRes>(requireFunctions(), name);
  const res = await fn(payload);
  return res.data;
}

export const adminApi = {
  // Bootstrap & Admin Roles
  bootstrapSuperAdmin: () => call<Record<string, never>>("bootstrapSuperAdmin", {}),
  manageAdminRole: (payload: {
    targetUid: string;
    action: "grant" | "revoke";
    level: "super_admin" | "admin" | "moderator";
  }) => call("manageAdminRole", payload),
  updateAdminMfaPolicy: (payload: { adminId: string; mfaRequired: boolean }) =>
    call("updateAdminMfaPolicy", payload),

  // App Lifecycle
  approveApplication: (appId: string) =>
    call("approveApplication", { appId }),
  rejectApplication: (appId: string, reason: string) =>
    call("rejectApplication", { appId, reason }),
  requestAppChanges: (appId: string, reason: string) =>
    call("requestAppChanges", { appId, reason }),
  scanApkArtifact: (appId: string) =>
    call<{ appId: string }, { success: boolean; scan: Record<string, unknown> }>(
      "scanApkArtifact",
      { appId }
    ),
  publishApplication: (appId: string) =>
    call("publishApplication", { appId }),
  unpublishApplication: (appId: string, reason?: string) =>
    call("unpublishApplication", { appId, reason }),
  suspendApplication: (appId: string, reason: string) =>
    call("suspendApplication", { appId, reason }),
  restoreApplication: (
    appId: string,
    targetStatus: "approved" | "published",
    reason?: string
  ) => call("restoreApplication", { appId, targetStatus, reason }),
  updateAppMetadata: (payload: {
    appId: string;
    appName?: string;
    shortDescription?: string;
    fullDescription?: string;
    whatsNew?: string;
    categoryId?: string;
    categoryName?: string;
    privacyPolicyUrl?: string;
    supportEmail?: string;
    featured?: boolean;
    trending?: boolean;
    recommended?: boolean;
  }) => call("updateAppMetadata", payload),

  // Developer Management
  approveDeveloper: (developerId: string) =>
    call("approveDeveloper", { developerId }),
  rejectDeveloper: (developerId: string, reason: string) =>
    call("rejectDeveloper", { developerId, reason }),
  suspendDeveloper: (developerId: string, reason: string) =>
    call("suspendDeveloper", { developerId, reason }),
  reactivateDeveloper: (developerId: string) =>
    call("reactivateDeveloper", { developerId }),

  // User Management
  setUserAccountStatus: (
    userId: string,
    accountStatus: "active" | "suspended",
    reason?: string
  ) => call("setUserAccountStatus", { userId, accountStatus, reason }),

  // Categories
  upsertCategory: (payload: {
    categoryId?: string;
    nameEn: string;
    nameUr: string;
    iconKey: string;
    bannerUrl?: string;
    sortOrder: number;
    active: boolean;
  }) => call("upsertCategory", payload),
  deleteCategory: (categoryId: string) =>
    call("deleteCategory", { categoryId }),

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
  }) => call("upsertBanner", payload),
  deleteBanner: (bannerId: string) => call("deleteBanner", { bannerId }),

  // Reviews & Reports
  moderateReview: (reviewId: string, status: "active" | "hidden" | "removed") =>
    call("moderateReview", { reviewId, status }),
  resolveReport: (
    reportId: string,
    status: "open" | "investigating" | "resolved" | "dismissed",
    resolutionNote?: string
  ) => call("resolveReport", { reportId, status, resolutionNote }),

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
    >("sendNotifications", payload),

  // Analytics
  getAdminAnalytics: () =>
    call<Record<string, never>, AdminAnalyticsPayload>("getAdminAnalytics", {}),

  // System Settings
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
  }) => call("updateSystemSettings", payload),
};

export async function uploadAdminAsset(
  folder: "banners" | "categories",
  file: File
): Promise<string> {
  if (!storage) {
    throw new Error("Firebase Storage is not configured.");
  }
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const storageRef = ref(storage, `${folder}/${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}
