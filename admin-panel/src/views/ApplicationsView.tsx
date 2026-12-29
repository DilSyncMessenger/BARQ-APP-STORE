import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  MessageSquareWarning,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Upload,
  UserCheck,
  XCircle,
} from "lucide-react";
import type {
  AppRecord,
  AppVersionRecord,
  ApprovalHistoryRecord,
  CategoryRecord,
  DeveloperRecord,
  SecurityScanRecord,
} from "../types";
import { adminApi, uploadAdminAsset } from "../api/adminApi";
import {
  ConfirmDialogState,
  EmptyState,
  Modal,
  StatusBadge,
  formatBytes,
  formatNumber,
  formatTimestamp,
} from "../components/UiPrimitives";

export type AppsViewFilter =
  | "all"
  | "pending"
  | "published"
  | "rejected"
  | "suspended"
  | "featured";

export function ApplicationsView({
  mode,
  apps,
  categories,
  developers,
  versions,
  approvalHistory,
  securityScans,
  onConfirm,
  onToast,
}: {
  mode: AppsViewFilter;
  apps: AppRecord[];
  categories: CategoryRecord[];
  developers: DeveloperRecord[];
  versions: AppVersionRecord[];
  approvalHistory: ApprovalHistoryRecord[];
  securityScans: SecurityScanRecord[];
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [developerFilter, setDeveloperFilter] = useState("all");
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [scanningAppId, setScanningAppId] = useState<string | null>(null);
  const [editingApp, setEditingApp] = useState<AppRecord | null>(null);
  const [editForm, setEditForm] = useState({
    appName: "",
    shortDescription: "",
    fullDescription: "",
    whatsNew: "",
    categoryId: "",
    apkDownloadUrl: "",
    appIconUrl: "",
    signingCertificateFingerprint: "",
    privacyPolicyUrl: "",
    supportEmail: "",
    featured: false,
    trending: false,
    recommended: false,
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadingIcon, setUploadingIcon] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((app) => {
      if (
        mode === "pending" &&
        !["pending", "scanning", "security_review"].includes(app.approvalStatus)
      ) {
        return false;
      }
      if (mode === "published" && app.approvalStatus !== "published") {
        return false;
      }
      if (mode === "rejected" && app.approvalStatus !== "rejected") {
        return false;
      }
      if (mode === "suspended" && app.approvalStatus !== "suspended") {
        return false;
      }
      if (mode === "featured" && !app.featured && !app.trending && !app.recommended) {
        return false;
      }
      if (categoryFilter !== "all" && app.categoryId !== categoryFilter) {
        return false;
      }
      if (developerFilter !== "all" && app.developerId !== developerFilter) {
        return false;
      }
      if (
        q &&
        !app.appName.toLowerCase().includes(q) &&
        !app.packageName.toLowerCase().includes(q) &&
        !app.developerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [apps, mode, categoryFilter, developerFilter, search]);

  const runAction = async (
    appId: string,
    fn: () => Promise<unknown>,
    successMsg: string
  ) => {
    setBusyId(appId);
    try {
      await fn();
      onToast("success", successMsg);
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Operation failed."
      );
    } finally {
      setBusyId(null);
    }
  };

  const openEdit = (app: AppRecord) => {
    setEditingApp(app);
    setEditForm({
      appName: app.appName,
      shortDescription: app.shortDescription,
      fullDescription: app.fullDescription,
      whatsNew: app.whatsNew || "",
      categoryId: app.categoryId,
      apkDownloadUrl: app.apkDownloadUrl || "",
      appIconUrl: app.appIconUrl || "",
      signingCertificateFingerprint: app.signingCertificateFingerprint || "",
      privacyPolicyUrl: app.privacyPolicyUrl || "",
      supportEmail: app.supportEmail || "",
      featured: app.featured,
      trending: app.trending,
      recommended: app.recommended,
    });
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;
    const cat = categories.find((c) => c.id === editForm.categoryId);
    await runAction(
      editingApp.id,
      () =>
        adminApi.updateAppMetadata({
          appId: editingApp.id,
          ...editForm,
          categoryName: cat?.nameEn || editingApp.categoryName,
        }),
      `Updated metadata for ${editForm.appName}.`
    );
    setEditingApp(null);
  };

  const selectedApp = useMemo(
    () => (selectedAppId ? apps.find((a) => a.id === selectedAppId) || null : null),
    [apps, selectedAppId]
  );

  const selectedScan = useMemo(() => {
    if (!selectedApp) return null;
    if (selectedApp.latestScanId) {
      const exact = securityScans.find((s) => s.id === selectedApp.latestScanId);
      if (exact) return exact;
    }
    return securityScans.find((s) => s.appId === selectedApp.id) || null;
  }, [selectedApp, securityScans]);

  const selectedDeveloper = useMemo(() => {
    if (!selectedApp) return null;
    return (
      developers.find(
        (d) => (d.developerId || d.id) === selectedApp.developerId
      ) || null
    );
  }, [selectedApp, developers]);

  const triggerServerScan = async (app: AppRecord) => {
    setScanningAppId(app.id);
    try {
      await adminApi.scanApkArtifact(app.id);
      onToast("success", `Server security scan completed for ${app.appName}.`);
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Server APK scan failed."
      );
    } finally {
      setScanningAppId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search app name, package name, or developer..."
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-barq-600"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nameEn}
            </option>
          ))}
        </select>
        <select
          value={developerFilter}
          onChange={(e) => setDeveloperFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="all">All Developers</option>
          {developers.map((d) => (
            <option key={d.id} value={d.developerId || d.id}>
              {d.developerName}
            </option>
          ))}
        </select>
        <span className="text-xs font-semibold text-slate-500 px-2">
          {filtered.length} apps
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No applications match this filter"
          description="Adjust your search term, category, or developer filter to inspect other applications."
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-5 py-3.5">Application</th>
                  <th className="text-left px-4 py-3.5">Developer</th>
                  <th className="text-left px-4 py-3.5">Version</th>
                  <th className="text-left px-4 py-3.5">Status</th>
                  <th className="text-left px-4 py-3.5">Security Scan</th>
                  <th className="text-right px-4 py-3.5">Downloads</th>
                  <th className="text-right px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((app) => (
                  <tr
                    key={app.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-barq-100 dark:bg-barq-950/70 text-barq-800 dark:text-barq-300 font-bold flex items-center justify-center shrink-0 overflow-hidden">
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
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold truncate">{app.appName}</p>
                            {app.featured && (
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-mono truncate max-w-[240px]">
                            {app.packageName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium">{app.developerName}</p>
                      <p className="text-xs text-slate-500">{app.categoryName}</p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-medium">v{app.versionName}</p>
                      <p className="text-xs text-slate-500">
                        Code {app.versionCode} • {formatBytes(app.fileSize)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={app.approvalStatus} />
                    </td>
                    <td className="px-4 py-3.5">
                      {app.securityScanStatus ? (
                        <StatusBadge status={app.securityScanStatus} />
                      ) : (
                        <span className="text-xs text-slate-400">Not scanned</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold">
                      {formatNumber(app.totalDownloads)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <button
                          onClick={() => setSelectedAppId(app.id)}
                          title="Review App, APK & Security Scan"
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(app)}
                          title="Edit Metadata"
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        {["pending", "scanning", "security_review"].includes(
                          app.approvalStatus
                        ) && (
                          <button
                            disabled={busyId === app.id}
                            onClick={() =>
                              onConfirm({
                                title: `Approve ${app.appName}?`,
                                message:
                                  "This confirms security review passed so the app can be published.",
                                confirmLabel: "Approve App",
                                onConfirm: () =>
                                  runAction(
                                    app.id,
                                    () => adminApi.approveApplication(app.id),
                                    `${app.appName} approved.`
                                  ),
                              })
                            }
                            title="Approve"
                            className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}

                        {app.approvalStatus === "approved" && (
                          <button
                            disabled={busyId === app.id}
                            onClick={() =>
                              onConfirm({
                                title: `Publish ${app.appName}?`,
                                message:
                                  "This will make the app live in Barq App Store and notify users.",
                                confirmLabel: "Publish Live",
                                onConfirm: () =>
                                  runAction(
                                    app.id,
                                    () => adminApi.publishApplication(app.id),
                                    `${app.appName} published live.`
                                  ),
                              })
                            }
                            title="Publish"
                            className="p-2 rounded-lg bg-barq-700 hover:bg-barq-800 text-white"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        )}

                        {app.approvalStatus === "published" && (
                          <button
                            disabled={busyId === app.id}
                            onClick={() =>
                              onConfirm({
                                title: `Unpublish ${app.appName}?`,
                                message:
                                  "The app will be hidden from the public store while remaining approved.",
                                confirmLabel: "Unpublish",
                                destructive: true,
                                requireReason: true,
                                onConfirm: (reason) =>
                                  runAction(
                                    app.id,
                                    () =>
                                      adminApi.unpublishApplication(
                                        app.id,
                                        reason
                                      ),
                                    `${app.appName} unpublished.`
                                  ),
                              })
                            }
                            title="Unpublish"
                            className="p-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}

                        {["pending", "scanning", "security_review", "approved"].includes(
                          app.approvalStatus
                        ) && (
                          <button
                            disabled={busyId === app.id}
                            onClick={() =>
                              onConfirm({
                                title: `Reject ${app.appName}?`,
                                message:
                                  "The developer will be notified with your rejection reason.",
                                confirmLabel: "Reject App",
                                destructive: true,
                                requireReason: true,
                                onConfirm: (reason) =>
                                  runAction(
                                    app.id,
                                    () =>
                                      adminApi.rejectApplication(app.id, reason),
                                    `${app.appName} rejected.`
                                  ),
                              })
                            }
                            title="Reject"
                            className="p-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}

                        {app.approvalStatus !== "suspended" ? (
                          <button
                            disabled={busyId === app.id}
                            onClick={() =>
                              onConfirm({
                                title: `Suspend ${app.appName}?`,
                                message:
                                  "Suspending removes this app from public access immediately and logs a security event.",
                                confirmLabel: "Suspend App",
                                destructive: true,
                                requireReason: true,
                                onConfirm: (reason) =>
                                  runAction(
                                    app.id,
                                    () =>
                                      adminApi.suspendApplication(app.id, reason),
                                    `${app.appName} suspended.`
                                  ),
                              })
                            }
                            title="Suspend"
                            className="p-2 rounded-lg bg-red-600 hover:bg-red-700 text-white"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            disabled={busyId === app.id}
                            onClick={() =>
                              onConfirm({
                                title: `Restore ${app.appName}?`,
                                message:
                                  "Restore this suspended app back to approved status for republishing.",
                                confirmLabel: "Restore App",
                                onConfirm: () =>
                                  runAction(
                                    app.id,
                                    () =>
                                      adminApi.restoreApplication(
                                        app.id,
                                        "approved"
                                      ),
                                    `${app.appName} restored to approved.`
                                  ),
                              })
                            }
                            title="Restore"
                            className="p-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full Phase 4 Admin Review Interface Modal */}
      <Modal
        open={Boolean(selectedApp)}
        title={selectedApp ? `Security Review — ${selectedApp.appName}` : ""}
        onClose={() => setSelectedAppId(null)}
        maxWidth="max-w-4xl"
      >
        {selectedApp && (
          <div className="space-y-6 text-sm">
            {/* 1. Application Information & Privacy Policy */}
            <section className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-14 h-14 rounded-2xl bg-barq-100 dark:bg-barq-950/80 text-barq-800 dark:text-barq-300 font-bold text-lg flex items-center justify-center shrink-0 overflow-hidden border border-slate-200 dark:border-slate-700">
                    {selectedApp.appIconUrl ? (
                      <img
                        src={selectedApp.appIconUrl}
                        alt={selectedApp.appName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      selectedApp.appName.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-base font-extrabold">{selectedApp.appName}</h4>
                    <p className="text-xs font-mono text-slate-500 break-all">
                      {selectedApp.packageName}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedApp.categoryName} • Support: {selectedApp.supportEmail || "Not provided"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={selectedApp.approvalStatus} />
                  {selectedApp.changesRequested && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                      Changes Requested
                    </span>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedApp.fullDescription || selectedApp.shortDescription}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                <span className="font-semibold text-slate-600 dark:text-slate-400">
                  Privacy Policy:
                </span>
                {selectedApp.privacyPolicyUrl?.startsWith("https://") ? (
                  <a
                    href={selectedApp.privacyPolicyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-barq-700 dark:text-barq-400 font-semibold hover:underline break-all"
                  >
                    {selectedApp.privacyPolicyUrl}
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">
                    {selectedApp.privacyPolicyUrl
                      ? `Non-HTTPS URL: ${selectedApp.privacyPolicyUrl}`
                      : "Missing Privacy Policy URL"}
                  </span>
                )}
              </div>

              {(selectedApp.approvedByAdminId || selectedApp.publishedByAdminId) && (
                <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                  {selectedApp.approvedByAdminId && (
                    <span>
                      Approved by <strong className="font-mono">{selectedApp.approvedByAdminId}</strong>{" "}
                      ({formatTimestamp(selectedApp.approvalDate)})
                    </span>
                  )}
                  {selectedApp.approvedVersionName && (
                    <span>
                      Approved Build: v{selectedApp.approvedVersionName} ({selectedApp.approvedVersionCode})
                    </span>
                  )}
                </div>
              )}
            </section>

            {/* 2. Developer Information */}
            <section className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
              <h4 className="font-bold flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-barq-600" /> Developer Information
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Studio Name</p>
                  <p className="font-bold">{selectedDeveloper?.developerName || selectedApp.developerName}</p>
                </div>
                <div>
                  <p className="text-slate-500">Contact Email</p>
                  <p className="font-semibold break-all">{selectedDeveloper?.email || "—"}</p>
                </div>
                <div>
                  <p className="text-slate-500">Account Status / Country</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <StatusBadge
                      status={selectedDeveloper?.status || selectedDeveloper?.accountStatus || "unknown"}
                    />
                    <span className="text-slate-600 dark:text-slate-400">
                      {selectedDeveloper?.country || "—"}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* 3. APK Binary Details */}
            <section className="space-y-2">
              <h4 className="font-bold">APK Artifact Details</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[11px] uppercase text-slate-500">Version</p>
                  <p className="font-bold mt-0.5">
                    {selectedApp.versionName} (code {selectedApp.versionCode})
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[11px] uppercase text-slate-500">File Size</p>
                  <p className="font-bold mt-0.5">{formatBytes(selectedApp.fileSize)}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[11px] uppercase text-slate-500">Min SDK</p>
                  <p className="font-bold mt-0.5">API {selectedApp.minimumSdk}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-[11px] uppercase text-slate-500">Storage Path</p>
                  <p className="font-mono truncate mt-0.5" title={selectedApp.apkStoragePath || "—"}>
                    {selectedApp.apkStoragePath ? "Private /apks/" : "Missing"}
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <p>
                  <span className="text-slate-500">Download URL: </span>
                  <span className="font-mono break-all">
                    {selectedApp.apkDownloadUrl || "Not provided"}
                  </span>
                </p>
                <p>
                  <span className="text-slate-500">SHA-256: </span>
                  <span className="font-mono break-all">{selectedApp.apkSha256 || "Missing"}</span>
                </p>
                <p>
                  <span className="text-slate-500">Signing Certificate SHA-256: </span>
                  <span className="font-mono break-all">
                    {selectedScan?.signingCertFingerprint ||
                      selectedApp.signingCertificateFingerprint ||
                      "Not extracted yet"}
                  </span>
                </p>
              </div>
            </section>

            {/* 4. Real Server Security Scan Results */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold flex items-center gap-2">
                  {selectedScan?.passedRequiredChecks ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                  )}
                  Real Server Security Scan Results
                </h4>
                <button
                  type="button"
                  disabled={
                    scanningAppId === selectedApp.id ||
                    (!selectedApp.apkStoragePath &&
                      !(
                        selectedApp.apkDownloadUrl?.startsWith("https://") &&
                        /^[a-f0-9]{64}$/i.test(selectedApp.apkSha256 || "")
                      ))
                  }
                  onClick={() => triggerServerScan(selectedApp)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-barq-700 hover:bg-barq-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${scanningAppId === selectedApp.id ? "animate-spin" : ""}`}
                  />
                  {scanningAppId === selectedApp.id
                    ? "Scanning APK..."
                    : selectedScan
                    ? "Re-run Server Scan"
                    : selectedApp.apkStoragePath
                    ? "Run Server Scan"
                    : "Verify APK Metadata"}
                </button>
              </div>

              {!selectedScan ? (
                selectedApp.securityScanStatus === "clean" ? (
                  <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <div>
                      <p className="font-bold">Spark Integrity Check Passed</p>
                      <p className="mt-0.5">
                        HTTPS APK download URL &amp; 64-char SHA-256 checksum are verified. Ready for admin approval.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">No completed server scan yet</p>
                      <p className="mt-0.5">
                        Click <strong>{selectedApp.apkStoragePath ? "Run Server Scan" : "Verify APK Metadata"}</strong> above to validate this build before approving.
                      </p>
                    </div>
                  </div>
                )
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                    <span className="font-semibold">Gate Status:</span>
                    <StatusBadge status={selectedScan.passedRequiredChecks ? "approved" : "failed"} />
                    <span className="font-semibold ml-2">Risk Level:</span>
                    <StatusBadge status={selectedScan.riskLevel} />
                    <span className="font-semibold ml-2">Malware Engine ({selectedScan.malwareProvider}):</span>
                    <StatusBadge status={selectedScan.malwareScanStatus} />
                    <span className="text-slate-500 ml-auto">
                      {formatTimestamp(selectedScan.scannedAt)}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300">
                    <p className="font-semibold">Malware Lookup Report</p>
                    <p className="mt-0.5">{selectedScan.malwareMessage}</p>
                    {selectedScan.malwareScanStatus === "clean" && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
                        Malicious: {selectedScan.malwareMaliciousCount} • Suspicious: {selectedScan.malwareSuspiciousCount}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { label: "ZIP Magic Header", ok: selectedScan.validZipHeader },
                      { label: "APK Structure Valid", ok: selectedScan.validApkStructure },
                      { label: "AndroidManifest.xml", ok: selectedScan.hasManifest },
                      { label: `DEX Bytecode (${selectedScan.dexFileCount})`, ok: selectedScan.hasDex },
                      { label: "v1 JAR Signature", ok: selectedScan.hasV1Signature },
                      { label: "v2/v3 Sig Block", ok: selectedScan.hasV2V3SignatureBlock },
                    ].map((chk) => (
                      <div
                        key={chk.label}
                        className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800"
                      >
                        <span className="font-medium truncate">{chk.label}</span>
                        {chk.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>

                  {selectedScan.sha256MatchedClient === false && (
                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 font-semibold">
                      Integrity Mismatch: Server-computed SHA-256 does NOT match the checksum submitted by the developer!
                    </div>
                  )}

                  {selectedScan.structureErrors.length > 0 && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 space-y-1">
                      <p className="font-bold text-rose-800 dark:text-rose-200">
                        Structural Validation Errors
                      </p>
                      <ul className="list-disc pl-4 text-rose-700 dark:text-rose-300 space-y-0.5">
                        {selectedScan.structureErrors.map((errMsg, idx) => (
                          <li key={idx}>{errMsg}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedScan.dangerousApis.length > 0 && (
                    <div className="p-3 rounded-xl border border-orange-200 dark:border-orange-900 bg-orange-50/60 dark:bg-orange-950/30 space-y-2">
                      <p className="font-bold text-orange-900 dark:text-orange-200">
                        Flagged Dangerous API Signatures ({selectedScan.dangerousApis.length})
                      </p>
                      <div className="space-y-1.5">
                        {selectedScan.dangerousApis.map((api, idx) => (
                          <div
                            key={`${api.id}-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px] bg-white/70 dark:bg-slate-900/60 px-2.5 py-1.5 rounded-lg"
                          >
                            <span className="font-mono break-all">
                              {api.pattern} <span className="text-slate-500">({api.entry})</span>
                            </span>
                            <StatusBadge status={api.severity} />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 5. Declared & Suspicious Permissions */}
            <section className="space-y-2">
              <h4 className="font-bold">
                Permissions ({(selectedScan?.detectedPermissions || selectedApp.permissionsList || []).length})
              </h4>
              {(selectedScan?.suspiciousPermissions?.length || 0) > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {selectedScan!.suspiciousPermissions.map((perm) => (
                    <span
                      key={perm}
                      className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300 border border-red-200 dark:border-red-800"
                    >
                      HIGH RISK: {perm.replace("android.permission.", "")}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {(selectedScan?.detectedPermissions || selectedApp.permissionsList || []).map(
                  (perm) => (
                    <span
                      key={perm}
                      className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      {perm.replace("android.permission.", "")}
                    </span>
                  )
                )}
                {(selectedScan?.detectedPermissions || selectedApp.permissionsList || []).length === 0 && (
                  <p className="text-xs text-slate-500">
                    No Android permissions extracted yet. Run a server scan to parse AndroidManifest.xml.
                  </p>
                )}
              </div>
            </section>

            {/* 6. Screenshots Gallery */}
            <section className="space-y-2">
              <h4 className="font-bold">
                App Screenshots ({selectedApp.screenshots?.length || 0})
              </h4>
              {selectedApp.screenshots && selectedApp.screenshots.length > 0 ? (
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {selectedApp.screenshots.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 w-28 h-48 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 hover:ring-2 hover:ring-barq-600"
                    >
                      <img
                        src={url}
                        alt={`Screenshot ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No screenshots uploaded.</p>
              )}
            </section>

            {/* 7. Version & Approval History */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h4 className="font-bold mb-2">Version History</h4>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {versions
                    .filter((v) => v.appId === selectedApp.id)
                    .map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold">
                            v{v.versionName} ({v.versionCode}) • {formatBytes(v.fileSize)}
                          </p>
                          <p className="text-slate-500 font-mono truncate">
                            {v.apkSha256 || "—"}
                          </p>
                        </div>
                        <StatusBadge status={v.approvalStatus} />
                      </div>
                    ))}
                  {versions.filter((v) => v.appId === selectedApp.id).length === 0 && (
                    <p className="text-xs text-slate-500">No version logs found.</p>
                  )}
                </div>
              </div>

              <div>
                <h4 className="font-bold mb-2">Approval History</h4>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {approvalHistory
                    .filter((h) => h.appId === selectedApp.id)
                    .map((h) => (
                      <div
                        key={h.id}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <p className="font-semibold">
                          {h.previousStatus} → {h.newStatus}
                          {h.reason ? ` — ${h.reason}` : ""}
                        </p>
                        <p className="text-slate-500 mt-0.5">
                          {h.actorEmail || h.actorId} • {formatTimestamp(h.createdAt)}
                        </p>
                      </div>
                    ))}
                  {approvalHistory.filter((h) => h.appId === selectedApp.id).length === 0 && (
                    <p className="text-xs text-slate-500">No approval transitions yet.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Admin Decision Action Bar */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
              {["pending", "scanning", "security_review"].includes(
                selectedApp.approvalStatus
              ) && (
                <button
                  type="button"
                  disabled={
                    busyId === selectedApp.id ||
                    !(
                      selectedScan?.passedRequiredChecks ||
                      selectedApp.securityScanStatus === "clean" ||
                      (!selectedApp.apkStoragePath &&
                        selectedApp.apkDownloadUrl?.startsWith("https://") &&
                        /^[a-f0-9]{64}$/i.test(selectedApp.apkSha256 || ""))
                    )
                  }
                  title="Approve application"
                  onClick={() =>
                    onConfirm({
                      title: `Approve ${selectedApp.appName}?`,
                      message:
                        "This records your Admin ID, approval timestamp, verified SHA-256 hash, and version before publishing.",
                      confirmLabel: "Approve App",
                      onConfirm: () =>
                        runAction(
                          selectedApp.id,
                          () => adminApi.approveApplication(selectedApp.id),
                          `${selectedApp.appName} approved.`
                        ),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" /> Approve
                </button>
              )}

              {selectedApp.approvalStatus === "approved" && (
                <button
                  type="button"
                  disabled={busyId === selectedApp.id}
                  onClick={() =>
                    onConfirm({
                      title: `Publish ${selectedApp.appName}?`,
                      message:
                        "Publishes this verified build live on Barq App Store (SHA-256 must match approved scan).",
                      confirmLabel: "Publish Live",
                      onConfirm: () =>
                        runAction(
                          selectedApp.id,
                          () => adminApi.publishApplication(selectedApp.id),
                          `${selectedApp.appName} published live.`
                        ),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-xs font-bold"
                >
                  <Send className="w-4 h-4" /> Publish Live
                </button>
              )}

              {["pending", "scanning", "security_review", "approved"].includes(
                selectedApp.approvalStatus
              ) && (
                <>
                  <button
                    type="button"
                    disabled={busyId === selectedApp.id}
                    onClick={() =>
                      onConfirm({
                        title: `Request Changes — ${selectedApp.appName}`,
                        message:
                          "Returns this submission to the developer with revision notes so they can fix issues and resubmit.",
                        confirmLabel: "Send Revision Request",
                        requireReason: true,
                        reasonPlaceholder:
                          "Describe what needs to be updated (e.g., privacy policy URL, permissions, screenshots)...",
                        onConfirm: (reason) =>
                          runAction(
                            selectedApp.id,
                            () => adminApi.requestAppChanges(selectedApp.id, reason),
                            `Requested changes for ${selectedApp.appName}.`
                          ),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                  >
                    <MessageSquareWarning className="w-4 h-4" /> Request Changes
                  </button>

                  <button
                    type="button"
                    disabled={busyId === selectedApp.id}
                    onClick={() =>
                      onConfirm({
                        title: `Reject ${selectedApp.appName}?`,
                        message:
                          "Rejects this application and notifies the developer with your reason.",
                        confirmLabel: "Reject App",
                        destructive: true,
                        requireReason: true,
                        onConfirm: (reason) =>
                          runAction(
                            selectedApp.id,
                            () => adminApi.rejectApplication(selectedApp.id, reason),
                            `${selectedApp.appName} rejected.`
                          ),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                </>
              )}

              {selectedApp.approvalStatus !== "suspended" && (
                <button
                  type="button"
                  disabled={busyId === selectedApp.id}
                  onClick={() =>
                    onConfirm({
                      title: `Suspend ${selectedApp.appName}?`,
                      message:
                        "Immediately removes this app from public access and records a security audit log.",
                      confirmLabel: "Suspend App",
                      destructive: true,
                      requireReason: true,
                      onConfirm: (reason) =>
                        runAction(
                          selectedApp.id,
                          () => adminApi.suspendApplication(selectedApp.id, reason),
                          `${selectedApp.appName} suspended.`
                        ),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                >
                  <Ban className="w-4 h-4" /> Suspend
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Metadata Modal */}
      <Modal
        open={Boolean(editingApp)}
        title={editingApp ? `Edit ${editingApp.appName}` : ""}
        onClose={() => setEditingApp(null)}
      >
        <form onSubmit={saveEdit} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">App Name</label>
              <input
                required
                value={editForm.appName}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, appName: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={editForm.categoryId}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, categoryId: e.target.value }))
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
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Short Description
            </label>
            <input
              required
              value={editForm.shortDescription}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, shortDescription: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Full Description
            </label>
            <textarea
              required
              rows={4}
              value={editForm.fullDescription}
              onChange={(e) =>
                setEditForm((f) => ({ ...f, fullDescription: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                HTTPS APK Download URL (Direct .apk link)
              </label>
              <input
                type="url"
                placeholder="https://github.com/user/repo/releases/download/v1.0/app.apk"
                value={editForm.apkDownloadUrl}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    apkDownloadUrl: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                App Icon URL (HTTPS)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  placeholder="https://... or upload"
                  value={editForm.appIconUrl}
                  onChange={(e) =>
                    setEditForm((f) => ({
                      ...f,
                      appIconUrl: e.target.value,
                    }))
                  }
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
                <label className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 text-xs font-semibold shrink-0">
                  <Upload className="w-4 h-4" />
                  {uploadingIcon ? "..." : "Upload"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingIcon}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingIcon(true);
                      try {
                        const url = await uploadAdminAsset("icons", file);
                        setEditForm((f) => ({ ...f, appIconUrl: url }));
                        onToast("success", "App icon uploaded to Cloudinary.");
                      } catch (err) {
                        onToast(
                          "error",
                          err instanceof Error ? err.message : "Icon upload failed."
                        );
                      } finally {
                        setUploadingIcon(false);
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Signing Certificate Fingerprint (Optional SHA-256 — leave blank to skip cert pin)
            </label>
            <input
              placeholder="64-char SHA-256 cert fingerprint (or leave blank)"
              value={editForm.signingCertificateFingerprint}
              onChange={(e) =>
                setEditForm((f) => ({
                  ...f,
                  signingCertificateFingerprint: e.target.value,
                }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Privacy Policy URL
              </label>
              <input
                value={editForm.privacyPolicyUrl}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    privacyPolicyUrl: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Support Email
              </label>
              <input
                value={editForm.supportEmail}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, supportEmail: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.featured}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, featured: e.target.checked }))
                }
                className="rounded text-barq-700"
              />
              Featured App
            </label>
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.trending}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, trending: e.target.checked }))
                }
                className="rounded text-barq-700"
              />
              Trending
            </label>
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.recommended}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, recommended: e.target.checked }))
                }
                className="rounded text-barq-700"
              />
              Recommended
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingApp(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-semibold"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
