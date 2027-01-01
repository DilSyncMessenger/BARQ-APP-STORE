import { useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import type {
  AppRecord,
  DeveloperRecord,
  PaymentCodeRecord,
  SystemSettingsRecord,
} from "../types";
import { adminApi, generatePaymentCode } from "../api/adminApi";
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
  paymentCodes,
  settings,
  onConfirm,
  onToast,
}: {
  developers: DeveloperRecord[];
  apps: AppRecord[];
  paymentCodes: PaymentCodeRecord[];
  settings?: SystemSettingsRecord | null;
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [tab, setTab] = useState<"developers" | "codes">("developers");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [selectedDevId, setSelectedDevId] = useState<string | null>(null);
  const [quotaExempt, setQuotaExempt] = useState(false);
  const [quotaOverride, setQuotaOverride] = useState("-1");
  const [savingQuota, setSavingQuota] = useState(false);

  // Payment Code Generator state
  const [codeValue, setCodeValue] = useState("");
  const [codeLabel, setCodeLabel] = useState("");
  const [codeAmount, setCodeAmount] = useState(() =>
    String(settings?.developerFeeAmount ?? 0)
  );
  const [codeCurrency, setCodeCurrency] = useState(
    () => settings?.developerFeeCurrency || "PKR"
  );
  const [codeEmail, setCodeEmail] = useState("");
  const [codeFeeExempt, setCodeFeeExempt] = useState(false);
  const [codeFreeLimit, setCodeFreeLimit] = useState("-1");
  const [codeAutoApprove, setCodeAutoApprove] = useState(true);
  const [codeExpiryDays, setCodeExpiryDays] = useState("30");
  const [creatingCode, setCreatingCode] = useState(false);
  const [codeFilter, setCodeFilter] = useState<"all" | "active" | "used" | "revoked">("all");
  const [codeSearch, setCodeSearch] = useState("");

  const selectedDev = useMemo(
    () => (selectedDevId ? developers.find((d) => d.id === selectedDevId) || null : null),
    [developers, selectedDevId]
  );

  const openDevModal = (dev: DeveloperRecord) => {
    setSelectedDevId(dev.id);
    setQuotaExempt(Boolean(dev.feeExempt));
    setQuotaOverride(
      typeof dev.freeAppLimitOverride === "number"
        ? String(dev.freeAppLimitOverride)
        : "-1"
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return developers.filter((d) => {
      const st = d.status || d.accountStatus || "pending";
      const pay = d.feeExempt ? "exempt" : d.paymentStatus || "unpaid";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (paymentFilter !== "all" && pay !== paymentFilter) return false;
      if (
        q &&
        !d.developerName.toLowerCase().includes(q) &&
        !d.fullName.toLowerCase().includes(q) &&
        !d.email.toLowerCase().includes(q) &&
        !(d.paymentReference || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [developers, search, statusFilter, paymentFilter]);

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

  const filteredCodes = useMemo(() => {
    const q = codeSearch.trim().toLowerCase();
    return paymentCodes.filter((c) => {
      if (codeFilter !== "all" && c.status !== codeFilter) return false;
      if (
        q &&
        !c.code.toLowerCase().includes(q) &&
        !(c.label || "").toLowerCase().includes(q) &&
        !(c.assignedEmail || "").toLowerCase().includes(q) &&
        !(c.usedByEmail || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [paymentCodes, codeFilter, codeSearch]);

  const activeCodeCount = useMemo(
    () => paymentCodes.filter((c) => c.status === "active").length,
    [paymentCodes]
  );

  const handleGeneratePreview = () => {
    try {
      setCodeValue(generatePaymentCode());
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Could not generate code.");
    }
  };

  const handleCreateCode = async () => {
    setCreatingCode(true);
    try {
      const parsedAmount = Number(codeAmount);
      const parsedLimit = Number.parseInt(codeFreeLimit, 10);
      const parsedDays = Number.parseInt(codeExpiryDays, 10);
      const res = await adminApi.createPaymentCode({
        customCode: codeValue,
        label: codeLabel,
        amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
        currency: codeCurrency || settings?.developerFeeCurrency || "PKR",
        feeExempt: codeFeeExempt,
        freeAppLimit: Number.isFinite(parsedLimit) ? parsedLimit : -1,
        autoApproveDeveloper: codeAutoApprove,
        assignedEmail: codeEmail,
        expiresInDays: Number.isFinite(parsedDays) ? parsedDays : 0,
      });
      setCodeValue("");
      setCodeLabel("");
      setCodeEmail("");
      try {
        await navigator.clipboard.writeText(res.code);
        onToast("success", `Payment code ${res.code} created and copied!`);
      } catch {
        onToast("success", `Payment code ${res.code} created!`);
      }
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Failed to create payment code."
      );
    } finally {
      setCreatingCode(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      onToast("success", `Copied ${code} to clipboard.`);
    } catch {
      onToast("error", "Clipboard permission blocked. Copy manually.");
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="inline-flex rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 gap-1">
        <button
          onClick={() => setTab("developers")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
            tab === "developers"
              ? "bg-barq-700 text-white"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          Developers ({developers.length})
        </button>
        <button
          onClick={() => setTab("codes")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 ${
            tab === "codes"
              ? "bg-barq-700 text-white"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          Payment Codes ({activeCodeCount} active)
        </button>
      </div>

      {tab === "codes" ? (
        <div className="space-y-5">
          {/* Generate Payment Code Form */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-barq-700 dark:text-emerald-400" />
                Generate Unique Payment Code
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Issue a single-use code to a developer who paid you. When they enter it during registration or login, their payment is verified automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Code (blank = auto-generate)
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={codeValue}
                    onChange={(e) => setCodeValue(e.target.value.toUpperCase())}
                    placeholder="BARQ-XXXX-XXXX-XXXX"
                    className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={handleGeneratePreview}
                    title="Generate random code"
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Note / Label (optional)
                </label>
                <input
                  value={codeLabel}
                  onChange={(e) => setCodeLabel(e.target.value)}
                  placeholder="e.g. Paid via JazzCash - Ali Studio"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Lock to Email (optional, recommended)
                </label>
                <input
                  type="email"
                  value={codeEmail}
                  onChange={(e) => setCodeEmail(e.target.value)}
                  placeholder="developer@gmail.com"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Amount Paid
                </label>
                <input
                  type="number"
                  min={0}
                  value={codeAmount}
                  onChange={(e) => setCodeAmount(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Currency
                </label>
                <input
                  value={codeCurrency}
                  onChange={(e) => setCodeCurrency(e.target.value.toUpperCase())}
                  placeholder="PKR"
                  maxLength={12}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Free App Quota (-1 = default)
                </label>
                <input
                  type="number"
                  min={-1}
                  max={1000}
                  value={codeFreeLimit}
                  onChange={(e) => setCodeFreeLimit(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Expires in Days (0 = never)
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={codeExpiryDays}
                  onChange={(e) => setCodeExpiryDays(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap gap-5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={codeAutoApprove}
                    onChange={(e) => setCodeAutoApprove(e.target.checked)}
                    className="w-4 h-4 accent-barq-700"
                  />
                  Auto-approve developer on redeem
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={codeFeeExempt}
                    onChange={(e) => setCodeFeeExempt(e.target.checked)}
                    className="w-4 h-4 accent-barq-700"
                  />
                  Fee exempt (VIP / unlimited)
                </label>
              </div>
              <button
                type="button"
                disabled={creatingCode}
                onClick={handleCreateCode}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-xs font-bold disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {creatingCode ? "Creating..." : "Create & Copy Code"}
              </button>
            </div>
          </div>

          {/* Filter & Search Codes */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                value={codeSearch}
                onChange={(e) => setCodeSearch(e.target.value)}
                placeholder="Search code, label, assigned or used email..."
                className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <select
              value={codeFilter}
              onChange={(e) =>
                setCodeFilter(e.target.value as "all" | "active" | "used" | "revoked")
              }
              className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all">All Codes</option>
              <option value="active">Active</option>
              <option value="used">Used</option>
              <option value="revoked">Revoked</option>
            </select>
            <span className="text-xs font-semibold text-slate-500 px-2">
              {filteredCodes.length} codes
            </span>
          </div>

          {filteredCodes.length === 0 ? (
            <EmptyState
              title="No payment codes yet"
              description="Generate a single-use payment code above to share with paid developers."
            />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="text-left px-5 py-3.5">Code</th>
                      <th className="text-left px-4 py-3.5">Terms</th>
                      <th className="text-left px-4 py-3.5">Assigned / Used By</th>
                      <th className="text-left px-4 py-3.5">Status</th>
                      <th className="text-right px-5 py-3.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCodes.map((pc) => {
                      const tone =
                        pc.status === "active"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : pc.status === "used"
                          ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300";
                      return (
                        <tr key={pc.id}>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs tracking-wide">
                                {pc.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyCode(pc.code)}
                                title="Copy code"
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {pc.label && (
                              <p className="text-xs text-slate-500 mt-0.5">{pc.label}</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <p className="font-semibold">
                              {pc.feeExempt
                                ? "Fee Exempt"
                                : `${pc.currency} ${pc.amount}`}
                            </p>
                            <p className="text-slate-500">
                              {pc.autoApproveDeveloper ? "Auto-approve" : "Verify only"}
                              {pc.freeAppLimit >= 0
                                ? ` • ${pc.freeAppLimit} free apps`
                                : ""}
                            </p>
                            {pc.expiresAt && (
                              <p className="text-[11px] text-slate-400">
                                Exp: {formatTimestamp(pc.expiresAt)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            {pc.status === "used" ? (
                              <>
                                <p className="font-semibold">
                                  {pc.usedByEmail || pc.usedBy || "—"}
                                </p>
                                <p className="text-slate-500">
                                  Used {formatTimestamp(pc.usedAt)}
                                </p>
                              </>
                            ) : pc.assignedEmail ? (
                              <p className="font-semibold text-amber-700 dark:text-amber-300">
                                Locked: {pc.assignedEmail}
                              </p>
                            ) : (
                              <p className="text-slate-400">Any developer</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${tone}`}
                            >
                              {pc.status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex justify-end gap-1.5">
                              {pc.status === "active" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    run(
                                      () => adminApi.revokePaymentCode(pc.code),
                                      `Revoked ${pc.code}.`
                                    )
                                  }
                                  title="Revoke code"
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                >
                                  Revoke
                                </button>
                              )}
                              {pc.status === "revoked" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    run(
                                      () => adminApi.reactivatePaymentCode(pc.code),
                                      `Reactivated ${pc.code}.`
                                    )
                                  }
                                  title="Reactivate code"
                                  className="px-2.5 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                >
                                  Reactivate
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onConfirm({
                                    title: `Delete code ${pc.code}?`,
                                    message:
                                      "This permanently removes the payment code record.",
                                    confirmLabel: "Delete Code",
                                    destructive: true,
                                    onConfirm: () =>
                                      run(
                                        () => adminApi.deletePaymentCode(pc.code),
                                        `Deleted ${pc.code}.`
                                      ),
                                  })
                                }
                                title="Delete code"
                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
        </div>
      ) : (
        <>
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
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        >
          <option value="all">All Payments</option>
          <option value="pending_verification">Pending Proof</option>
          <option value="verified">Paid / Verified</option>
          <option value="exempt">Fee Exempt</option>
          <option value="rejected">Proof Rejected</option>
          <option value="unpaid">Unpaid</option>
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
                  <th className="text-left px-4 py-3.5">Payment & Quota</th>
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
                  const effectiveLimit =
                    typeof dev.freeAppLimitOverride === "number" &&
                    dev.freeAppLimitOverride >= 0
                      ? dev.freeAppLimitOverride
                      : settings?.freeAppModeEnabled
                      ? Number(settings.defaultFreeAppLimit || 0)
                      : 0;
                  const payLabel = dev.feeExempt
                    ? "Exempt"
                    : dev.paymentStatus === "verified"
                    ? "Paid"
                    : dev.paymentStatus === "pending_verification"
                    ? "Proof Pending"
                    : dev.paymentStatus === "rejected"
                    ? "Proof Rejected"
                    : "Unpaid";
                  const payTone = dev.feeExempt || dev.paymentStatus === "verified"
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : dev.paymentStatus === "pending_verification"
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    : dev.paymentStatus === "rejected"
                    ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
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
                      <td className="px-4 py-3.5 space-y-1">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${payTone}`}
                        >
                          {payLabel}
                        </span>
                        <p className="text-[11px] text-slate-500">
                          {dev.feeExempt || dev.paymentStatus === "verified"
                            ? "Unlimited apps"
                            : `Free quota: ${owned.length}/${effectiveLimit}`}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={st} />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => openDevModal(dev)}
                            title="View Profile, Payment & Quota"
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
        </>
      )}

      {/* Developer Profile, Payment Verification & Free Quota Modal */}
      <Modal
        open={Boolean(selectedDev)}
        title={selectedDev ? selectedDev.developerName : ""}
        onClose={() => setSelectedDevId(null)}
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

            {/* Registration Payment Verification Panel */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-800/30">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-barq-700 dark:text-emerald-400" />
                  Developer Fee & Payment Proof
                </h4>
                <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  {selectedDev.feeExempt
                    ? "Fee Exempt"
                    : (selectedDev.paymentStatus || "unpaid").replace(/_/g, " ")}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Method</p>
                  <p className="font-semibold capitalize">
                    {(selectedDev.paymentMethod || "—").replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Amount</p>
                  <p className="font-semibold">
                    {selectedDev.paymentAmount
                      ? `${selectedDev.paymentCurrency || settings?.developerFeeCurrency || "PKR"} ${selectedDev.paymentAmount}`
                      : settings?.developerFeeEnabled
                      ? `${settings.developerFeeCurrency || "PKR"} ${settings.developerFeeAmount || 0}`
                      : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Transaction Ref / Code</p>
                  <p className="font-mono font-semibold break-all">
                    {selectedDev.paymentCodeUsed || selectedDev.paymentReference || "—"}
                  </p>
                </div>
              </div>

              {selectedDev.paymentCodeUsed && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  <KeyRound className="w-3.5 h-3.5" />
                  Verified via code: <span className="font-mono">{selectedDev.paymentCodeUsed}</span>
                </div>
              )}

              {selectedDev.paymentProofUrl?.startsWith("https://") && (
                <a
                  href={selectedDev.paymentProofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-barq-700 dark:text-emerald-400 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> View Uploaded Receipt Screenshot
                </a>
              )}

              {selectedDev.paymentRejectionReason && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                  Last payment rejection: {selectedDev.paymentRejectionReason}
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {selectedDev.paymentStatus !== "verified" && (
                  <>
                    <button
                      onClick={() =>
                        run(
                          () =>
                            adminApi.verifyDeveloperPayment(
                              selectedDev.developerId || selectedDev.id,
                              true
                            ),
                          `Payment verified & ${selectedDev.developerName} approved.`
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      Verify Payment & Approve
                    </button>
                    <button
                      onClick={() =>
                        run(
                          () =>
                            adminApi.verifyDeveloperPayment(
                              selectedDev.developerId || selectedDev.id,
                              false
                            ),
                          `Payment verified for ${selectedDev.developerName}.`
                        )
                      }
                      className="px-3.5 py-2 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    >
                      Verify Payment Only
                    </button>
                  </>
                )}
                {selectedDev.paymentStatus !== "rejected" && (
                  <button
                    onClick={() =>
                      onConfirm({
                        title: `Reject payment proof for ${selectedDev.developerName}?`,
                        message:
                          "The developer will be notified to resubmit valid payment proof.",
                        confirmLabel: "Reject Payment",
                        destructive: true,
                        requireReason: true,
                        onConfirm: (reason) =>
                          run(
                            () =>
                              adminApi.rejectDeveloperPayment(
                                selectedDev.developerId || selectedDev.id,
                                reason
                              ),
                            `Payment proof rejected for ${selectedDev.developerName}.`
                          ),
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                  >
                    Reject Proof
                  </button>
                )}
              </div>
            </div>

            {/* Per-Developer Free App Quota & Fee Exemption */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <h4 className="font-bold">Free App Quota & Fee Exemption</h4>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold">Fee Exempt (VIP / Free Developer)</p>
                  <p className="text-[11px] text-slate-500">
                    Allows unlimited publishing without paying the registration fee.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={quotaExempt}
                  onChange={(e) => setQuotaExempt(e.target.checked)}
                  className="w-5 h-5 accent-barq-700"
                />
              </label>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-[11px] font-semibold mb-1">
                    Free App Limit Override (-1 = use global default:{" "}
                    {settings?.freeAppModeEnabled
                      ? settings.defaultFreeAppLimit || 0
                      : 0}
                    )
                  </label>
                  <input
                    type="number"
                    min={-1}
                    max={1000}
                    value={quotaOverride}
                    onChange={(e) => setQuotaOverride(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <button
                  disabled={savingQuota}
                  onClick={async () => {
                    setSavingQuota(true);
                    const parsed = Number.parseInt(quotaOverride, 10);
                    await run(
                      () =>
                        adminApi.updateDeveloperQuota(
                          selectedDev.developerId || selectedDev.id,
                          quotaExempt,
                          Number.isFinite(parsed) ? parsed : -1
                        ),
                      "Developer quota & exemption updated."
                    );
                    setSavingQuota(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingQuota ? "Saving..." : "Save Quota"}
                </button>
              </div>
            </div>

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
