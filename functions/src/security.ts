import * as crypto from "node:crypto";
import AdmZip from "adm-zip";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onObjectFinalized } from "firebase-functions/v2/storage";
import {
  DEFAULT_CALLABLE_OPTS,
  db,
  enforceRateLimit,
  isValidApkStoragePath,
  requireApprovedDeveloper,
  requireId,
  serverNow,
  storageAdmin,
  writeApprovalHistory,
  writeAuditLog,
  writeNotification,
} from "./helpers";

const MAX_APK_BYTES = 250 * 1024 * 1024;
const MIN_APK_BYTES = 1024;
const MAX_DEX_SCAN_BYTES = 24 * 1024 * 1024;
const MAX_TOTAL_SCAN_BYTES = 64 * 1024 * 1024;
const APK_SIG_BLOCK_MAGIC = Buffer.from("APK Sig Block 42", "ascii");

const SUSPICIOUS_PERMISSIONS = [
  "android.permission.READ_SMS",
  "android.permission.RECEIVE_SMS",
  "android.permission.SEND_SMS",
  "android.permission.CALL_PHONE",
  "android.permission.READ_CALL_LOG",
  "android.permission.WRITE_CALL_LOG",
  "android.permission.RECORD_AUDIO",
  "android.permission.CAMERA",
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.ACCESS_BACKGROUND_LOCATION",
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.BIND_ACCESSIBILITY_SERVICE",
  "android.permission.BIND_DEVICE_ADMIN",
  "android.permission.REQUEST_INSTALL_PACKAGES",
  "android.permission.QUERY_ALL_PACKAGES",
  "android.permission.WRITE_SETTINGS",
  "android.permission.READ_CONTACTS",
  "android.permission.MANAGE_EXTERNAL_STORAGE",
] as const;

const HIGH_RISK_PERMISSIONS = new Set([
  "android.permission.READ_SMS",
  "android.permission.RECEIVE_SMS",
  "android.permission.SEND_SMS",
  "android.permission.READ_CALL_LOG",
  "android.permission.BIND_ACCESSIBILITY_SERVICE",
  "android.permission.BIND_DEVICE_ADMIN",
  "android.permission.REQUEST_INSTALL_PACKAGES",
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.MANAGE_EXTERNAL_STORAGE",
]);

const DANGEROUS_API_SIGNATURES = [
  { id: "dcl_dex_loader", pattern: "Ldalvik/system/DexClassLoader;", severity: "high" },
  { id: "dcl_in_memory", pattern: "Ldalvik/system/InMemoryDexClassLoader;", severity: "high" },
  { id: "shell_exec_runtime", pattern: "Ljava/lang/Runtime;->exec", severity: "medium" },
  { id: "process_builder", pattern: "Ljava/lang/ProcessBuilder;", severity: "medium" },
  { id: "webview_js_bridge", pattern: "addJavascriptInterface", severity: "medium" },
  { id: "sms_manager", pattern: "Landroid/telephony/SmsManager;", severity: "high" },
  { id: "weak_aes_ecb", pattern: "AES/ECB/", severity: "medium" },
  { id: "device_id_read", pattern: "getDeviceId", severity: "low" },
  { id: "subscriber_id_read", pattern: "getSubscriberId", severity: "low" },
] as const;

export type MalwareScanStatus =
  | "clean"
  | "suspicious"
  | "malicious"
  | "not_yet_indexed"
  | "provider_unconfigured"
  | "provider_error";

export interface ApkStaticAnalysis {
  validZipHeader: boolean;
  validApkStructure: boolean;
  structureErrors: string[];
  fileSize: number;
  sha256: string;
  sha256MatchedClient: boolean | null;
  entryCount: number;
  hasManifest: boolean;
  hasDex: boolean;
  hasResources: boolean;
  hasV1Signature: boolean;
  hasV2V3SignatureBlock: boolean;
  signingCertFingerprint: string;
  dexFileCount: number;
  detectedPermissions: string[];
  suspiciousPermissions: string[];
  dangerousApis: Array<{ id: string; pattern: string; severity: string; entry: string }>;
  riskLevel: "low" | "medium" | "high" | "critical";
}

function bufferContainsAsciiOrUtf16(buf: Buffer, needle: string): boolean {
  if (buf.includes(Buffer.from(needle, "utf8"))) return true;
  if (buf.includes(Buffer.from(needle, "utf16le"))) return true;
  return false;
}

/**
 * Real binary/ZIP/DEX static analyzer for uploaded Android APKs.
 * Never executes any code inside the APK.
 */
export function analyzeApkBuffer(
  buffer: Buffer,
  expectedClientSha256?: string
): ApkStaticAnalysis {
  const structureErrors: string[] = [];
  const fileSize = buffer.length;
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const normalizedExpected = (expectedClientSha256 || "").trim().toLowerCase();
  const sha256MatchedClient = normalizedExpected
    ? sha256 === normalizedExpected
    : null;

  if (fileSize < MIN_APK_BYTES) {
    structureErrors.push("APK file is smaller than 1 KB.");
  }
  if (fileSize > MAX_APK_BYTES) {
    structureErrors.push("APK file exceeds maximum 250 MB size limit.");
  }

  const validZipHeader =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08);

  if (!validZipHeader) {
    structureErrors.push("Invalid ZIP/APK magic bytes (expected PK header).");
  }

  if (sha256MatchedClient === false) {
    structureErrors.push("Server-computed SHA-256 does not match client-supplied checksum.");
  }

  let hasManifest = false;
  let hasResources = false;
  let hasV1Signature = false;
  const hasV2V3SignatureBlock = buffer.includes(APK_SIG_BLOCK_MAGIC);
  let signingCertFingerprint = "";
  let entryCount = 0;
  let dexFileCount = 0;
  const detectedPermissions = new Set<string>();
  const suspiciousPermissions = new Set<string>();
  const dangerousApis: Array<{
    id: string;
    pattern: string;
    severity: string;
    entry: string;
  }> = [];

  if (validZipHeader) {
    try {
      const zip = new AdmZip(buffer);
      const entries = zip.getEntries();
      entryCount = entries.length;

      if (entryCount > 25000) {
        structureErrors.push("Excessive archive entry count (possible zip-bomb).");
      }

      let totalBytesScanned = 0;

      for (const entry of entries) {
        const name = entry.entryName;

        // Guard against Zip Slip path traversal entries
        if (name.includes("..") || name.startsWith("/")) {
          structureErrors.push(`Unsafe archive entry path detected: ${name}`);
          continue;
        }

        if (name === "AndroidManifest.xml") {
          hasManifest = true;
          const manifestBuf = entry.getData();
          totalBytesScanned += manifestBuf.length;
          if (totalBytesScanned > MAX_TOTAL_SCAN_BYTES) {
            structureErrors.push("Decompressed scan budget exceeded (possible archive bomb).");
            break;
          }
          for (const perm of SUSPICIOUS_PERMISSIONS) {
            if (bufferContainsAsciiOrUtf16(manifestBuf, perm)) {
              detectedPermissions.add(perm);
              if (HIGH_RISK_PERMISSIONS.has(perm)) {
                suspiciousPermissions.add(perm);
              }
            }
          }
          // Also pick up standard declared permission names matching android.permission.*
          const asciiText = manifestBuf.toString("latin1");
          const utf16Text = manifestBuf.toString("utf16le");
          const permRegex = /android\.permission\.[A-Z0-9_]{3,60}/g;
          for (const match of [
            ...(asciiText.match(permRegex) || []),
            ...(utf16Text.match(permRegex) || []),
          ]) {
            detectedPermissions.add(match);
          }
        } else if (name === "resources.arsc") {
          hasResources = true;
        } else if (/^classes\d*\.dex$/.test(name)) {
          dexFileCount += 1;
          if (
            entry.header.size <= MAX_DEX_SCAN_BYTES &&
            totalBytesScanned < MAX_TOTAL_SCAN_BYTES
          ) {
            const dexBuf = entry.getData();
            totalBytesScanned += dexBuf.length;
            if (totalBytesScanned > MAX_TOTAL_SCAN_BYTES) {
              structureErrors.push("Decompressed scan budget exceeded (possible archive bomb).");
              break;
            }
            for (const sig of DANGEROUS_API_SIGNATURES) {
              if (dexBuf.includes(Buffer.from(sig.pattern, "utf8"))) {
                dangerousApis.push({
                  id: sig.id,
                  pattern: sig.pattern,
                  severity: sig.severity,
                  entry: name,
                });
              }
            }
          }
        } else if (/^META-INF\/.+\.(RSA|DSA|EC)$/i.test(name)) {
          hasV1Signature = true;
          if (!signingCertFingerprint) {
            const certBytes = entry.getData();
            // Record SHA-256 fingerprint of the signature certificate artifact
            signingCertFingerprint = crypto
              .createHash("sha256")
              .update(certBytes)
              .digest("hex")
              .toUpperCase()
              .replace(/(.{2})(?=.)/g, "$1:");
          }
        }
      }

      if (!hasManifest) {
        structureErrors.push("Missing required AndroidManifest.xml.");
      }
      if (dexFileCount === 0) {
        structureErrors.push("Missing compiled Dalvik bytecode (classes.dex).");
      }
      if (!hasV1Signature && !hasV2V3SignatureBlock) {
        structureErrors.push(
          "APK appears unsigned (neither v1 META-INF signature nor v2/v3 APK Sig Block found)."
        );
      }
    } catch (err) {
      structureErrors.push(
        `Corrupt or unreadable APK archive: ${err instanceof Error ? err.message : "unknown error"}`
      );
    }
  }

  const validApkStructure = structureErrors.length === 0;
  let riskLevel: "low" | "medium" | "high" | "critical" = "low";
  if (!validApkStructure || sha256MatchedClient === false) {
    riskLevel = "critical";
  } else if (
    suspiciousPermissions.size >= 2 ||
    dangerousApis.some((a) => a.severity === "high")
  ) {
    riskLevel = "high";
  } else if (
    suspiciousPermissions.size === 1 ||
    dangerousApis.some((a) => a.severity === "medium")
  ) {
    riskLevel = "medium";
  }

  return {
    validZipHeader,
    validApkStructure,
    structureErrors,
    fileSize,
    sha256,
    sha256MatchedClient,
    entryCount,
    hasManifest,
    hasDex: dexFileCount > 0,
    hasResources,
    hasV1Signature,
    hasV2V3SignatureBlock,
    signingCertFingerprint,
    dexFileCount,
    detectedPermissions: Array.from(detectedPermissions).sort().slice(0, 60),
    suspiciousPermissions: Array.from(suspiciousPermissions).sort(),
    dangerousApis: dangerousApis.slice(0, 40),
    riskLevel,
  };
}

/**
 * Real VirusTotal API v3 hash reputation lookup.
 * Transparently returns 'provider_unconfigured' if VIRUSTOTAL_API_KEY is not set
 * (never simulates or fakes a 'clean' malware result).
 */
async function checkVirusTotalHash(sha256: string): Promise<{
  status: MalwareScanStatus;
  provider: string;
  maliciousCount: number;
  suspiciousCount: number;
  undetectedCount: number;
  message: string;
}> {
  const apiKey = (process.env.VIRUSTOTAL_API_KEY || "").trim();
  if (!apiKey) {
    return {
      status: "provider_unconfigured",
      provider: "VirusTotal v3",
      maliciousCount: 0,
      suspiciousCount: 0,
      undetectedCount: 0,
      message:
        "Set VIRUSTOTAL_API_KEY in Firebase Functions Secrets to enable automated multi-engine malware scanning.",
    };
  }

  try {
    const res = await fetch(
      `https://www.virustotal.com/api/v3/files/${sha256}`,
      {
        method: "GET",
        headers: { "x-apikey": apiKey },
      }
    );
    if (res.status === 404) {
      return {
        status: "not_yet_indexed",
        provider: "VirusTotal v3",
        maliciousCount: 0,
        suspiciousCount: 0,
        undetectedCount: 0,
        message:
          "SHA-256 hash not yet indexed by VirusTotal; manual security review or full file submission required.",
      };
    }
    if (!res.ok) {
      return {
        status: "provider_error",
        provider: "VirusTotal v3",
        maliciousCount: 0,
        suspiciousCount: 0,
        undetectedCount: 0,
        message: `VirusTotal API returned HTTP ${res.status}.`,
      };
    }
    const json = (await res.json()) as {
      data?: {
        attributes?: {
          last_analysis_stats?: {
            malicious?: number;
            suspicious?: number;
            undetected?: number;
          };
        };
      };
    };
    const stats = json.data?.attributes?.last_analysis_stats || {};
    const maliciousCount = Number(stats.malicious || 0);
    const suspiciousCount = Number(stats.suspicious || 0);
    const undetectedCount = Number(stats.undetected || 0);

    let status: MalwareScanStatus = "clean";
    let message = `0/${maliciousCount + suspiciousCount + undetectedCount} engines flagged this hash.`;
    if (maliciousCount > 0) {
      status = "malicious";
      message = `${maliciousCount} security engine(s) flagged this APK as malicious.`;
    } else if (suspiciousCount > 0) {
      status = "suspicious";
      message = `${suspiciousCount} security engine(s) flagged this APK as suspicious.`;
    }

    return {
      status,
      provider: "VirusTotal v3",
      maliciousCount,
      suspiciousCount,
      undetectedCount,
      message,
    };
  } catch (err) {
    return {
      status: "provider_error",
      provider: "VirusTotal v3",
      maliciousCount: 0,
      suspiciousCount: 0,
      undetectedCount: 0,
      message: `Malware scan request failed: ${err instanceof Error ? err.message : "network error"}`,
    };
  }
}

async function executeServerScan(params: {
  appId: string;
  developerId: string;
  storagePath: string;
  expectedSha256?: string;
  actorId: string;
  actorEmail?: string;
}) {
  const bucketName = process.env.ALLOWED_APK_BUCKET || undefined;
  const bucket = bucketName
    ? storageAdmin.bucket(bucketName)
    : storageAdmin.bucket();
  const file = bucket.file(params.storagePath);
  const [exists] = await file.exists();
  if (!exists) {
    throw new HttpsError(
      "not-found",
      `APK artifact not found in private storage: ${params.storagePath}`
    );
  }

  const [buffer] = await file.download();
  const analysis = analyzeApkBuffer(buffer, params.expectedSha256);
  const malware = await checkVirusTotalHash(analysis.sha256);

  const finalRisk =
    malware.status === "malicious"
      ? "critical"
      : malware.status === "suspicious" && analysis.riskLevel === "low"
      ? "medium"
      : analysis.riskLevel;

  const passedRequiredChecks =
    analysis.validApkStructure &&
    analysis.sha256MatchedClient !== false &&
    malware.status !== "malicious";

  const scanRef = db.collection("security_scans").doc();
  const appRef = db.collection("apps").doc(params.appId);

  const scanRecord = {
    appId: params.appId,
    developerId: params.developerId,
    apkStoragePath: params.storagePath,
    validZipHeader: analysis.validZipHeader,
    validApkStructure: analysis.validApkStructure,
    structureErrors: analysis.structureErrors,
    fileSize: analysis.fileSize,
    sha256: analysis.sha256,
    sha256MatchedClient: analysis.sha256MatchedClient,
    entryCount: analysis.entryCount,
    hasManifest: analysis.hasManifest,
    hasDex: analysis.hasDex,
    hasResources: analysis.hasResources,
    hasV1Signature: analysis.hasV1Signature,
    hasV2V3SignatureBlock: analysis.hasV2V3SignatureBlock,
    signingCertFingerprint: analysis.signingCertFingerprint,
    dexFileCount: analysis.dexFileCount,
    detectedPermissions: analysis.detectedPermissions,
    suspiciousPermissions: analysis.suspiciousPermissions,
    dangerousApis: analysis.dangerousApis,
    malwareScanStatus: malware.status,
    malwareProvider: malware.provider,
    malwareMaliciousCount: malware.maliciousCount,
    malwareSuspiciousCount: malware.suspiciousCount,
    malwareMessage: malware.message,
    riskLevel: finalRisk,
    passedRequiredChecks,
    scannedBy: params.actorId,
    scannedAt: serverNow(),
  };

  await db.runTransaction(async (tx) => {
    tx.set(scanRef, scanRecord);
    const appSnap = await tx.get(appRef);
    if (appSnap.exists) {
      const app = appSnap.data() || {};
      const nextStatus =
        malware.status === "malicious" || !analysis.validApkStructure
          ? "rejected"
          : app.approvalStatus === "published"
          ? "published"
          : "security_review";

      tx.update(appRef, {
        latestScanId: scanRef.id,
        securityScanStatus: passedRequiredChecks ? malware.status : "failed",
        apkSha256: analysis.sha256,
        fileSize: analysis.fileSize,
        permissionsList: analysis.detectedPermissions.slice(0, 25),
        ...(analysis.signingCertFingerprint && !app.signingCertificateFingerprint
          ? { signingCertificateFingerprint: analysis.signingCertFingerprint }
          : {}),
        ...(nextStatus === "rejected"
          ? {
              approvalStatus: "rejected",
              publicationStatus: "unpublished",
              rejectionReason:
                malware.status === "malicious"
                  ? malware.message
                  : analysis.structureErrors.join(" "),
            }
          : app.approvalStatus === "pending" || app.approvalStatus === "scanning"
          ? { approvalStatus: "security_review" }
          : {}),
        updatedAt: serverNow(),
      });

      writeApprovalHistory(tx, {
        appId: params.appId,
        appName: String(app.appName || ""),
        developerId: params.developerId,
        previousStatus: String(app.approvalStatus || "pending"),
        newStatus: nextStatus,
        reason: `Automated scan ${scanRef.id} completed (risk=${finalRisk}, malware=${malware.status})`,
        actorId: params.actorId,
        actorEmail: params.actorEmail,
      });

      await writeAuditLog(tx, {
        actorId: params.actorId,
        actorEmail: params.actorEmail,
        action: "SECURITY_SCAN_COMPLETED",
        targetCollection: "security_scans",
        targetId: scanRef.id,
        summary: `Scanned app ${params.appId}: structure=${analysis.validApkStructure}, malware=${malware.status}, risk=${finalRisk}`,
      });

      if (nextStatus === "rejected") {
        writeNotification(tx, {
          recipientId: params.developerId,
          type: "security_alert",
          title: `Security Check Failed: ${String(app.appName || "")}`,
          body:
            malware.status === "malicious"
              ? malware.message
              : analysis.structureErrors.join(" "),
          relatedAppId: params.appId,
          senderId: params.actorId,
        });
      }
    }
  });

  return {
    scanId: scanRef.id,
    ...scanRecord,
  };
}

/**
 * Callable endpoint allowing an owning approved developer or admin to run/re-run
 * real server-side APK validation and VirusTotal malware lookup.
 */
export const scanApkArtifact = onCall(
  {
    ...DEFAULT_CALLABLE_OPTS,
    memory: "1GiB",
    timeoutSeconds: 120,
  },
  async (request) => {
    const data = (request.data || {}) as Record<string, unknown>;
    const appId = requireId(data.appId, "appId");

    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Authentication is required.");
    }
    const uid = request.auth.uid;
    const email =
      typeof request.auth.token.email === "string"
        ? request.auth.token.email.toLowerCase()
        : "";

    const appSnap = await db.collection("apps").doc(appId).get();
    if (!appSnap.exists) {
      throw new HttpsError("not-found", "Application not found.");
    }
    const app = appSnap.data() || {};

    // Check admin OR owning approved developer
    const adminSnap = await db.collection("admin_users").doc(uid).get();
    const isAdmin =
      adminSnap.exists ||
      request.auth.token.role === "super_admin" ||
      request.auth.token.role === "admin";

    if (!isAdmin) {
      const { ctx } = await requireApprovedDeveloper(request);
      if (app.developerId !== ctx.uid) {
        throw new HttpsError(
          "permission-denied",
          "You can only scan your own applications."
        );
      }
    }

    await enforceRateLimit(uid, "scan_apk_artifact", 10, 5 * 60_000);

    const storagePath = String(app.apkStoragePath || "");
    if (!isValidApkStoragePath(storagePath, String(app.developerId || ""))) {
      throw new HttpsError(
        "failed-precondition",
        "No valid private APK storage artifact is attached to this application."
      );
    }

    const result = await executeServerScan({
      appId,
      developerId: String(app.developerId),
      storagePath,
      expectedSha256: String(app.apkSha256 || ""),
      actorId: uid,
      actorEmail: email,
    });

    return { success: true, scan: result };
  }
);

/**
 * Automatic isolated Storage trigger: scans every newly uploaded .apk inside /apks/{devId}/{appId}/...
 */
export const onApkUploaded = onObjectFinalized(
  {
    memory: "1GiB",
    timeoutSeconds: 120,
  },
  async (event) => {
    const objectName = event.data.name || "";
    const match = objectName.match(/^apks\/([^/]+)\/([^/]+)\/[^/]+\.apk$/i);
    if (!match) return;

    const [, developerId, appFolderId] = match;
    if (!isValidApkStoragePath(objectName, developerId)) return;

    const appDoc = await db.collection("apps").doc(appFolderId).get();
    if (!appDoc.exists) {
      // Pre-creation draft uploads are scanned once createApplication/scanApkArtifact runs
      return;
    }
    if (String(appDoc.data()?.developerId || "") !== developerId) {
      // Reject cross-developer folder mismatch
      return;
    }

    await executeServerScan({
      appId: appFolderId,
      developerId,
      storagePath: objectName,
      expectedSha256: String(appDoc.data()?.apkSha256 || ""),
      actorId: "system_storage_scanner",
      actorEmail: "scanner@barqstore.app",
    });
  }
);
