import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  KeyRound,
  MessageSquare,
  Package,
  RefreshCw,
  ShieldCheck,
  Star,
  Upload,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { developerApi, uploadDeveloperImage } from "../api/developerApi";
import type {
  AppRecord,
  DevNavSection,
  DeveloperAnalyticsPayload,
  DeveloperProfile,
  SecurityScanRecord,
  SystemSettingsRecord,
} from "../types";
import {
  EmptyState,
  StatusBadge,
  formatNumber,
  formatTimestamp,
} from "../components/UiPrimitives";

function KpiCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  icon: React.FC<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </p>
        <p className="text-2xl font-extrabold mt-2">{value}</p>
      </div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${accent}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}

export function DevDashboardView({
  profile,
  apps,
  settings,
  onToast,
  onNavigate,
}: {
  profile: DeveloperProfile;
  apps: AppRecord[];
  settings?: SystemSettingsRecord | null;
  onToast: (kind: "success" | "error", text: string) => void;
  onNavigate: (s: DevNavSection) => void;
}) {
  const status = profile.status || profile.accountStatus || "pending";
  const [payMethod, setPayMethod] = useState(profile.paymentMethod || "jazzcash");
  const [payRef, setPayRef] = useState(profile.paymentReference || "");
  const [payProofUrl, setPayProofUrl] = useState(profile.paymentProofUrl || "");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [paymentCodeInput, setPaymentCodeInput] = useState("");
  const [redeemingCode, setRedeemingCode] = useState(false);

  const feeEnabled = Boolean(settings?.developerFeeEnabled);
  const feeAmount = Number(settings?.developerFeeAmount || 0);
  const feeCurrency = settings?.developerFeeCurrency || "PKR";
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
  const payStatus = profile.paymentStatus || "unpaid";

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const url = await uploadDeveloperImage({
        uid: profile.developerId || profile.id,
        kind: "payment",
        file,
      });
      setPayProofUrl(url);
      onToast("success", "Payment receipt uploaded to Cloudinary.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingProof(true);
    try {
      await developerApi.submitDeveloperPaymentProof({
        method: payMethod,
        reference: payRef,
        proofUrl: payProofUrl,
        amount: feeAmount,
        currency: feeCurrency,
      });
      onToast("success", "Payment proof submitted for Super Admin verification.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleRedeemCode = async () => {
    if (!paymentCodeInput.trim()) {
      onToast("error", "Please enter your payment code.");
      return;
    }
    setRedeemingCode(true);
    try {
      const res = await developerApi.redeemPaymentCode(paymentCodeInput);
      setPaymentCodeInput("");
      onToast(
        "success",
        res.autoApproved
          ? `Code ${res.codeUsed} verified — your developer studio is now approved!`
          : `Code ${res.codeUsed} verified successfully!`
      );
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Could not redeem payment code."
      );
    } finally {
      setRedeemingCode(false);
    }
  };

  const stats = useMemo(
    () => ({
      total: apps.length,
      published: apps.filter((a) => a.approvalStatus === "published").length,
      pending: apps.filter((a) =>
        ["pending", "scanning", "security_review"].includes(a.approvalStatus)
      ).length,
      rejected: apps.filter((a) => a.approvalStatus === "rejected").length,
      suspended: apps.filter((a) => a.approvalStatus === "suspended").length,
      downloads: apps.reduce((s, a) => s + Number(a.totalDownloads || 0), 0),
      reviews: apps.reduce((s, a) => s + Number(a.reviewCount || 0), 0),
    }),
    [apps]
  );

  return (
    <div className="space-y-6">
      {status !== "approved" && (
        <div
          className={`p-5 rounded-2xl border flex items-start gap-3 ${
            status === "pending"
              ? "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200"
              : "bg-red-50 border-red-200 text-red-900 dark:bg-red-950/40 dark:border-red-800 dark:text-red-200"
          }`}
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold capitalize">Account Status: {status}</p>
            <p className="text-xs mt-1 leading-relaxed">
              {status === "pending"
                ? "Your studio registration is awaiting Super Admin verification. App uploads unlock automatically once approved."
                : status === "rejected"
                ? `Your registration was rejected${profile.rejectionReason ? `: ${profile.rejectionReason}` : "."} Update your profile in Account Settings and contact support.`
                : `Your developer account is suspended${profile.rejectionReason ? `: ${profile.rejectionReason}` : "."} You cannot upload or update apps while suspended.`}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Apps"
          value={formatNumber(stats.total)}
          icon={Package}
          accent="bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400"
        />
        <KpiCard
          label="Published Apps"
          value={formatNumber(stats.published)}
          icon={CheckCircle2}
          accent="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
        />
        <KpiCard
          label="Pending Apps"
          value={formatNumber(stats.pending)}
          icon={Clock}
          accent="bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
        />
        <KpiCard
          label="Rejected Apps"
          value={formatNumber(stats.rejected)}
          icon={XCircle}
          accent="bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400"
        />
        <KpiCard
          label="Suspended Apps"
          value={formatNumber(stats.suspended)}
          icon={Ban}
          accent="bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400"
        />
        <KpiCard
          label="Total Downloads"
          value={formatNumber(stats.downloads)}
          icon={Download}
          accent="bg-barq-100 text-barq-800 dark:bg-barq-950/60 dark:text-barq-300"
        />
        <KpiCard
          label="Total Reviews"
          value={formatNumber(stats.reviews)}
          icon={MessageSquare}
          accent="bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400"
        />
      </div>

      {status === "approved" && (
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => onNavigate("upload-app")}
            className="px-5 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-sm font-bold flex items-center gap-2"
          >
            <UploadCloud className="w-4 h-4" /> Upload New App
          </button>
          <button
            onClick={() => onNavigate("app-updates")}
            className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" /> Push APK Update
          </button>
        </div>
      )}

      {/* Registration Fee & Free App Quota Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">
                Developer Fee & Free App Quota
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isPaidOrExempt
                  ? profile.feeExempt
                    ? "Your studio is fee exempt — unlimited app publishing is unlocked."
                    : payStatus === "verified"
                    ? "Registration payment verified — unlimited app publishing is unlocked."
                    : "Developer registration fee is currently disabled by Super Admin."
                  : `Fee required: ${feeCurrency} ${feeAmount.toLocaleString()} • Free quota: ${apps.length}/${effectiveFreeLimit} used`}
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              isPaidOrExempt
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : payStatus === "pending_verification"
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                : payStatus === "rejected"
                ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {profile.feeExempt
              ? "Fee Exempt"
              : payStatus === "verified"
              ? "Paid & Verified"
              : payStatus === "pending_verification"
              ? "Proof Pending Review"
              : payStatus === "rejected"
              ? "Proof Rejected"
              : !feeEnabled
              ? "No Fee Required"
              : apps.length < effectiveFreeLimit
              ? `Free Quota (${apps.length}/${effectiveFreeLimit})`
              : "Payment Required"}
          </span>
        </div>

        {profile.paymentCodeUsed && payStatus === "verified" && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <KeyRound className="w-3.5 h-3.5" />
            Verified via payment code:{" "}
            <span className="font-mono">{profile.paymentCodeUsed}</span>
          </div>
        )}

        {!profile.feeExempt && payStatus !== "verified" && (
          <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
              <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Have a Super Admin Payment Code?
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={paymentCodeInput}
                onChange={(e) =>
                  setPaymentCodeInput(e.target.value.toUpperCase())
                }
                placeholder="BARQ-XXXX-XXXX-XXXX"
                className="flex-1 min-w-[200px] px-3 py-2 font-mono text-xs rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={redeemingCode}
                onClick={handleRedeemCode}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50"
              >
                {redeemingCode ? "Verifying..." : "Apply Code"}
              </button>
            </div>
          </div>
        )}

        {!isPaidOrExempt && (
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            {(settings?.developerFeeAccountTitle ||
              settings?.developerFeeAccountNumber ||
              settings?.developerFeeInstructions) && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Payment Account Details ({feeCurrency} {feeAmount.toLocaleString()})
                </p>
                {(settings?.developerFeeAccountTitle ||
                  settings?.developerFeeAccountNumber) && (
                  <p className="font-mono text-amber-900 dark:text-amber-100">
                    {settings.developerFeeAccountTitle} — {settings.developerFeeAccountNumber}
                  </p>
                )}
                {settings?.developerFeeInstructions && (
                  <p className="text-amber-800 dark:text-amber-300">
                    {settings.developerFeeInstructions}
                  </p>
                )}
              </div>
            )}

            {payStatus === "rejected" && profile.paymentRejectionReason && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                <strong>Rejection reason:</strong> {profile.paymentRejectionReason}
              </div>
            )}

            <form onSubmit={handleSubmitProof} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="jazzcash">JazzCash</option>
                  <option value="easypaisa">EasyPaisa</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Transaction / Ref ID</label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="TXN-123456"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Receipt Screenshot</label>
                <label className="w-full px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center gap-2 cursor-pointer hover:border-barq-500">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {uploadingProof
                      ? "Uploading..."
                      : payProofUrl
                      ? "Receipt attached (replace)"
                      : "Upload receipt"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingProof}
                    onChange={handleReceiptUpload}
                  />
                </label>
              </div>
              <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                {payProofUrl && payProofUrl.startsWith("https://") ? (
                  <a
                    href={payProofUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-barq-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> View uploaded receipt
                  </a>
                ) : (
                  <span className="text-slate-500">
                    Provide a transaction ID or receipt screenshot.
                  </span>
                )}
                <button
                  type="submit"
                  disabled={submittingProof || uploadingProof}
                  className="px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
                >
                  {submittingProof
                    ? "Submitting..."
                    : payStatus === "pending_verification"
                    ? "Update Proof"
                    : "Submit Payment Proof"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-bold text-base">Recent Submissions</h3>
          <button
            onClick={() => onNavigate("my-apps")}
            className="text-xs font-semibold text-barq-700 dark:text-barq-400 hover:underline"
          >
            View all
          </button>
        </div>
        {apps.length === 0 ? (
          <EmptyState
            title="No apps submitted yet"
            description="Once approved, upload your first signed Android APK to publish on Barq App Store."
          />
        ) : (
          <div className="space-y-2.5">
            {apps.slice(0, 5).map((app) => (
              <div
                key={app.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50"
              >
                <div>
                  <p className="font-bold text-sm">{app.appName}</p>
                  <p className="text-xs text-slate-500">
                    v{app.versionName} • {formatNumber(app.totalDownloads)} downloads
                  </p>
                </div>
                <StatusBadge status={app.approvalStatus} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function MyAppsView({
  apps,
  securityScans,
  onSelectForUpdate,
  onSelectForResubmit,
}: {
  apps: AppRecord[];
  securityScans: SecurityScanRecord[];
  onSelectForUpdate: (appId: string) => void;
  onSelectForResubmit: () => void;
}) {
  if (apps.length === 0) {
    return (
      <EmptyState
        title="No applications in your studio"
        description="Use Upload New App to submit your first Android application."
      />
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-5 py-3.5">Application</th>
              <th className="text-left px-4 py-3.5">Version</th>
              <th className="text-left px-4 py-3.5">Category</th>
              <th className="text-right px-4 py-3.5">Downloads</th>
              <th className="text-right px-4 py-3.5">Rating</th>
              <th className="text-left px-4 py-3.5">Status</th>
              <th className="text-left px-4 py-3.5">Security Scan</th>
              <th className="text-left px-4 py-3.5">Last Updated</th>
              <th className="text-right px-5 py-3.5">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {apps.map((app) => (
              <tr key={app.id}>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-barq-100 dark:bg-barq-950/60 text-barq-800 dark:text-barq-300 font-bold flex items-center justify-center overflow-hidden shrink-0">
                      {app.appIconUrl ? (
                        <img
                          src={app.appIconUrl}
                          alt={app.appName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        app.appName.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div>
                      <p className="font-bold">{app.appName}</p>
                      <p className="text-xs font-mono text-slate-500">
                        {app.packageName}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  v{app.versionName} ({app.versionCode})
                </td>
                <td className="px-4 py-3.5">{app.categoryName}</td>
                <td className="px-4 py-3.5 text-right font-semibold">
                  {formatNumber(app.totalDownloads)}
                </td>
                <td className="px-4 py-3.5 text-right text-amber-500 font-semibold">
                  {app.averageRating.toFixed(1)} ({app.reviewCount})
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-col gap-1 items-start">
                    <StatusBadge status={app.approvalStatus} />
                    {app.changesRequested && (
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        Changes requested
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  {(() => {
                    const scan = app.latestScanId
                      ? securityScans.find((s) => s.id === app.latestScanId)
                      : securityScans.find((s) => s.appId === app.id);
                    if (!scan && !app.securityScanStatus) {
                      return <span className="text-xs text-slate-400">Pending scan</span>;
                    }
                    return (
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={app.securityScanStatus || scan!.malwareScanStatus} />
                        {scan && (
                          <span className="text-[11px] text-slate-500 capitalize">
                            Risk: {scan.riskLevel}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </td>
                <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                  {formatTimestamp(app.updatedAt)}
                </td>
                <td className="px-5 py-3.5 text-right">
                  {app.approvalStatus === "rejected" ? (
                    <button
                      onClick={onSelectForResubmit}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                    >
                      Fix & Resubmit
                    </button>
                  ) : app.approvalStatus !== "suspended" ? (
                    <button
                      onClick={() => onSelectForUpdate(app.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
                    >
                      Update APK
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DevAnalyticsView({ apps }: { apps: AppRecord[] }) {
  const [serverData, setServerData] = useState<DeveloperAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [source, setSource] = useState<"server" | "apps">("apps");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await developerApi.getDeveloperAnalytics();
      setServerData(payload);
      setSource("server");
    } catch {
      // Fallback to strictly owned Firestore app totals if Cloud Function is not yet deployed
      setSource("apps");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const fallback = useMemo(() => {
    const totalDownloads = apps.reduce((s, a) => s + Number(a.totalDownloads || 0), 0);
    const totalReviews = apps.reduce((s, a) => s + Number(a.reviewCount || 0), 0);
    const rated = apps.filter((a) => Number(a.reviewCount || 0) > 0);
    const averageRating =
      rated.length > 0
        ? Math.round(
            (rated.reduce((s, a) => s + Number(a.averageRating || 0), 0) / rated.length) *
              100
          ) / 100
        : 0;
    return {
      totalApps: apps.length,
      publishedApps: apps.filter((a) => a.approvalStatus === "published").length,
      totalDownloads,
      totalReviews,
      averageRating,
      downloads24h: 0,
      downloads7d: 0,
      downloads30d: 0,
      dailyDownloads: [] as Array<{ date: string; downloads: number }>,
      weeklyDownloads: [] as Array<{ week: string; downloads: number }>,
      monthlyDownloads: [] as Array<{ month: string; downloads: number }>,
      apps: apps.map((a) => ({
        appId: a.id,
        appName: a.appName,
        categoryName: a.categoryName,
        approvalStatus: a.approvalStatus,
        versionName: a.versionName,
        totalDownloads: Number(a.totalDownloads || 0),
        averageRating: Number(a.averageRating || 0),
        reviewCount: Number(a.reviewCount || 0),
      })),
    };
  }, [apps]);

  const data = serverData || fallback;

  const chartData = useMemo(
    () =>
      data.apps.map((a) => ({
        name: a.appName.slice(0, 14),
        downloads: Number(a.totalDownloads || 0),
        rating: Number(a.averageRating || 0),
      })),
    [data.apps]
  );

  const trendSeries = useMemo(() => {
    if (period === "daily") {
      return data.dailyDownloads.map((d) => ({
        label: d.date.slice(5),
        downloads: d.downloads,
      }));
    }
    if (period === "weekly") {
      return data.weeklyDownloads.map((w) => ({
        label: w.week.slice(5),
        downloads: w.downloads,
      }));
    }
    return data.monthlyDownloads.map((m) => ({
      label: m.month,
      downloads: m.downloads,
    }));
  }, [data, period]);

  if (apps.length === 0 && data.totalApps === 0) {
    return (
      <EmptyState
        title="No analytics data yet"
        description="Once your apps are published, live downloads and ratings appear here."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Privacy & Tenant Isolation Banner */}
      <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>
            <strong>
              Developer-Isolated Analytics (
              {source === "server" ? "Verified Cloud Function" : "Owned App Totals"})
            </strong>
            {" — "}Shows metrics exclusively for applications owned by your account.
            End-user emails, device tokens, and UIDs are never exposed.
          </span>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadAnalytics()}
          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 text-xs font-semibold flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Downloads"
          value={formatNumber(data.totalDownloads)}
          icon={Download}
          accent="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
        />
        <KpiCard
          label="24h / 7d / 30d"
          value={`${formatNumber(data.downloads24h)} / ${formatNumber(
            data.downloads7d
          )} / ${formatNumber(data.downloads30d)}`}
          icon={Clock}
          accent="bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400"
        />
        <KpiCard
          label="Total Reviews"
          value={formatNumber(data.totalReviews)}
          icon={MessageSquare}
          accent="bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400"
        />
        <KpiCard
          label="Average Rating"
          value={`${data.averageRating.toFixed(2)}★`}
          icon={Star}
          accent="bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400"
        />
      </div>

      {/* Trend Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h3 className="font-bold text-base">Verified Download Trend</h3>
          <div className="flex gap-1.5">
            {(["daily", "weekly", "monthly"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize border transition ${
                  period === p
                    ? "bg-barq-700 text-white border-barq-700"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
        {trendSeries.length === 0 ? (
          <p className="text-xs text-slate-500 py-10 text-center">
            Time-series download history will appear once the{" "}
            <code className="font-mono">getDeveloperAnalytics</code> Cloud Function is
            deployed and verified downloads are recorded.
          </p>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries}>
                <defs>
                  <linearGradient id="devBarqArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="downloads"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="url(#devBarqArea)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Per-App Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="font-bold text-base mb-4">Downloads by Application</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="downloads" fill="#059669" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="font-bold text-base mb-4">Average User Ratings</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 5]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="rating" fill="#d97706" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Per-App Performance Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <h3 className="font-bold text-base mb-4">Per-Application Performance</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 pr-4">Application</th>
                <th className="py-3 pr-4">Category</th>
                <th className="py-3 pr-4">Version</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 pr-4 text-right">Downloads</th>
                <th className="py-3 text-right">Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.apps.map((app) => (
                <tr key={app.appId}>
                  <td className="py-3 pr-4 font-semibold">{app.appName}</td>
                  <td className="py-3 pr-4 text-slate-500">{app.categoryName}</td>
                  <td className="py-3 pr-4 text-slate-500">v{app.versionName}</td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={app.approvalStatus} />
                  </td>
                  <td className="py-3 pr-4 text-right font-bold">
                    {formatNumber(app.totalDownloads)}
                  </td>
                  <td className="py-3 text-right text-amber-500 font-semibold">
                    {app.averageRating.toFixed(1)} ({app.reviewCount})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
