import React, { useState } from "react";
import {
  updatePassword,
  verifyBeforeUpdateEmail,
  type User,
} from "firebase/auth";
import { Trash2, Upload } from "lucide-react";
import type { DeveloperProfile } from "../types";
import {
  developerApi,
  isStorageUnavailableError,
  uploadDeveloperImage,
} from "../api/developerApi";

export function AccountSettingsView({
  user,
  profile,
  onToast,
}: {
  user: User;
  profile: DeveloperProfile;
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
      if (isStorageUnavailableError(err)) {
        onToast(
          "error",
          "Firebase Storage requires Blaze plan. Enter an https:// image URL below instead."
        );
      } else {
        onToast("error", err instanceof Error ? err.message : "Upload failed.");
      }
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
