import React, { useState } from "react";
import {
  updatePassword,
  verifyBeforeUpdateEmail,
  type User,
} from "firebase/auth";
import { CreditCard, ExternalLink, KeyRound, Trash2, Upload } from "lucide-react";
import type { DeveloperProfile, SystemSettingsRecord } from "../types";
import {
  developerApi,
  uploadDeveloperImage,
} from "../api/developerApi";

export function AccountSettingsView({
  user,
  profile,
  settings,
  onToast,
}: {
  user: User;
  profile: DeveloperProfile;
  settings?: SystemSettingsRecord | null;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [form, setForm] = useState({
    fullName: profile.fullName || "",
    developerName: profile.developerName || "",
    mobileNumber: profile.mobileNumber || "",
    country: profile.country || "",
    description: profile.description || "",
    website: profile.website || "",
    profileImageUrl: profile.profileImageUrl || "",
  });
  const [newPassword, setNewPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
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
  const payStatus = profile.paymentStatus || "unpaid";

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const url = await uploadDeveloperImage({
        uid: user.uid,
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
      onToast("success", "Payment proof submitted for review.");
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
          ? `Code ${res.codeUsed} verified — your studio is now approved!`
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

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadDeveloperImage({
        uid: user.uid,
        kind: "avatar",
        file,
      });
      setForm((f) => ({ ...f, profileImageUrl: url }));
      onToast("success", "Profile picture uploaded.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Upload failed.");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await developerApi.updateDeveloperProfile(form);
      onToast("success", "Developer profile updated.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updatePassword(user, newPassword);
      setNewPassword("");
      onToast("success", "Password updated successfully.");
    } catch (err) {
      onToast(
        "error",
        err instanceof Error
          ? err.message
          : "Re-authenticate before changing your password."
      );
    }
  };

  const handleEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await verifyBeforeUpdateEmail(user, newEmail.trim());
      setNewEmail("");
      onToast(
        "success",
        "Verification link sent to your new email address."
      );
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Email update failed."
      );
    }
  };

  const handleDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteReason.trim().length < 5) return;
    try {
      await developerApi.requestDeveloperDeletion(deleteReason.trim());
      setDeleteReason("");
      setConfirmDelete(false);
      onToast(
        "success",
        "Account deletion request submitted for compliance review."
      );
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Request failed.");
    }
  };

  return (
    <div className="space-y-6 max-w-3xl text-sm">
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <h3 className="text-base font-bold">Studio Profile</h3>

        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-barq-100 dark:bg-barq-950/60 overflow-hidden flex items-center justify-center font-bold text-barq-800">
            {form.profileImageUrl ? (
              <img
                src={form.profileImageUrl}
                alt="Developer avatar"
                className="w-full h-full object-cover"
              />
            ) : (
              (form.developerName || "D").slice(0, 1).toUpperCase()
            )}
          </div>
          <label className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 shrink-0">
            <Upload className="w-4 h-4" /> Change Picture
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleAvatarUpload}
            />
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Profile Image URL (HTTPS)
          </label>
          <input
            value={form.profileImageUrl}
            onChange={(e) =>
              setForm((f) => ({ ...f, profileImageUrl: e.target.value }))
            }
            placeholder="https://example.com/studio-logo.png"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              required
              value={form.fullName}
              onChange={(e) =>
                setForm((f) => ({ ...f, fullName: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Developer Name
            </label>
            <input
              required
              value={form.developerName}
              onChange={(e) =>
                setForm((f) => ({ ...f, developerName: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">
              Phone Number
            </label>
            <input
              value={form.mobileNumber}
              onChange={(e) =>
                setForm((f) => ({ ...f, mobileNumber: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Country</label>
            <input
              required
              value={form.country}
              onChange={(e) =>
                setForm((f) => ({ ...f, country: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Website</label>
          <input
            value={form.website}
            onChange={(e) =>
              setForm((f) => ({ ...f, website: e.target.value }))
            }
            placeholder="https://studio.com"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">
            Developer Description
          </label>
          <textarea
            required
            rows={3}
            value={form.description}
            onChange={(e) =>
              setForm((f) => ({ ...f, description: e.target.value }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold"
        >
          Save Profile
        </button>
      </form>

      {/* Payment Status & Proof Submission */}
      <form
        onSubmit={handleSubmitProof}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-barq-700" />
            Payment Status & Proof Submission
          </h3>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 capitalize">
            {profile.feeExempt
              ? "Fee Exempt"
              : payStatus.replace(/_/g, " ")}
          </span>
        </div>

        {profile.paymentCodeUsed && payStatus === "verified" && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <KeyRound className="w-3.5 h-3.5" />
            Verified via code:{" "}
            <span className="font-mono">{profile.paymentCodeUsed}</span>
          </div>
        )}

        {!profile.feeExempt && payStatus !== "verified" && (
          <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
              <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Redeem Super Admin Payment Code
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

        {feeEnabled && !profile.feeExempt && payStatus !== "verified" ? (
          <>
            {(settings?.developerFeeAccountTitle ||
              settings?.developerFeeAccountNumber ||
              settings?.developerFeeInstructions) && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Registration Fee: {feeCurrency} {feeAmount.toLocaleString()}
                </p>
                {(settings.developerFeeAccountTitle || settings.developerFeeAccountNumber) && (
                  <p className="font-mono text-amber-900 dark:text-amber-100">
                    {settings.developerFeeAccountTitle} — {settings.developerFeeAccountNumber}
                  </p>
                )}
                {settings.developerFeeInstructions && (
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Payment Method</label>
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
                <label className="block text-xs font-semibold mb-1">
                  Transaction / Reference ID
                </label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="TXN-123456"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5">
                <Upload className="w-4 h-4" />
                {uploadingProof
                  ? "Uploading..."
                  : payProofUrl
                  ? "Replace Receipt"
                  : "Upload Receipt (Cloudinary)"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploadingProof}
                  onChange={handleProofUpload}
                />
              </label>
              {payProofUrl && payProofUrl.startsWith("https://") && (
                <a
                  href={payProofUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-barq-700 dark:text-emerald-400 inline-flex items-center gap-1 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> View Receipt
                </a>
              )}
            </div>

            <button
              type="submit"
              disabled={submittingProof || uploadingProof}
              className="px-5 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
            >
              {submittingProof ? "Submitting..." : "Submit Payment Proof"}
            </button>
          </>
        ) : (
          <p className="text-xs text-slate-500">
            {profile.feeExempt
              ? "Super Admin has exempted your developer account from the registration fee."
              : payStatus === "verified"
              ? "Your registration payment has been verified. You can publish apps freely."
              : "No developer registration fee is currently required."}
          </p>
        )}
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form
          onSubmit={handlePasswordChange}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3"
        >
          <h3 className="text-base font-bold">Change Password</h3>
          <input
            type="password"
            required
            minLength={8}
            placeholder="New strong password (8+ chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl border border-barq-700 text-barq-700 dark:text-barq-400 font-semibold hover:bg-barq-50 dark:hover:bg-barq-950/40"
          >
            Update Password
          </button>
        </form>

        <form
          onSubmit={handleEmailChange}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3"
        >
          <h3 className="text-base font-bold">Change Email</h3>
          <p className="text-xs text-slate-500">Current: {user.email}</p>
          <input
            type="email"
            required
            placeholder="new-email@studio.com"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl border border-barq-700 text-barq-700 dark:text-barq-400 font-semibold hover:bg-barq-50 dark:hover:bg-barq-950/40"
          >
            Send Verification Link
          </button>
        </form>
      </div>

      <div className="bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-2xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-red-900 dark:text-red-300">
              Account Deletion Request
            </h3>
            <p className="text-xs text-red-700 dark:text-red-400 mt-0.5">
              Requests are logged in the immutable audit ledger for compliance review.
            </p>
          </div>
          {!confirmDelete && (
            <button
              onClick={() => setConfirmDelete(true)}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" /> Request Deletion
            </button>
          )}
        </div>

        {confirmDelete && (
          <form onSubmit={handleDeletionRequest} className="space-y-3 pt-2">
            <textarea
              required
              minLength={5}
              rows={3}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Explain why you want to close your developer studio account..."
              className="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-950"
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                Submit Deletion Request
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
