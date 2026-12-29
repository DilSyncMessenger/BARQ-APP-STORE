import { httpsCallable } from "firebase/functions";
import {
  getDownloadURL,
  ref,
  uploadBytes,
  uploadBytesResumable,
  type UploadTask,
} from "firebase/storage";
import { functions, storage } from "../firebase";
import type { DeveloperAnalyticsPayload } from "../types";

const MAX_APK_BYTES = 250 * 1024 * 1024; // 250 MB
const MIN_APK_BYTES = 1024; // 1 KB

function requireFunctions() {
  if (!functions) throw new Error("Firebase Functions is not configured.");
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

export const developerApi = {
  registerDeveloper: (payload: {
    fullName: string;
    developerName: string;
    mobileNumber?: string;
    country: string;
    description: string;
    website?: string;
    profileImageUrl?: string;
  }) => call("registerDeveloper", payload),

  updateDeveloperProfile: (payload: {
    fullName: string;
    developerName: string;
    mobileNumber?: string;
    country: string;
    description: string;
    website?: string;
    profileImageUrl?: string;
  }) => call("updateDeveloperProfile", payload),

  requestDeveloperDeletion: (reason: string) =>
    call("requestDeveloperDeletion", { reason }),

  createApplication: (payload: {
    appName: string;
    packageName: string;
    categoryId: string;
    categoryName: string;
    appIconUrl?: string;
    screenshots?: string[];
    shortDescription: string;
    fullDescription: string;
    whatsNew?: string;
    versionName: string;
    versionCode: number;
    minimumSdk: number;
    apkDownloadUrl?: string;
    apkStoragePath: string;
    apkSha256: string;
    signingCertificateFingerprint?: string;
    fileSize: number;
    privacyPolicyUrl?: string;
    supportEmail?: string;
    permissionsList?: string[];
    rightsConfirmed: boolean;
  }) => call<typeof payload, { success: boolean; appId: string }>("createApplication", payload),

  submitApplication: (appId: string) =>
    call("submitApplication", { appId }),

  scanApkArtifact: (appId: string) =>
    call<
      { appId: string },
      {
        success: boolean;
        scan: {
          scanId: string;
          validApkStructure: boolean;
          passedRequiredChecks: boolean;
          malwareScanStatus: string;
          malwareMessage: string;
          riskLevel: string;
          structureErrors: string[];
        };
      }
    >("scanApkArtifact", { appId }),

  uploadNewVersion: (payload: {
    appId: string;
    versionName: string;
    versionCode: number;
    minimumSdk: number;
    whatsNew?: string;
    apkDownloadUrl?: string;
    apkStoragePath: string;
    apkSha256: string;
    signingCertificateFingerprint?: string;
    fileSize: number;
  }) => call("uploadNewVersion", payload),

  getDeveloperAnalytics: () =>
    call<Record<string, never>, DeveloperAnalyticsPayload>(
      "getDeveloperAnalytics",
      {}
    ),
};

/**
 * Validates file extension, size bounds (1 KB – 250 MB), and ZIP/APK magic bytes (PK\x03\x04).
 */
export async function validateApkFile(file: File): Promise<void> {
  if (!file.name.toLowerCase().endsWith(".apk")) {
    throw new Error("Only Android .apk files are accepted.");
  }
  if (file.size < MIN_APK_BYTES) {
    throw new Error("APK file is too small or corrupted.");
  }
  if (file.size > MAX_APK_BYTES) {
    throw new Error("APK file exceeds the 250 MB limit.");
  }
  const headerBuffer = await file.slice(0, 4).arrayBuffer();
  const bytes = new Uint8Array(headerBuffer);
  const isZipHeader =
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06 || bytes[3] === 0x08);
  if (!isZipHeader) {
    throw new Error(
      "Invalid APK archive format. Ensure this is a properly signed Android APK."
    );
  }
}

/**
 * Computes real SHA-256 checksum hex digest in-browser using Web Crypto API.
 */
export async function computeSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Uploads an APK securely to private Storage path `/apks/{developerId}/{folderId}/{filename}`
 * with real progress callback and cancellation support.
 */
export function startResumableApkUpload(params: {
  developerId: string;
  appFolderId: string;
  file: File;
  onProgress: (pct: number) => void;
}): { task: UploadTask; storagePath: string; done: Promise<string> } {
  if (!storage) throw new Error("Firebase Storage is not configured.");
  const cleanName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const safeFile = cleanName.toLowerCase().endsWith(".apk")
    ? `${Date.now()}_${cleanName}`
    : `${Date.now()}_${cleanName}.apk`;
  const storagePath = `apks/${params.developerId}/${params.appFolderId}/${safeFile}`;
  const storageRef = ref(storage, storagePath);
  const task = uploadBytesResumable(storageRef, params.file, {
    contentType: "application/vnd.android.package-archive",
  });

  const done = new Promise<string>((resolve, reject) => {
    task.on(
      "state_changed",
      (snap) => {
        const pct =
          snap.totalBytes > 0
            ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100)
            : 0;
        params.onProgress(pct);
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });

  return { task, storagePath, done };
}

export async function uploadDeveloperImage(params: {
  uid: string;
  kind: "avatar" | "icon" | "screenshot";
  appFolderId?: string;
  file: File;
}): Promise<string> {
  if (!storage) throw new Error("Firebase Storage is not configured.");
  if (!["image/png", "image/jpeg", "image/webp"].includes(params.file.type)) {
    throw new Error("Only PNG, JPEG, or WebP images are permitted.");
  }
  const maxBytes = params.kind === "avatar" ? 3 * 1024 * 1024 : 5 * 1024 * 1024;
  if (params.file.size > maxBytes) {
    throw new Error(
      `Image exceeds max size (${params.kind === "avatar" ? "3" : "5"} MB).`
    );
  }
  const safeName = `${Date.now()}_${params.file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const path =
    params.kind === "avatar"
      ? `avatars/${params.uid}/${safeName}`
      : `assets/${params.uid}/${params.appFolderId || "drafts"}/${safeName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, params.file, { contentType: params.file.type });
  return getDownloadURL(storageRef);
}
