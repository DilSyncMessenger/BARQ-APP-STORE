import React, { useEffect, useState } from "react";
import { CreditCard, Palette, ShieldCheck, Sparkles, Trash2, Upload, UserPlus } from "lucide-react";
import type {
  AdminUserRecord,
  ApprovalHistoryRecord,
  AuditLogRecord,
  SystemSettingsRecord,
} from "../types";
import { adminApi, uploadAdminAsset } from "../api/adminApi";
import {
  ConfirmDialogState,
  EmptyState,
  StatusBadge,
  formatTimestamp,
} from "../components/UiPrimitives";

export function SecurityLogsView({
  auditLogs,
  approvalHistory,
}: {
  auditLogs: AuditLogRecord[];
  approvalHistory: ApprovalHistoryRecord[];
}) {
  const [tab, setTab] = useState<"audit" | "approval">("audit");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab("audit")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
              tab === "audit"
                ? "bg-barq-700 text-white border-barq-700"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            Admin Audit Logs ({auditLogs.length})
          </button>
          <button
            onClick={() => setTab("approval")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
              tab === "approval"
                ? "bg-barq-700 text-white border-barq-700"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            Approval History ({approvalHistory.length})
          </button>
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter logs..."
          className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 min-w-[220px]"
        />
      </div>

      {tab === "audit" ? (
        auditLogs.length === 0 ? (
          <EmptyState
            title="No audit events"
            description="Every privileged backend operation is recorded immutably here."
          />
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left px-5 py-3">Action</th>
                    <th className="text-left px-4 py-3">Summary</th>
                    <th className="text-left px-4 py-3">Actor</th>
                    <th className="text-left px-5 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {auditLogs
                    .filter(
                      (l) =>
                        !q ||
                        l.action.toLowerCase().includes(q) ||
                        l.summary.toLowerCase().includes(q) ||
                        (l.actorEmail || "").toLowerCase().includes(q)
                    )
                    .map((log) => (
                      <tr key={log.id}>
                        <td className="px-5 py-3 font-mono text-xs font-bold text-barq-700 dark:text-barq-400">
                          {log.action}
                        </td>
                        <td className="px-4 py-3 text-xs">{log.summary}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {log.actorEmail || log.actorId}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                          {formatTimestamp(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-5 py-3">App</th>
                  <th className="text-left px-4 py-3">Transition</th>
                  <th className="text-left px-4 py-3">Reason</th>
                  <th className="text-left px-4 py-3">Actor</th>
                  <th className="text-left px-5 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {approvalHistory
                  .filter(
                    (h) =>
                      !q ||
                      h.appName.toLowerCase().includes(q) ||
                      h.newStatus.toLowerCase().includes(q)
                  )
                  .map((h) => (
                    <tr key={h.id}>
                      <td className="px-5 py-3 font-semibold text-xs">
                        {h.appName}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {h.previousStatus} → <strong>{h.newStatus}</strong>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {h.reason || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {h.actorEmail || h.actorId}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatTimestamp(h.createdAt)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminSettingsView({
  admins,
  isSuperAdmin,
  onConfirm,
  onToast,
}: {
  admins: AdminUserRecord[];
  isSuperAdmin: boolean;
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [targetUid, setTargetUid] = useState("");
  const [level, setLevel] = useState<"super_admin" | "admin" | "moderator">(
    "admin"
  );

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.manageAdminRole({
        targetUid: targetUid.trim(),
        action: "grant",
        level,
      });
      onToast("success", `Assigned ${level} role.`);
      setTargetUid("");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Role update failed.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-barq-50 dark:bg-barq-950/50 border border-barq-200 dark:border-barq-800 rounded-2xl p-5 flex items-start gap-3">
        <ShieldCheck className="w-6 h-6 text-barq-700 dark:text-barq-400 shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-bold text-barq-950 dark:text-barq-100">
            Role & MFA Security Controls
          </p>
          <p className="text-barq-800/80 dark:text-barq-200/80 text-xs mt-1">
            Admin privileges are assigned exclusively via the server-side{" "}
            <code className="font-mono">manageAdminRole</code> and{" "}
            <code className="font-mono">bootstrapSuperAdmin</code> Cloud Functions.
            Enable SMS/TOTP MFA in Firebase Console for every administrator account.
          </p>
        </div>
      </div>

      {isSuperAdmin && (
        <form
          onSubmit={handleGrant}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-wrap gap-3 items-end"
        >
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold mb-1">
              Target Firebase User UID
            </label>
            <input
              required
              value={targetUid}
              onChange={(e) => setTargetUid(e.target.value)}
              placeholder="Paste Firebase Auth UID..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Level</label>
            <select
              value={level}
              onChange={(e) =>
                setLevel(
                  e.target.value as "super_admin" | "admin" | "moderator"
                )
              }
              className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="admin">Admin</option>
              <option value="moderator">Moderator</option>
              <option value="super_admin">Super Admin</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" /> Assign Role
          </button>
        </form>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="text-left px-5 py-3">Administrator</th>
              <th className="text-left px-4 py-3">Level</th>
              <th className="text-left px-4 py-3">MFA Policy</th>
              <th className="text-right px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {admins.map((a) => (
              <tr key={a.id}>
                <td className="px-5 py-3">
                  <p className="font-bold">{a.displayName || "Admin"}</p>
                  <p className="text-xs text-slate-500">{a.email}</p>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={a.level} />
                </td>
                <td className="px-4 py-3">
                  <button
                    disabled={!isSuperAdmin}
                    onClick={async () => {
                      await adminApi.updateAdminMfaPolicy({
                        adminId: a.adminId || a.id,
                        mfaRequired: !a.mfaRequired,
                      });
                      onToast("success", "Updated MFA policy.");
                    }}
                    className="text-xs font-semibold text-barq-700 dark:text-barq-400 hover:underline disabled:opacity-50"
                  >
                    {a.mfaRequired ? "Required" : "Optional"}
                  </button>
                </td>
                <td className="px-5 py-3 text-right">
                  {isSuperAdmin && (
                    <button
                      onClick={() =>
                        onConfirm({
                          title: `Revoke admin access for ${a.email}?`,
                          message:
                            "Removes administrative custom claims immediately.",
                          confirmLabel: "Revoke Role",
                          destructive: true,
                          onConfirm: async () => {
                            await adminApi.manageAdminRole({
                              targetUid: a.adminId || a.id,
                              action: "revoke",
                              level: a.level,
                            });
                            onToast("success", "Admin privileges revoked.");
                          },
                        })
                      }
                      className="p-2 rounded-lg bg-red-600 hover:bg-red-700 text-white"
                      title="Revoke"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SystemSettingsView({
  settings,
  onToast,
}: {
  settings: SystemSettingsRecord | null;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [form, setForm] = useState({
    storeName: "Barq App Store",
    storeDescription: "Fast, verified Android application marketplace.",
    contactEmail: "barqappofficial@gmail.com",
    privacyPolicyUrl: "",
    termsUrl: "",
    maintenanceMode: false,
    registrationsOpen: true,
    downloadsEnabled: true,
    defaultLanguage: "en" as "en" | "ur",
    storeLogoUrl: "",
    storeFaviconUrl: "",
    primaryColorHex: "#047857",
    storeTaglineEn: "Fast, verified Android marketplace",
    storeTaglineUr: "تیز اور تصدیق شدہ اینڈرائیڈ ایپ اسٹور",
    footerText: "",
    supportWhatsapp: "",
    websiteUrl: "",
    developerFeeEnabled: false,
    developerFeeAmount: 0,
    developerFeeCurrency: "PKR",
    developerFeeAccountTitle: "",
    developerFeeAccountNumber: "",
    developerFeeInstructions: "",
    freeAppModeEnabled: true,
    defaultFreeAppLimit: 2,
  });
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        storeName: settings.storeName || "Barq App Store",
        storeDescription: settings.storeDescription || "",
        contactEmail: settings.contactEmail || "barqappofficial@gmail.com",
        privacyPolicyUrl: settings.privacyPolicyUrl || "",
        termsUrl: settings.termsUrl || "",
        maintenanceMode: Boolean(settings.maintenanceMode),
        registrationsOpen: settings.registrationsOpen !== false,
        downloadsEnabled: settings.downloadsEnabled !== false,
        defaultLanguage: settings.defaultLanguage === "ur" ? "ur" : "en",
        storeLogoUrl: settings.storeLogoUrl || "",
        storeFaviconUrl: settings.storeFaviconUrl || "",
        primaryColorHex: settings.primaryColorHex || "#047857",
        storeTaglineEn: settings.storeTaglineEn || "",
        storeTaglineUr: settings.storeTaglineUr || "",
        footerText: settings.footerText || "",
        supportWhatsapp: settings.supportWhatsapp || "",
        websiteUrl: settings.websiteUrl || "",
        developerFeeEnabled: Boolean(settings.developerFeeEnabled),
        developerFeeAmount: Number(settings.developerFeeAmount || 0),
        developerFeeCurrency: settings.developerFeeCurrency || "PKR",
        developerFeeAccountTitle: settings.developerFeeAccountTitle || "",
        developerFeeAccountNumber: settings.developerFeeAccountNumber || "",
        developerFeeInstructions: settings.developerFeeInstructions || "",
        freeAppModeEnabled: settings.freeAppModeEnabled !== false,
        defaultFreeAppLimit:
          typeof settings.defaultFreeAppLimit === "number"
            ? settings.defaultFreeAppLimit
            : 2,
      });
    }
  }, [settings]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadAdminAsset("branding", file);
      setForm((f) => ({ ...f, storeLogoUrl: url }));
      onToast("success", "Store logo uploaded to Cloudinary.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Logo upload failed.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleFaviconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFavicon(true);
    try {
      const url = await uploadAdminAsset("branding", file);
      setForm((f) => ({ ...f, storeFaviconUrl: url }));
      onToast("success", "Browser tab icon (favicon) uploaded to Cloudinary.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Favicon upload failed.");
    } finally {
      setUploadingFavicon(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.updateSystemSettings(form);
      onToast("success", "Branding, payment & store settings saved.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6 text-sm">
      {/* 1. Global Branding Control */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <Palette className="w-5 h-5 text-barq-700 dark:text-emerald-400" />
          <div>
            <h3 className="font-bold text-base">Global Branding (Web & Android App)</h3>
            <p className="text-xs text-slate-500">
              Controls the store name, logo, colors, taglines, and footer across Admin Panel, Developer Portal, and Android app.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-barq-50 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
            {form.storeLogoUrl?.startsWith("https://") ? (
              <img
                src={form.storeLogoUrl}
                alt="Store Logo"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-extrabold text-barq-700 text-lg">
                {(form.storeName || "B").slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>
          <div className="flex-1 min-w-[220px] space-y-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-4 h-4" />
              {uploadingLogo ? "Uploading..." : "Upload Store Logo (Cloudinary)"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploadingLogo}
                onChange={handleLogoUpload}
              />
            </label>
            <input
              value={form.storeLogoUrl}
              onChange={(e) =>
                setForm((f) => ({ ...f, storeLogoUrl: e.target.value }))
              }
              placeholder="Or paste https:// logo URL"
              className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
            {(form.storeFaviconUrl || form.storeLogoUrl)?.startsWith("https://") ? (
              <img
                src={form.storeFaviconUrl || form.storeLogoUrl}
                alt="Browser Tab Icon"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-bold text-slate-500 text-xs">ICO</span>
            )}
          </div>
          <div className="flex-1 min-w-[220px] space-y-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-4 h-4" />
              {uploadingFavicon ? "Uploading..." : "Upload Browser Tab Icon / Favicon"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploadingFavicon}
                onChange={handleFaviconUpload}
              />
            </label>
            <input
              value={form.storeFaviconUrl}
              onChange={(e) =>
                setForm((f) => ({ ...f, storeFaviconUrl: e.target.value }))
              }
              placeholder="Optional https:// favicon URL (defaults to Store Logo)"
              className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>
        </div>

        <p className="text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-800/60 rounded-xl px-3 py-2">
          Note: Browser tab icon, store logo, name, colors, taglines, banners, footer, WhatsApp, and website update instantly from here. The Android home-screen launcher icon is compiled inside the APK and requires rebuilding the app to change.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Store Name *</label>
            <input
              required
              value={form.storeName}
              onChange={(e) =>
                setForm((f) => ({ ...f, storeName: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Primary Brand Color (Hex)
            </label>
            <div className="flex gap-2 items-center">
              <input
                type="color"
                value={
                  /^#[0-9a-fA-F]{6}$/.test(form.primaryColorHex)
                    ? form.primaryColorHex
                    : "#047857"
                }
                onChange={(e) =>
                  setForm((f) => ({ ...f, primaryColorHex: e.target.value }))
                }
                className="w-11 h-10 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer p-0.5 bg-transparent"
              />
              <input
                value={form.primaryColorHex}
                onChange={(e) =>
                  setForm((f) => ({ ...f, primaryColorHex: e.target.value }))
                }
                placeholder="#047857"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Tagline (English)</label>
            <input
              value={form.storeTaglineEn}
              onChange={(e) =>
                setForm((f) => ({ ...f, storeTaglineEn: e.target.value }))
              }
              placeholder="Fast, verified Android marketplace"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Tagline (Urdu)</label>
            <input
              dir="rtl"
              value={form.storeTaglineUr}
              onChange={(e) =>
                setForm((f) => ({ ...f, storeTaglineUr: e.target.value }))
              }
              placeholder="تیز اور تصدیق شدہ اینڈرائیڈ ایپ اسٹور"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Footer Text</label>
            <input
              value={form.footerText}
              onChange={(e) =>
                setForm((f) => ({ ...f, footerText: e.target.value }))
              }
              placeholder="© 2027 Barq App Store"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Support WhatsApp</label>
            <input
              value={form.supportWhatsapp}
              onChange={(e) =>
                setForm((f) => ({ ...f, supportWhatsapp: e.target.value }))
              }
              placeholder="+92 300 0000000"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Official Website (HTTPS)</label>
            <input
              value={form.websiteUrl}
              onChange={(e) =>
                setForm((f) => ({ ...f, websiteUrl: e.target.value }))
              }
              placeholder="https://barqstore.app"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      </div>

      {/* 2. Developer Registration Fee (Play Store-style) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-barq-700 dark:text-emerald-400" />
            <div>
              <h3 className="font-bold text-base">Developer Registration Fee</h3>
              <p className="text-xs text-slate-500">
                Charge a one-time Play Store-style fee for developer accounts. Developers submit payment proof and you verify it.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={form.developerFeeEnabled}
            onChange={(e) =>
              setForm((f) => ({ ...f, developerFeeEnabled: e.target.checked }))
            }
            className="w-5 h-5 accent-barq-700"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Fee Amount</label>
            <input
              type="number"
              min={0}
              max={10000000}
              value={form.developerFeeAmount}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  developerFeeAmount: Number(e.target.value || 0),
                }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Currency</label>
            <select
              value={form.developerFeeCurrency}
              onChange={(e) =>
                setForm((f) => ({ ...f, developerFeeCurrency: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="PKR">PKR</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="AED">AED</option>
              <option value="SAR">SAR</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Account Title</label>
            <input
              value={form.developerFeeAccountTitle}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  developerFeeAccountTitle: e.target.value,
                }))
              }
              placeholder="e.g. Barq App Store Pvt Ltd"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Account Number / JazzCash / EasyPaisa / IBAN
          </label>
          <input
            value={form.developerFeeAccountNumber}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                developerFeeAccountNumber: e.target.value,
              }))
            }
            placeholder="e.g. 0300-1234567 / PK00XXXX..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Payment Instructions (shown to developers)
          </label>
          <textarea
            rows={2}
            value={form.developerFeeInstructions}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                developerFeeInstructions: e.target.value,
              }))
            }
            placeholder="Transfer fee to the account above, then enter your transaction ID and upload the receipt screenshot."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
      </div>

      {/* 3. Free App Publishing Quota Control */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-barq-700 dark:text-emerald-400" />
            <div>
              <h3 className="font-bold text-base">Free App Publishing Control</h3>
              <p className="text-xs text-slate-500">
                Allow unpaid developers to publish a limited number of free apps before requiring fee payment. Override per developer inside Developers view.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={form.freeAppModeEnabled}
            onChange={(e) =>
              setForm((f) => ({ ...f, freeAppModeEnabled: e.target.checked }))
            }
            className="w-5 h-5 accent-barq-700"
          />
        </div>

        <div className="max-w-xs">
          <label className="block text-xs font-semibold mb-1">
            Default Free Apps Allowed per Developer
          </label>
          <input
            type="number"
            min={0}
            max={1000}
            value={form.defaultFreeAppLimit}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                defaultFreeAppLimit: Math.max(0, Number(e.target.value || 0)),
              }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Set to 0 to require payment before the very first app.
          </p>
        </div>
      </div>

      {/* 4. General Store Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">
              Contact Email
            </label>
            <input
              type="email"
              required
              value={form.contactEmail}
              onChange={(e) =>
                setForm((f) => ({ ...f, contactEmail: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Default Store Language
            </label>
            <select
              value={form.defaultLanguage}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  defaultLanguage: e.target.value === "ur" ? "ur" : "en",
                }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="en">English (LTR)</option>
              <option value="ur">Urdu / اردو (RTL)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Store Description
          </label>
          <textarea
            rows={3}
            value={form.storeDescription}
            onChange={(e) =>
              setForm((f) => ({ ...f, storeDescription: e.target.value }))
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
              value={form.privacyPolicyUrl}
              onChange={(e) =>
                setForm((f) => ({ ...f, privacyPolicyUrl: e.target.value }))
              }
              placeholder="https://barqstore.app/privacy"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Terms of Service URL (HTTPS)
            </label>
            <input
              value={form.termsUrl}
              onChange={(e) =>
                setForm((f) => ({ ...f, termsUrl: e.target.value }))
              }
              placeholder="https://barqstore.app/terms"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-semibold">Maintenance Mode</p>
              <p className="text-xs text-slate-500">
                Temporarily pauses public marketplace browsing during upgrades.
              </p>
            </div>
            <input
              type="checkbox"
              checked={form.maintenanceMode}
              onChange={(e) =>
                setForm((f) => ({ ...f, maintenanceMode: e.target.checked }))
              }
              className="w-5 h-5 accent-red-600"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-semibold">Open Developer & User Registrations</p>
              <p className="text-xs text-slate-500">
                Allow new accounts and developer applications.
              </p>
            </div>
            <input
              type="checkbox"
              checked={form.registrationsOpen}
              onChange={(e) =>
                setForm((f) => ({ ...f, registrationsOpen: e.target.checked }))
              }
              className="w-5 h-5 accent-barq-700"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-semibold">APK Downloads Enabled</p>
              <p className="text-xs text-slate-500">
                Emergency kill-switch for signed APK downloads.
              </p>
            </div>
            <input
              type="checkbox"
              checked={form.downloadsEnabled}
              onChange={(e) =>
                setForm((f) => ({ ...f, downloadsEnabled: e.target.checked }))
              }
              className="w-5 h-5 accent-barq-700"
            />
          </label>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            disabled={saving || uploadingLogo || uploadingFavicon}
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Branding & System Settings"}
          </button>
        </div>
      </div>
    </form>
  );
}
