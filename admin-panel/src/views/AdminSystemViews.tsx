import React, { useEffect, useState } from "react";
import { ShieldCheck, Trash2, UserPlus } from "lucide-react";
import type {
  AdminUserRecord,
  ApprovalHistoryRecord,
  AuditLogRecord,
  SystemSettingsRecord,
} from "../types";
import { adminApi } from "../api/adminApi";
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
  });
  const [saving, setSaving] = useState(false);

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
      });
    }
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.updateSystemSettings(form);
      onToast("success", "System settings saved and logged.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-3xl space-y-5 text-sm"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1">Store Name</label>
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
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="en">English (LTR)</option>
          <option value="ur">Urdu / اردو (RTL)</option>
        </select>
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
          disabled={saving}
          type="submit"
          className="px-6 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save System Settings"}
        </button>
      </div>
    </form>
  );
}
