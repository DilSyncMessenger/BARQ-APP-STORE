import { useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Eye,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";
import type { AppRecord, DeveloperRecord } from "../types";
import { adminApi } from "../api/adminApi";
import {
  ConfirmDialogState,
  EmptyState,
  Modal,
  StatusBadge,
  formatNumber,
  formatTimestamp,
} from "../components/UiPrimitives";

export function DevelopersView({
  developers,
  apps,
  onConfirm,
  onToast,
}: {
  developers: DeveloperRecord[];
  apps: AppRecord[];
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedDev, setSelectedDev] = useState<DeveloperRecord | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return developers.filter((d) => {
      const st = d.status || d.accountStatus || "pending";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (
        q &&
        !d.developerName.toLowerCase().includes(q) &&
        !d.fullName.toLowerCase().includes(q) &&
        !d.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [developers, search, statusFilter]);

  const devApps = (dev: DeveloperRecord) =>
    apps.filter((a) => a.developerId === (dev.developerId || dev.id));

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
            placeholder="Search developer name, studio, or email..."
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-barq-600"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
        <span className="text-xs font-semibold text-slate-500 px-2">
          {filtered.length} developers
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No developers found"
          description="Registered developer accounts will appear here for verification and review."
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-5 py-3.5">Studio</th>
                  <th className="text-left px-4 py-3.5">Contact</th>
                  <th className="text-left px-4 py-3.5">Apps</th>
                  <th className="text-left px-4 py-3.5">Status</th>
                  <th className="text-right px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((dev) => {
                  const st = dev.status || dev.accountStatus || "pending";
                  const owned = devApps(dev);
                  const dl = owned.reduce(
                    (sum, a) => sum + Number(a.totalDownloads || 0),
                    0
                  );
                  return (
                    <tr key={dev.id}>
                      <td className="px-5 py-3.5">
                        <p className="font-bold">{dev.developerName}</p>
                        <p className="text-xs text-slate-500">
                          {dev.fullName} • {dev.country}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p>{dev.email}</p>
                        <p className="text-xs text-slate-500">
                          {dev.mobileNumber || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold">{owned.length} apps</p>
                        <p className="text-xs text-slate-500">
                          {formatNumber(dl)} downloads
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={st} />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedDev(dev)}
                            title="View Profile"
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {st === "pending" && (
                            <>
                              <button
                                onClick={() =>
                                  onConfirm({
                                    title: `Approve ${dev.developerName}?`,
                                    message:
                                      "This grants the developer custom claim and permits submitting applications.",
                                    confirmLabel: "Approve Developer",
                                    onConfirm: () =>
                                      run(
                                        () =>
                                          adminApi.approveDeveloper(
                                            dev.developerId || dev.id
                                          ),
                                        `${dev.developerName} approved.`
                                      ),
                                  })
                                }
                                title="Approve"
                                className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() =>
                                  onConfirm({
                                    title: `Reject ${dev.developerName}?`,
                                    message:
                                      "The applicant will be notified with your rejection reason.",
                                    confirmLabel: "Reject",
                                    destructive: true,
                                    requireReason: true,
                                    onConfirm: (reason) =>
                                      run(
                                        () =>
                                          adminApi.rejectDeveloper(
                                            dev.developerId || dev.id,
                                            reason
                                          ),
                                        `${dev.developerName} rejected.`
                                      ),
                                  })
                                }
                                title="Reject"
                                className="p-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {st === "approved" && (
                            <button
                              onClick={() =>
                                onConfirm({
                                  title: `Suspend ${dev.developerName}?`,
                                  message:
                                    "Revokes developer privileges immediately so they cannot submit or update apps.",
                                  confirmLabel: "Suspend Developer",
                                  destructive: true,
                                  requireReason: true,
                                  onConfirm: (reason) =>
                                    run(
                                      () =>
                                        adminApi.suspendDeveloper(
                                          dev.developerId || dev.id,
                                          reason
                                        ),
                                      `${dev.developerName} suspended.`
                                    ),
                                })
                              }
                              title="Suspend"
                              className="p-2 rounded-lg bg-red-600 hover:bg-red-700 text-white"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
                          {(st === "suspended" || st === "rejected") && (
                            <button
                              onClick={() =>
                                onConfirm({
                                  title: `Reactivate ${dev.developerName}?`,
                                  message:
                                    "Restores approved developer status and submission permissions.",
                                  confirmLabel: "Reactivate",
                                  onConfirm: () =>
                                    run(
                                      () =>
                                        adminApi.reactivateDeveloper(
                                          dev.developerId || dev.id
                                        ),
                                      `${dev.developerName} reactivated.`
                                    ),
                                })
                              }
                              title="Reactivate"
                              className="p-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Developer Profile & App History Modal */}
      <Modal
        open={Boolean(selectedDev)}
        title={selectedDev ? selectedDev.developerName : ""}
        onClose={() => setSelectedDev(null)}
        maxWidth="max-w-2xl"
      >
        {selectedDev && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-base">{selectedDev.fullName}</p>
                <p className="text-slate-500">
                  {selectedDev.email} • {selectedDev.country}
                </p>
              </div>
              <StatusBadge
                status={selectedDev.status || selectedDev.accountStatus || "pending"}
              />
            </div>

            <p className="text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl">
              {selectedDev.description}
            </p>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-barq-50 dark:bg-barq-950/40">
                <p className="text-xs text-slate-500">Total Apps</p>
                <p className="text-xl font-extrabold">{devApps(selectedDev).length}</p>
              </div>
              <div className="p-3 rounded-xl bg-barq-50 dark:bg-barq-950/40">
                <p className="text-xs text-slate-500">Published</p>
                <p className="text-xl font-extrabold">
                  {
                    devApps(selectedDev).filter(
                      (a) => a.approvalStatus === "published"
                    ).length
                  }
                </p>
              </div>
              <div className="p-3 rounded-xl bg-barq-50 dark:bg-barq-950/40">
                <p className="text-xs text-slate-500">Downloads</p>
                <p className="text-xl font-extrabold">
                  {formatNumber(
                    devApps(selectedDev).reduce(
                      (s, a) => s + Number(a.totalDownloads || 0),
                      0
                    )
                  )}
                </p>
              </div>
            </div>

            <div>
              <h4 className="font-bold mb-2">Developer App History</h4>
              <div className="space-y-2">
                {devApps(selectedDev).map((app) => (
                  <div
                    key={app.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold">{app.appName}</p>
                      <p className="text-xs text-slate-500">
                        v{app.versionName} • {formatTimestamp(app.updatedAt)}
                      </p>
                    </div>
                    <StatusBadge status={app.approvalStatus} />
                  </div>
                ))}
                {devApps(selectedDev).length === 0 && (
                  <p className="text-xs text-slate-500">
                    No applications submitted by this developer yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
