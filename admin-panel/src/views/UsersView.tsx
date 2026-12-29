import { useMemo, useState } from "react";
import { Ban, Eye, RotateCcw, Search } from "lucide-react";
import type { DownloadRecord, ReviewRecord, UserRecord } from "../types";
import { adminApi } from "../api/adminApi";
import {
  ConfirmDialogState,
  EmptyState,
  Modal,
  StatusBadge,
  formatTimestamp,
} from "../components/UiPrimitives";

export function UsersView({
  users,
  downloads,
  reviews,
  onConfirm,
  onToast,
}: {
  users: UserRecord[];
  downloads: DownloadRecord[];
  reviews: ReviewRecord[];
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== "all" && u.accountStatus !== statusFilter) {
        return false;
      }
      if (
        q &&
        !u.displayName.toLowerCase().includes(q) &&
        !(u.email || "").toLowerCase().includes(q) &&
        !(u.userId || u.id).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [users, search, statusFilter]);

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    try {
      await fn();
      onToast("success", okMsg);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Action failed.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user display name, email, or UID..."
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-barq-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="all">All Accounts</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <span className="text-xs font-semibold text-slate-500 px-2">
          {filtered.length} users
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No users match your search"
          description="Registered users will appear here once they sign in to Barq App Store."
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-5 py-3.5">User</th>
                  <th className="text-left px-4 py-3.5">Role</th>
                  <th className="text-left px-4 py-3.5">Language</th>
                  <th className="text-left px-4 py-3.5">Status</th>
                  <th className="text-left px-4 py-3.5">Joined</th>
                  <th className="text-right px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((user) => (
                  <tr key={user.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-bold">{user.displayName}</p>
                      <p className="text-xs text-slate-500">
                        {user.email || user.id}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={user.role} />
                    </td>
                    <td className="px-4 py-3.5 uppercase text-xs font-semibold">
                      {user.preferredLanguage || "en"}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={user.accountStatus} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatTimestamp(user.createdAt)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedUser(user)}
                          title="View User Activity"
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {user.accountStatus === "active" ? (
                          <button
                            onClick={() =>
                              onConfirm({
                                title: `Suspend ${user.displayName}?`,
                                message:
                                  "Disables sign-in access in Firebase Auth and marks the account suspended.",
                                confirmLabel: "Suspend User",
                                destructive: true,
                                requireReason: true,
                                onConfirm: (reason) =>
                                  run(
                                    () =>
                                      adminApi.setUserAccountStatus(
                                        user.userId || user.id,
                                        "suspended",
                                        reason
                                      ),
                                    `${user.displayName} suspended.`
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
                            onClick={() =>
                              onConfirm({
                                title: `Reactivate ${user.displayName}?`,
                                message:
                                  "Re-enables account access immediately.",
                                confirmLabel: "Reactivate",
                                onConfirm: () =>
                                  run(
                                    () =>
                                      adminApi.setUserAccountStatus(
                                        user.userId || user.id,
                                        "active"
                                      ),
                                    `${user.displayName} reactivated.`
                                  ),
                              })
                            }
                            title="Reactivate"
                            className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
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

      <Modal
        open={Boolean(selectedUser)}
        title={selectedUser ? `${selectedUser.displayName} — Activity` : ""}
        onClose={() => setSelectedUser(null)}
        maxWidth="max-w-2xl"
      >
        {selectedUser && (
          <div className="space-y-5 text-sm">
            <div>
              <h4 className="font-bold mb-2">Recent Downloads</h4>
              <div className="space-y-2">
                {downloads
                  .filter((d) => d.userId === (selectedUser.userId || selectedUser.id))
                  .slice(0, 8)
                  .map((d) => (
                    <div
                      key={d.id}
                      className="flex justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs"
                    >
                      <span className="font-semibold">
                        {d.appName} v{d.versionName}
                      </span>
                      <span className="text-slate-500">
                        {formatTimestamp(d.createdAt)}
                      </span>
                    </div>
                  ))}
                {downloads.filter(
                  (d) => d.userId === (selectedUser.userId || selectedUser.id)
                ).length === 0 && (
                  <p className="text-xs text-slate-500">No download activity recorded.</p>
                )}
              </div>
            </div>

            <div>
              <h4 className="font-bold mb-2">Reviews Authored</h4>
              <div className="space-y-2">
                {reviews
                  .filter((r) => r.userId === (selectedUser.userId || selectedUser.id))
                  .map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <div className="flex justify-between font-semibold mb-1">
                        <span>
                          {r.appName} — {r.rating}/5 ★
                        </span>
                        <StatusBadge status={r.status} />
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{r.comment}</p>
                    </div>
                  ))}
                {reviews.filter(
                  (r) => r.userId === (selectedUser.userId || selectedUser.id)
                ).length === 0 && (
                  <p className="text-xs text-slate-500">No reviews submitted yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
