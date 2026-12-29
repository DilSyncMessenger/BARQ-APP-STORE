import React, { useState } from "react";
import { CheckCircle2, EyeOff, Send, Trash2 } from "lucide-react";
import type {
  AppRecord,
  DeveloperRecord,
  NotificationCampaignRecord,
  NotificationRecord,
  ReportRecord,
  ReviewRecord,
  UserRecord,
} from "../types";
import { adminApi } from "../api/adminApi";
import {
  ConfirmDialogState,
  EmptyState,
  StatusBadge,
  formatTimestamp,
} from "../components/UiPrimitives";

export function ReviewsView({
  reviews,
  onConfirm,
  onToast,
}: {
  reviews: ReviewRecord[];
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [filter, setFilter] = useState("all");
  const filtered = reviews.filter((r) =>
    filter === "all" ? true : r.status === filter
  );

  const moderate = async (
    id: string,
    status: "active" | "hidden" | "removed"
  ) => {
    try {
      await adminApi.moderateReview(id, status);
      onToast("success", `Review marked as ${status}.`);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Action failed.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap">
        {["all", "active", "hidden", "removed"].map((st) => (
          <button
            key={st}
            onClick={() => setFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize border transition ${
              filter === st
                ? "bg-barq-700 text-white border-barq-700"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No reviews to moderate"
          description="User reviews and ratings will appear here automatically."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold">{r.appName}</span>
                  <span className="text-amber-500 font-bold text-sm">
                    {"★".repeat(r.rating)}
                  </span>
                  <StatusBadge status={r.status} />
                  {r.reportedCount > 0 && (
                    <span className="text-xs font-bold text-rose-600">
                      {r.reportedCount} reports
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {r.comment || "(Rating only)"}
                </p>
                <p className="text-xs text-slate-500">
                  By {r.userName} • {formatTimestamp(r.createdAt)}
                </p>
              </div>
              <div className="flex items-start gap-1.5 shrink-0">
                {r.status !== "active" && (
                  <button
                    onClick={() => moderate(r.id, "active")}
                    title="Restore"
                    className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                )}
                {r.status === "active" && (
                  <button
                    onClick={() => moderate(r.id, "hidden")}
                    title="Hide Review"
                    className="p-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white"
                  >
                    <EyeOff className="w-4 h-4" />
                  </button>
                )}
                {r.status !== "removed" && (
                  <button
                    onClick={() =>
                      onConfirm({
                        title: "Remove review?",
                        message:
                          "Removes this review publicly and recalculates the parent app's average rating.",
                        confirmLabel: "Remove Review",
                        destructive: true,
                        onConfirm: () => moderate(r.id, "removed"),
                      })
                    }
                    title="Remove"
                    className="p-2 rounded-lg bg-red-600 hover:bg-red-700 text-white"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReportsView({
  reports,
  onConfirm,
  onToast,
}: {
  reports: ReportRecord[];
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [filter, setFilter] = useState("all");
  const filtered = reports.filter((r) =>
    filter === "all" ? true : r.status === filter
  );

  const updateStatus = async (
    id: string,
    status: "open" | "investigating" | "resolved" | "dismissed",
    note?: string
  ) => {
    try {
      await adminApi.resolveReport(id, status, note);
      onToast("success", `Report updated to ${status}.`);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Action failed.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap">
        {["all", "open", "investigating", "resolved", "dismissed"].map((st) => (
          <button
            key={st}
            onClick={() => setFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize border transition ${
              filter === st
                ? "bg-barq-700 text-white border-barq-700"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No reports in this queue"
          description="Safety and copyright reports submitted by users appear here."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((rep) => (
            <div
              key={rep.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold">{rep.targetName}</span>
                  <StatusBadge status={rep.status} />
                  <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-semibold capitalize">
                    {rep.reason.replace(/_/g, " ")}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {rep.details}
                </p>
                {rep.resolutionNote && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    Resolution: {rep.resolutionNote}
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  Reported by {rep.reporterName} • {formatTimestamp(rep.createdAt)}
                </p>
              </div>
              <div className="flex items-start gap-2 shrink-0 flex-wrap">
                {rep.status === "open" && (
                  <button
                    onClick={() => updateStatus(rep.id, "investigating")}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                  >
                    Investigate
                  </button>
                )}
                {rep.status !== "resolved" && (
                  <button
                    onClick={() =>
                      onConfirm({
                        title: `Resolve report on ${rep.targetName}?`,
                        message: "Add a resolution summary recorded in audit logs.",
                        confirmLabel: "Mark Resolved",
                        requireReason: true,
                        onConfirm: (note) => updateStatus(rep.id, "resolved", note),
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    Resolve
                  </button>
                )}
                {rep.status !== "dismissed" && (
                  <button
                    onClick={() =>
                      onConfirm({
                        title: "Dismiss report?",
                        message: "Closes this report without further action.",
                        confirmLabel: "Dismiss",
                        requireReason: true,
                        onConfirm: (note) =>
                          updateStatus(rep.id, "dismissed", note),
                      })
                    }
                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const AUDIENCE_OPTIONS = [
  { value: "all_users", label: "All Users (FCM Topic)" },
  { value: "selected_users", label: "Selected Users" },
  { value: "all_developers", label: "All Developers (FCM Topic)" },
  { value: "selected_developers", label: "Selected Developers" },
  { value: "custom", label: "Custom Notification" },
] as const;

const NOTIFICATION_TYPES = [
  { value: "new_app", label: "New App Published" },
  { value: "app_update", label: "App Update Available" },
  { value: "featured_app", label: "Featured App Announcement" },
  { value: "developer_approval", label: "Developer Approval" },
  { value: "developer_rejection", label: "Developer Rejection" },
  { value: "app_approval", label: "App Approval" },
  { value: "app_rejection", label: "App Rejection" },
  { value: "security_alert", label: "Security Alert (Mandatory)" },
  { value: "maintenance_alert", label: "Maintenance Alert" },
  { value: "developer_announcement", label: "Custom Announcement" },
] as const;

export function NotificationsView({
  notifications,
  campaigns = [],
  users = [],
  developers = [],
  apps = [],
  onToast,
}: {
  notifications: NotificationRecord[];
  campaigns?: NotificationCampaignRecord[];
  users?: UserRecord[];
  developers?: DeveloperRecord[];
  apps?: AppRecord[];
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [audience, setAudience] = useState<
    "all_users" | "selected_users" | "all_developers" | "selected_developers" | "custom"
  >("all_users");
  const [customTarget, setCustomTarget] = useState<"all_users" | "all_developers">("all_users");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [recipientQuery, setRecipientQuery] = useState("");
  const [type, setType] = useState("featured_app");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [relatedAppId, setRelatedAppId] = useState("");
  const [sending, setSending] = useState(false);

  const [historyTab, setHistoryTab] = useState<"campaigns" | "dispatches">("campaigns");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyTypeFilter, setHistoryTypeFilter] = useState("all");

  const toggleRecipient = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const candidateUsers = users.filter((u) => {
    const q = recipientQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.displayName || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      u.id.toLowerCase().includes(q)
    );
  });

  const candidateDevs = developers.filter((d) => {
    const q = recipientQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (d.developerName || "").toLowerCase().includes(q) ||
      (d.fullName || "").toLowerCase().includes(q) ||
      (d.email || "").toLowerCase().includes(q) ||
      d.id.toLowerCase().includes(q)
    );
  });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      (audience === "selected_users" || audience === "selected_developers") &&
      selectedIds.length === 0
    ) {
      onToast("error", "Select at least one recipient before sending.");
      return;
    }
    setSending(true);
    try {
      const res = await adminApi.sendNotifications({
        targetAudience: audience,
        recipientIds:
          audience === "selected_users" || audience === "selected_developers"
            ? selectedIds
            : undefined,
        recipientId: audience === "custom" ? customTarget : undefined,
        type,
        title: title.trim(),
        body: body.trim(),
        relatedAppId: relatedAppId || undefined,
      });
      const countLabel = res.recipientCount ?? (selectedIds.length || 1);
      onToast(
        "success",
        `Dispatched to ${countLabel} recipient(s) via Firestore & FCM.`
      );
      setTitle("");
      setBody("");
      setRelatedAppId("");
      setSelectedIds([]);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to send.");
    } finally {
      setSending(false);
    }
  };

  const filteredCampaigns = campaigns.filter((c) => {
    const q = historyQuery.trim().toLowerCase();
    const matchesType = historyTypeFilter === "all" || c.type === historyTypeFilter;
    const matchesQ =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.body.toLowerCase().includes(q) ||
      c.targetAudience.toLowerCase().includes(q);
    return matchesType && matchesQ;
  });

  const filteredDispatches = notifications.filter((n) => {
    const q = historyQuery.trim().toLowerCase();
    const matchesType = historyTypeFilter === "all" || n.type === historyTypeFilter;
    const matchesQ =
      !q ||
      n.title.toLowerCase().includes(q) ||
      n.body.toLowerCase().includes(q) ||
      n.recipientId.toLowerCase().includes(q);
    return matchesType && matchesQ;
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
      <form
        onSubmit={handleSend}
        className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 text-sm h-fit"
      >
        <div>
          <h3 className="text-base font-bold">Notification Composer</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Send targeted alerts via Cloud Firestore &amp; Firebase Cloud Messaging.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Target Audience</label>
          <select
            value={audience}
            onChange={(e) => {
              setAudience(e.target.value as typeof audience);
              setSelectedIds([]);
              setRecipientQuery("");
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {AUDIENCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {audience === "custom" && (
          <div>
            <label className="block text-xs font-semibold mb-1">
              Custom Broadcast Channel
            </label>
            <select
              value={customTarget}
              onChange={(e) =>
                setCustomTarget(e.target.value as "all_users" | "all_developers")
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all_users">All Users</option>
              <option value="all_developers">All Developers</option>
            </select>
          </div>
        )}

        {(audience === "selected_users" || audience === "selected_developers") && (
          <div className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">
                {audience === "selected_users" ? "Select Users" : "Select Developers"} (
                {selectedIds.length} selected)
              </span>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[11px] font-semibold text-rose-600 hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              type="text"
              placeholder="Search name, email, or ID..."
              value={recipientQuery}
              onChange={(e) => setRecipientQuery(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
              {audience === "selected_users"
                ? candidateUsers.slice(0, 60).map((u) => (
                    <label
                      key={u.id}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(u.id)}
                        onChange={() => toggleRecipient(u.id)}
                        className="accent-emerald-600"
                      />
                      <span className="truncate font-medium">
                        {u.displayName || "User"}
                      </span>
                      <span className="truncate text-slate-400 ml-auto text-[11px]">
                        {u.email || u.id.slice(0, 8)}
                      </span>
                    </label>
                  ))
                : candidateDevs.slice(0, 60).map((d) => (
                    <label
                      key={d.id}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 cursor-pointer text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(d.id)}
                        onChange={() => toggleRecipient(d.id)}
                        className="accent-emerald-600"
                      />
                      <span className="truncate font-medium">
                        {d.developerName || d.fullName}
                      </span>
                      <span className="truncate text-slate-400 ml-auto text-[11px]">
                        {d.email}
                      </span>
                    </label>
                  ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold mb-1">
            Notification Type
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {NOTIFICATION_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Title</label>
          <input
            required
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Barq v2.4 Update Available"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Message</label>
          <textarea
            required
            rows={4}
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a concise, actionable notification message..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Related App (Optional Deep Link)
          </label>
          <select
            value={relatedAppId}
            onChange={(e) => setRelatedAppId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">None</option>
            {apps.slice(0, 100).map((a) => (
              <option key={a.id} value={a.id}>
                {a.appName} ({a.approvalStatus})
              </option>
            ))}
          </select>
        </div>

        <button
          disabled={sending}
          type="submit"
          className="w-full py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          {sending ? "Sending..." : "Send Notification"}
        </button>
      </form>

      <div className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setHistoryTab("campaigns")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                historyTab === "campaigns"
                  ? "bg-barq-700 text-white border-barq-700"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              Campaigns ({campaigns.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab("dispatches")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                historyTab === "dispatches"
                  ? "bg-barq-700 text-white border-barq-700"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              Dispatches ({notifications.length})
            </button>
          </div>

          <div className="flex gap-2 flex-wrap">
            <input
              type="text"
              placeholder="Search history..."
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={historyTypeFilter}
              onChange={(e) => setHistoryTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all">All types</option>
              {NOTIFICATION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {historyTab === "campaigns" ? (
          filteredCampaigns.length === 0 ? (
            <EmptyState
              title="No notification campaigns yet"
              description="Dispatched campaigns appear here with audience count and FCM delivery summaries."
            />
          ) : (
            <div className="space-y-3">
              {filteredCampaigns.slice(0, 30).map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-sm">{c.title}</p>
                      <StatusBadge status={c.type} />
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {formatTimestamp(c.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                    {c.body}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 mt-2.5">
                    <span>
                      Audience:{" "}
                      <strong className="text-barq-700 dark:text-barq-400">
                        {c.targetAudience.replace(/_/g, " ")}
                      </strong>
                    </span>
                    <span>
                      Recipients: <strong>{c.recipientCount}</strong>
                    </span>
                    {typeof c.fcmDelivered === "number" && (
                      <span>
                        FCM Delivered: <strong>{c.fcmDelivered}</strong>
                        {c.fcmFailed ? ` (${c.fcmFailed} failed)` : ""}
                      </span>
                    )}
                    {c.fcmMessageId && (
                      <span className="font-mono">
                        ID: {c.fcmMessageId.slice(0, 14)}
                      </span>
                    )}
                    {c.senderEmail && <span>By: {c.senderEmail}</span>}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredDispatches.length === 0 ? (
          <EmptyState
            title="No dispatches match"
            description="Individual Firestore notification documents appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {filteredDispatches.slice(0, 40).map((n) => (
              <div
                key={n.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-sm">{n.title}</p>
                    <StatusBadge status={n.type} />
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {formatTimestamp(n.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {n.body}
                </p>
                <p className="text-[11px] font-semibold text-barq-700 dark:text-barq-400 mt-2">
                  To: {n.recipientId}
                  {n.relatedAppId ? ` • App: ${n.relatedAppId}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
