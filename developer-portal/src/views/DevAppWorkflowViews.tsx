import React, { useEffect, useRef, useState } from "react";
import type { UploadTask } from "firebase/storage";
import {
  Ban,
  CheckCircle2,
  CreditCard,
  Lock,
  Upload,
  UploadCloud,
  X,
} from "lucide-react";
import type {
  AppRecord,
  AppVersionRecord,
  ApprovalHistoryRecord,
  CategoryRecord,
  DevNavSection,
  DeveloperProfile,
  SecurityScanRecord,
  SystemSettingsRecord,
} from "../types";
import {
  computeSha256Hex,
  developerApi,
  isStorageUnavailableError,
  startResumableApkUpload,
  uploadDeveloperImage,
  validateApkFile,
} from "../api/developerApi";
import {
  EmptyState,
  StatusBadge,
  formatBytes,
  formatTimestamp,
} from "../components/UiPrimitives";

export function UploadAppView({
  profile,
  categories,
  settings,
  appsCount = 0,
  onNavigate,
  onToast,
  onCreated,
}: {
  profile: DeveloperProfile;
  categories: CategoryRecord[];
  settings?: SystemSettingsRecord | null;
  appsCount?: number;
  onNavigate?: (s: DevNavSection) => void;
  onToast: (kind: "success" | "error", text: string) => void;
  onCreated: () => void;
}) {
  const status = profile.status || profile.accountStatus || "pending";
  const uploadTaskRef = useRef<UploadTask | null>(null);

  const feeEnabled = Boolean(settings?.developerFeeEnabled);
  const overrideLimit =
    typeof profile.freeAppLimitOverride === "number"
      ? profile.freeAppLimitOverride
      : -1;
  const effectiveFreeLimit =
    overrideLimit >= 0
      ? overrideLimit
      : settings?.freeAppModeEnabled
      ? Number(settings.defaultFreeAppLimit || 0)
      : 0;
  const isPaidOrExempt =
    !feeEnabled ||
    Boolean(profile.feeExempt) ||
    profile.paymentStatus === "verified";
  const canCreateNewApp = isPaidOrExempt || appsCount < effectiveFreeLimit;

  const [form, setForm] = useState({
    appName: "",
    packageName: "",
    shortDescription: "",
    fullDescription: "",
    categoryId: categories[0]?.id || "",
    versionName: "1.0.0",
    versionCode: 1,
    minimumSdk: 24,
    privacyPolicyUrl: "",
    supportEmail: profile.email || "",
    whatsNew: "Initial release",
    signingCertificateFingerprint: "",
    rightsConfirmed: false,
  });

  const [iconUrl, setIconUrl] = useState("");
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [screenshotUrlInput, setScreenshotUrlInput] = useState("");
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [apkSha256, setApkSha256] = useState("");
  const [apkStoragePath, setApkStoragePath] = useState("");
  const [apkDownloadUrl, setApkDownloadUrl] = useState("");
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadingApk, setUploadingApk] = useState(false);
  const [apkError, setApkError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (status !== "approved") {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <h3 className="text-xl font-extrabold">Developer Approval Required</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Your account status is currently <strong>{status}</strong>. Only approved developers can upload APK binaries and submit applications to Barq App Store.
        </p>
      </div>
    );
  }

  if (!canCreateNewApp) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-2xl p-10 text-center space-y-4 max-w-2xl mx-auto">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
          <CreditCard className="w-7 h-7" />
        </div>
        <h3 className="text-xl font-extrabold">Developer Registration Payment Required</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
          You have used your free publishing quota ({appsCount}/{effectiveFreeLimit}). To publish more new applications, pay the one-time developer registration fee of{" "}
          <strong>
            {settings?.developerFeeCurrency || "PKR"}{" "}
            {Number(settings?.developerFeeAmount || 0).toLocaleString()}
          </strong>{" "}
          and submit payment proof for Super Admin verification. Existing apps can still be updated anytime.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate("dashboard")}
                className="px-5 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-sm font-bold"
              >
                Go to Dashboard & Submit Proof
              </button>
              <button
                type="button"
                onClick={() => onNavigate("account-settings")}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
              >
                Account Payment Settings
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const handleApkSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setApkError("");
    setApkStoragePath("");
    setApkDownloadUrl("");
    setApkSha256("");
    setUploadPct(0);

    try {
      await validateApkFile(file);
      setApkFile(file);
      const sha = await computeSha256Hex(file);
      setApkSha256(sha);

      setUploadingApk(true);
      const { task, storagePath, done } = startResumableApkUpload({
        developerId: profile.developerId || profile.id,
        appFolderId: `new_${Date.now()}`,
        file,
        onProgress: setUploadPct,
      });
      uploadTaskRef.current = task;
      const url = await done;
      setApkStoragePath(storagePath);
      setApkDownloadUrl(url);
      onToast("success", "APK uploaded & SHA-256 verified.");
    } catch (err) {
      if (isStorageUnavailableError(err)) {
        setApkStoragePath("");
        setApkError(
          "Firebase Storage is unavailable on Spark plan — APK SHA-256 is computed below! Host your .apk on GitHub Releases or any HTTPS CDN and paste its https:// link below."
        );
      } else {
        const msg =
          err instanceof Error ? err.message : "APK upload cancelled or failed.";
        setApkError(msg);
        setApkFile(null);
      }
      setUploadPct(0);
    } finally {
      setUploadingApk(false);
      uploadTaskRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    if (uploadTaskRef.current) {
      uploadTaskRef.current.cancel();
      uploadTaskRef.current = null;
      setUploadingApk(false);
      setUploadPct(0);
      setApkError("Upload cancelled by developer.");
    }
  };

  const handleIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadDeveloperImage({
        uid: profile.developerId || profile.id,
        kind: "icon",
        file,
      });
      setIconUrl(url);
      onToast("success", "App icon uploaded to Cloudinary.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Icon upload failed.");
    }
  };

  const handleScreenshotUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []).slice(0, 8 - screenshots.length);
    for (const file of files) {
      try {
        const url = await uploadDeveloperImage({
          uid: profile.developerId || profile.id,
          kind: "screenshot",
          file,
        });
        setScreenshots((prev) => [...prev, url]);
        onToast("success", "Screenshot uploaded to Cloudinary.");
      } catch (err) {
        onToast(
          "error",
          err instanceof Error ? err.message : "Screenshot upload failed."
        );
      }
    }
  };

  const hasValidHttpsApk =
    apkDownloadUrl.trim().startsWith("https://") &&
    /^[a-f0-9]{64}$/i.test(apkSha256.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apkStoragePath && !hasValidHttpsApk) {
      onToast(
        "error",
        "Upload an APK (Blaze) OR provide a valid https:// APK download URL and 64-char SHA-256 checksum."
      );
      return;
    }
    const cat = categories.find((c) => c.id === form.categoryId);
    setSubmitting(true);
    try {
      const created = await developerApi.createApplication({
        appName: form.appName,
        packageName: form.packageName,
        categoryId: cat?.id || form.categoryId || "tools",
        categoryName: cat?.nameEn || "Tools",
        appIconUrl: iconUrl,
        screenshots,
        shortDescription: form.shortDescription,
        fullDescription: form.fullDescription,
        whatsNew: form.whatsNew,
        versionName: form.versionName,
        versionCode: Number(form.versionCode),
        minimumSdk: Number(form.minimumSdk),
        apkDownloadUrl: apkDownloadUrl.trim(),
        apkStoragePath,
        apkSha256: apkSha256.trim().toLowerCase(),
        signingCertificateFingerprint: form.signingCertificateFingerprint,
        fileSize: apkFile?.size || 0,
        privacyPolicyUrl: form.privacyPolicyUrl,
        supportEmail: form.supportEmail,
        rightsConfirmed: form.rightsConfirmed,
      });

      // Immediately transition draft to pending review queue and execute real server-side APK scan
      await developerApi.submitApplication(created.appId);
      try {
        const scanRes = await developerApi.scanApkArtifact(created.appId);
        if (scanRes.scan.passedRequiredChecks) {
          onToast(
            "success",
            `${form.appName} submitted & server APK scan passed (malware: ${scanRes.scan.malwareScanStatus}, risk: ${scanRes.scan.riskLevel}).`
          );
        } else {
          onToast(
            "error",
            `${form.appName} failed automated security validation: ${scanRes.scan.structureErrors.join(" ") || scanRes.scan.malwareMessage}`
          );
        }
      } catch (scanErr) {
        onToast(
          "error",
          `${form.appName} submitted, but automated scan needs retry: ${scanErr instanceof Error ? scanErr.message : "scanner error"}`
        );
      }
      onCreated();
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Failed to submit application."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-4xl space-y-6 text-sm"
    >
      <div>
        <h3 className="text-lg font-extrabold">Submit New Android Application</h3>
        <p className="text-xs text-slate-500 mt-1">
          Package names are locked globally to prevent duplicates. All APKs remain private until approved and published.
        </p>
      </div>

      {!isPaidOrExempt && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>
            Publishing under free app quota: <strong>{appsCount + 1} of {effectiveFreeLimit}</strong> free app slot(s).
          </span>
        </div>
      )}

      {/* Secure APK Uploader */}
      <div className="p-5 rounded-2xl border-2 border-dashed border-barq-300 dark:border-barq-800 bg-barq-50/40 dark:bg-barq-950/30 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <UploadCloud className="w-7 h-7 text-barq-700 dark:text-barq-400" />
            <div>
              <p className="font-bold">Android APK Binary (.apk, max 250 MB)</p>
              <p className="text-xs text-slate-500">
                Automatic ZIP header validation & SHA-256 integrity hashing
              </p>
            </div>
          </div>
          <label className="px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-xs font-bold cursor-pointer">
            Select APK
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              className="hidden"
              onChange={handleApkSelect}
              disabled={uploadingApk}
            />
          </label>
        </div>

        {uploadingApk && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Uploading securely... {uploadPct}%</span>
              <button
                type="button"
                onClick={handleCancelUpload}
                className="text-red-600 hover:underline flex items-center gap-1"
              >
                <Ban className="w-3.5 h-3.5" /> Cancel
              </button>
            </div>
            <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-barq-600 transition-all"
                style={{ width: `${uploadPct}%` }}
              />
            </div>
          </div>
        )}

        {apkError && (
          <p className="text-xs font-semibold text-red-600 dark:text-red-400">
            {apkError}
          </p>
        )}

        {(apkStoragePath || (apkFile && apkSha256)) && (
          <div className="p-3 rounded-xl bg-emerald-100/70 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs min-w-0">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">
                {apkStoragePath ? "Upload complete" : "APK verified locally"}:{" "}
                {apkFile?.name || "APK"} ({formatBytes(apkFile?.size || 0)})
              </p>
              <p className="font-mono text-emerald-800 dark:text-emerald-300 break-all mt-0.5">
                APK File SHA-256 Checksum (Auto): {apkSha256}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-barq-200/70 dark:border-barq-900">
          <div>
            <label className="block text-[11px] font-semibold mb-1">
              Direct HTTPS APK URL (for Spark plan / GitHub Releases)
            </label>
            <input
              placeholder="https://github.com/.../releases/download/v1.0/app.apk"
              value={apkDownloadUrl}
              onChange={(e) => setApkDownloadUrl(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">
              APK SHA-256 Checksum (auto-filled when you pick .apk)
            </label>
            <input
              placeholder="64-character SHA-256 hex"
              value={apkSha256}
              onChange={(e) => setApkSha256(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
            />
          </div>
        </div>
      </div>

      {/* Metadata fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1">Application Name *</label>
          <input
            required
            minLength={2}
            maxLength={80}
            value={form.appName}
            onChange={(e) => setForm((f) => ({ ...f, appName: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            Package Name (unique) *
          </label>
          <input
            required
            placeholder="com.studio.myapp"
            value={form.packageName}
            onChange={(e) =>
              setForm((f) => ({ ...f, packageName: e.target.value }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1">Category *</label>
          <select
            value={form.categoryId}
            onChange={(e) =>
              setForm((f) => ({ ...f, categoryId: e.target.value }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameEn}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Version Name *</label>
          <input
            required
            value={form.versionName}
            onChange={(e) =>
              setForm((f) => ({ ...f, versionName: e.target.value }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Version Code *</label>
          <input
            required
            type="number"
            min={1}
            value={form.versionCode}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                versionCode: Number(e.target.value || 1),
              }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1">
            Minimum Android API Level *
          </label>
          <input
            type="number"
            min={16}
            max={40}
            value={form.minimumSdk}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                minimumSdk: Number(e.target.value || 24),
              }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            Signing Certificate Fingerprint (Optional — Keystore Cert, NOT File SHA-256)
          </label>
          <input
            placeholder="Optional APK signing cert SHA-256 (leave blank if unsure)"
            value={form.signingCertificateFingerprint}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                signingCertificateFingerprint: e.target.value,
              }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold mb-1">Short Description *</label>
        <input
          required
          minLength={5}
          maxLength={200}
          value={form.shortDescription}
          onChange={(e) =>
            setForm((f) => ({ ...f, shortDescription: e.target.value }))
          }
          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold mb-1">Full Description *</label>
        <textarea
          required
          minLength={10}
          maxLength={4000}
          rows={4}
          value={form.fullDescription}
          onChange={(e) =>
            setForm((f) => ({ ...f, fullDescription: e.target.value }))
          }
          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1">
            Privacy Policy URL (HTTPS)
          </label>
          <input
            placeholder="https://studio.com/privacy"
            value={form.privacyPolicyUrl}
            onChange={(e) =>
              setForm((f) => ({ ...f, privacyPolicyUrl: e.target.value }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Contact Email *</label>
          <input
            type="email"
            required
            value={form.supportEmail}
            onChange={(e) =>
              setForm((f) => ({ ...f, supportEmail: e.target.value }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
      </div>

      {/* Icon & Screenshots */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="block text-xs font-semibold">Application Icon</label>
          <div className="flex items-center gap-3">
            {iconUrl && (
              <img
                src={iconUrl}
                alt="App icon preview"
                className="w-12 h-12 rounded-xl object-cover border"
              />
            )}
            <label className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 shrink-0">
              <Upload className="w-4 h-4" /> Upload Icon
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleIconUpload}
              />
            </label>
          </div>
          <input
            placeholder="Or paste https:// app icon URL"
            value={iconUrl}
            onChange={(e) => setIconUrl(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-xs font-semibold">
            Screenshots ({screenshots.length}/8)
          </label>
          <label className="inline-flex px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold items-center gap-1.5">
            <Upload className="w-4 h-4" /> Add Screenshots
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleScreenshotUpload}
            />
          </label>
          <div className="flex gap-2">
            <input
              placeholder="Or paste https:// screenshot URL"
              value={screenshotUrlInput}
              onChange={(e) => setScreenshotUrlInput(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
            <button
              type="button"
              disabled={screenshots.length >= 8 || !screenshotUrlInput.trim().startsWith("https://")}
              onClick={() => {
                const clean = screenshotUrlInput.trim();
                if (clean.startsWith("https://") && !screenshots.includes(clean)) {
                  setScreenshots((prev) => [...prev, clean].slice(0, 8));
                  setScreenshotUrlInput("");
                }
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50"
            >
              Add URL
            </button>
          </div>
          {screenshots.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {screenshots.map((url, idx) => (
                <div key={url} className="relative w-14 h-20 rounded-lg overflow-hidden border">
                  <img src={url} alt={`Screenshot ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setScreenshots((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute top-0.5 right-0.5 p-0.5 bg-black/70 text-white rounded-full"
                    aria-label="Remove screenshot"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <label className="flex items-start gap-2.5 cursor-pointer pt-2">
        <input
          type="checkbox"
          required
          checked={form.rightsConfirmed}
          onChange={(e) =>
            setForm((f) => ({ ...f, rightsConfirmed: e.target.checked }))
          }
          className="mt-0.5 accent-barq-700"
        />
        <span className="text-xs text-slate-600 dark:text-slate-300">
          I confirm I own or hold valid distribution rights for this APK and that it contains no malware or policy-violating code.
        </span>
      </label>

      <div className="flex justify-end">
        <button
          disabled={submitting || uploadingApk || (!apkStoragePath && !hasValidHttpsApk)}
          type="submit"
          className="px-6 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
        >
          {submitting ? "Submitting..." : "Submit Application for Review"}
        </button>
      </div>
    </form>
  );
}

export function AppUpdatesView({
  profile,
  apps,
  versions,
  initialAppId,
  onToast,
}: {
  profile: DeveloperProfile;
  apps: AppRecord[];
  versions: AppVersionRecord[];
  initialAppId?: string;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const status = profile.status || profile.accountStatus || "pending";
  const updatableApps = apps.filter((a) => a.approvalStatus !== "suspended");
  const [selectedAppId, setSelectedAppId] = useState(
    initialAppId || updatableApps[0]?.id || ""
  );
  const selectedApp = updatableApps.find((a) => a.id === selectedAppId);

  const [versionName, setVersionName] = useState("");
  const [versionCode, setVersionCode] = useState(
    selectedApp ? selectedApp.versionCode + 1 : 2
  );
  const [minimumSdk, setMinimumSdk] = useState(selectedApp?.minimumSdk || 24);
  const [whatsNew, setWhatsNew] = useState("");
  const [signingCert, setSigningCert] = useState(
    selectedApp?.signingCertificateFingerprint || ""
  );
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [apkSha256, setApkSha256] = useState("");
  const [apkStoragePath, setApkStoragePath] = useState("");
  const [apkDownloadUrl, setApkDownloadUrl] = useState("");
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!selectedAppId && updatableApps.length > 0) {
      const target =
        updatableApps.find((a) => a.id === initialAppId) || updatableApps[0];
      if (target) {
        setSelectedAppId(target.id);
        setVersionCode(target.versionCode + 1);
        setMinimumSdk(target.minimumSdk);
        setSigningCert(target.signingCertificateFingerprint || "");
      }
    }
  }, [initialAppId, selectedAppId, updatableApps]);

  if (status !== "approved") {
    return (
      <EmptyState
        title="Approval required to push updates"
        description="Only approved developer accounts can submit new APK releases."
        icon={<Lock className="w-6 h-6" />}
      />
    );
  }

  if (updatableApps.length === 0) {
    return (
      <EmptyState
        title="No apps available for updates"
        description="Upload your first application before publishing version updates."
      />
    );
  }

  const handleUploadApk = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedApp) return;
    try {
      await validateApkFile(file);
      const sha = await computeSha256Hex(file);
      setApkFile(file);
      setApkSha256(sha);
      setUploading(true);
      const { storagePath, done } = startResumableApkUpload({
        developerId: profile.developerId || profile.id,
        appFolderId: selectedApp.id,
        file,
        onProgress: setProgress,
      });
      const url = await done;
      setApkStoragePath(storagePath);
      setApkDownloadUrl(url);
      onToast("success", "Update APK uploaded & verified.");
    } catch (err) {
      if (isStorageUnavailableError(err)) {
        setApkStoragePath("");
        onToast(
          "error",
          "Storage unavailable on Spark plan — SHA-256 computed! Paste your https:// APK link below."
        );
      } else {
        onToast("error", err instanceof Error ? err.message : "Upload failed.");
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    if (Number(versionCode) <= selectedApp.versionCode) {
      onToast(
        "error",
        `Version code must exceed current versionCode (${selectedApp.versionCode}).`
      );
      return;
    }
    const normalizeHex = (val: string) => val.replace(/[:\s]/g, "").toLowerCase();
    const existingCert = normalizeHex(selectedApp.signingCertificateFingerprint || "");
    const nextCert = normalizeHex(signingCert);
    const isUpgradingLegacySha1ToSha256 =
      existingCert.length === 40 && nextCert.length === 64;
    if (
      existingCert &&
      nextCert &&
      existingCert !== nextCert &&
      !isUpgradingLegacySha1ToSha256
    ) {
      onToast(
        "error",
        "Signing certificate fingerprint does not match existing app. Leave blank to clear cert pin."
      );
      return;
    }
    try {
      await developerApi.uploadNewVersion({
        appId: selectedApp.id,
        versionName,
        versionCode: Number(versionCode),
        minimumSdk: Number(minimumSdk),
        whatsNew,
        apkDownloadUrl,
        apkStoragePath,
        apkSha256,
        signingCertificateFingerprint: signingCert,
        fileSize: apkFile?.size || 0,
      });
      try {
        const scanRes = await developerApi.scanApkArtifact(selectedApp.id);
        if (scanRes.scan.passedRequiredChecks) {
          onToast(
            "success",
            `Update v${versionName} (${versionCode}) submitted & scanned (malware: ${scanRes.scan.malwareScanStatus}).`
          );
        } else {
          onToast(
            "error",
            `Update v${versionName} flagged by security scan: ${scanRes.scan.structureErrors.join(" ") || scanRes.scan.malwareMessage}`
          );
        }
      } catch {
        onToast(
          "success",
          `Update v${versionName} (${versionCode}) submitted for Super Admin review.`
        );
      }
      setVersionName("");
      setWhatsNew("");
      setApkFile(null);
      setApkStoragePath("");
      setApkSha256("");
      setProgress(0);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Update failed.");
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 text-sm">
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <h3 className="text-base font-bold">Submit New APK Version</h3>
        <div>
          <label className="block text-xs font-semibold mb-1">Select App</label>
          <select
            value={selectedAppId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedAppId(id);
              const target = updatableApps.find((a) => a.id === id);
              if (target) {
                setVersionCode(target.versionCode + 1);
                setMinimumSdk(target.minimumSdk);
                setSigningCert(target.signingCertificateFingerprint || "");
              }
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {updatableApps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.appName} ({a.packageName} — v{a.versionName} / code {a.versionCode})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">
              New Version Name *
            </label>
            <input
              required
              placeholder="1.1.0"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              New Version Code * (&gt; {selectedApp?.versionCode || 0})
            </label>
            <input
              required
              type="number"
              min={(selectedApp?.versionCode || 0) + 1}
              value={versionCode}
              onChange={(e) => setVersionCode(Number(e.target.value || 1))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Signing Certificate Fingerprint (Optional — Keystore Cert, NOT File SHA-256)
          </label>
          <input
            value={signingCert}
            onChange={(e) => setSigningCert(e.target.value)}
            placeholder="Leave blank to skip/clear cert pin, or match existing app cert"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Note: APK File SHA-256 below is calculated automatically from your .apk file and is different from the APK signing certificate.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Release Notes</label>
          <textarea
            rows={3}
            value={whatsNew}
            onChange={(e) => setWhatsNew(e.target.value)}
            placeholder="Describe bug fixes and new features..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="p-4 rounded-xl border border-dashed border-barq-400 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Upload Updated APK</span>
            <label className="px-3 py-1.5 rounded-lg bg-barq-700 text-white text-xs font-bold cursor-pointer">
              Choose .apk
              <input
                type="file"
                accept=".apk"
                className="hidden"
                onChange={handleUploadApk}
              />
            </label>
          </div>
          {uploading && (
            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-barq-600"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
          {apkSha256 && (
            <p className="text-[11px] font-mono text-emerald-700 break-all">
              APK File SHA-256 Checksum (Auto): {apkSha256}
            </p>
          )}
          <input
            placeholder="Direct HTTPS APK URL (for Spark plan / GitHub Releases)"
            value={apkDownloadUrl}
            onChange={(e) => setApkDownloadUrl(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
          />
        </div>

        <button
          type="submit"
          disabled={
            uploading ||
            (!apkStoragePath &&
              !(
                apkDownloadUrl.trim().startsWith("https://") &&
                /^[a-f0-9]{64}$/i.test(apkSha256.trim())
              ))
          }
          className="w-full py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
        >
          Submit Update for Approval
        </button>
      </form>

      <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
        <h3 className="text-base font-bold">Version History</h3>
        {versions
          .filter((v) => v.appId === selectedAppId)
          .map((v) => (
            <div
              key={v.id}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1"
            >
              <div className="flex justify-between">
                <span className="font-bold">
                  v{v.versionName} (code {v.versionCode})
                </span>
                <StatusBadge status={v.approvalStatus} />
              </div>
              <p className="text-slate-500">{formatTimestamp(v.createdAt)}</p>
            </div>
          ))}
        {versions.filter((v) => v.appId === selectedAppId).length === 0 && (
          <p className="text-xs text-slate-500">No prior version records.</p>
        )}
      </div>
    </div>
  );
}

export function RejectionsView({
  apps,
  history,
  securityScans,
  onToast,
}: {
  apps: AppRecord[];
  history: ApprovalHistoryRecord[];
  securityScans: SecurityScanRecord[];
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const rejectedApps = apps.filter((a) => a.approvalStatus === "rejected");

  if (rejectedApps.length === 0) {
    return (
      <EmptyState
        title="No rejected applications"
        description="Great news — none of your submissions currently have unresolved rejections or change requests."
      />
    );
  }

  return (
    <div className="space-y-4">
      {rejectedApps.map((app) => {
        const lastFeedback = history.find(
          (h) => h.appId === app.id && h.newStatus === "rejected"
        );
        const latestScan = app.latestScanId
          ? securityScans.find((s) => s.id === app.latestScanId)
          : securityScans.find((s) => s.appId === app.id);
        const isChangeRequest = Boolean(app.changesRequested);
        return (
          <div
            key={app.id}
            className={`bg-white dark:bg-slate-900 border rounded-2xl p-6 space-y-3 ${
              isChangeRequest
                ? "border-amber-300 dark:border-amber-800"
                : "border-rose-200 dark:border-rose-900/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-base">{app.appName}</h4>
                <p className="text-xs font-mono text-slate-500">
                  {app.packageName} • v{app.versionName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isChangeRequest ? (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700">
                    Changes Requested
                  </span>
                ) : (
                  <StatusBadge status="rejected" />
                )}
                {latestScan && (
                  <StatusBadge status={latestScan.passedRequiredChecks ? "approved" : "failed"} />
                )}
              </div>
            </div>

            <div
              className={`p-4 rounded-xl text-xs space-y-1 ${
                isChangeRequest
                  ? "bg-amber-50 dark:bg-amber-950/40"
                  : "bg-rose-50 dark:bg-rose-950/40"
              }`}
            >
              <p
                className={`font-bold ${
                  isChangeRequest
                    ? "text-amber-900 dark:text-amber-200"
                    : "text-rose-800 dark:text-rose-300"
                }`}
              >
                {isChangeRequest
                  ? "Admin Revision Request"
                  : "Rejection Reason & Admin Feedback"}
              </p>
              <p
                className={
                  isChangeRequest
                    ? "text-amber-800 dark:text-amber-100"
                    : "text-rose-700 dark:text-rose-200"
                }
              >
                {app.rejectionReason ||
                  lastFeedback?.reason ||
                  "Policy review requested revisions."}
              </p>
              <p
                className={`pt-1 ${
                  isChangeRequest
                    ? "text-amber-700/80 dark:text-amber-300/80"
                    : "text-rose-600/80"
                }`}
              >
                Updated: {formatTimestamp(app.updatedAt)}
                {lastFeedback?.actorEmail
                  ? ` • Reviewed by ${lastFeedback.actorEmail}`
                  : ""}
              </p>
            </div>

            {latestScan && latestScan.structureErrors.length > 0 && (
              <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 text-xs space-y-1">
                <p className="font-bold text-rose-800 dark:text-rose-200">
                  Automated APK Scan Errors
                </p>
                <ul className="list-disc pl-4 text-rose-700 dark:text-rose-300">
                  {latestScan.structureErrors.map((errMsg, idx) => (
                    <li key={idx}>{errMsg}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={async () => {
                  try {
                    await developerApi.submitApplication(app.id);
                    onToast(
                      "success",
                      `${app.appName} resubmitted for Super Admin review.`
                    );
                  } catch (err) {
                    onToast(
                      "error",
                      err instanceof Error ? err.message : "Resubmission failed."
                    );
                  }
                }}
                className="px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-xs font-bold"
              >
                Resubmit for Review
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
