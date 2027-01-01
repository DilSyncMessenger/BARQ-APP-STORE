import React, { useState } from "react";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { CheckCircle2, Code2, CreditCard, KeyRound, MailCheck, Upload, Zap } from "lucide-react";
import { auth, isFirebaseConfigured } from "../firebase";
import {
  developerApi,
  normalizePaymentCode,
  uploadDeveloperImage,
} from "../api/developerApi";
import type { SystemSettingsRecord } from "../types";

export function DevAuthGate({
  unverifiedUser,
  onRefreshUser,
  settings,
}: {
  unverifiedUser: User | null;
  onRefreshUser: () => void;
  settings?: SystemSettingsRecord | null;
}) {
  const storeName = settings?.storeName?.trim() || "BARQ APP STORE";
  const storeTagline =
    settings?.storeTaglineEn?.trim() || "Developer Console & APK Studio";
  const logoUrl =
    settings?.storeLogoUrl && settings.storeLogoUrl.startsWith("https://")
      ? settings.storeLogoUrl
      : "";
  const brandHex =
    settings?.primaryColorHex && /^#[0-9a-fA-F]{6}$/.test(settings.primaryColorHex)
      ? settings.primaryColorHex
      : "";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    developerName: "",
    email: "",
    phoneNumber: "",
    country: "Pakistan",
    password: "",
    description: "",
    website: "",
    paymentCode: "",
  });

  if (!isFirebaseConfigured || !auth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-barq-700 text-white flex items-center justify-center">
            <Zap className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold">Configure Firebase Web SDK</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Copy <code className="font-mono text-barq-700">developer-portal/.env.example</code> to{" "}
            <code className="font-mono text-barq-700">developer-portal/.env.local</code> and add your Firebase Web App credentials to connect the Developer Portal.
          </p>
        </div>
      </div>
    );
  }

  // Mandatory email verification gate before entering portal
  if (unverifiedUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-barq-950 via-barq-900 to-slate-950 p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-2xl space-y-5 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <MailCheck className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-extrabold">Verify Your Email</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            A verification link was sent to{" "}
            <strong>{unverifiedUser.email}</strong>. Email verification is mandatory before submitting or managing applications.
          </p>
          {info && (
            <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-medium">
              {info}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}
          <div className="space-y-2.5">
            <button
              onClick={async () => {
                setError("");
                await unverifiedUser.reload();
                if (unverifiedUser.emailVerified) {
                  onRefreshUser();
                } else {
                  setError("Email is not verified yet. Please check your inbox.");
                }
              }}
              className="w-full py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold text-sm"
            >
              I Have Verified My Email
            </button>
            <button
              onClick={async () => {
                setError("");
                try {
                  await sendEmailVerification(unverifiedUser);
                  setInfo("Verification email resent.");
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : "Could not resend."
                  );
                }
              }}
              className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-sm"
            >
              Resend Verification Link
            </button>
            <button
              onClick={() => signOut(auth!)}
              className="text-xs text-slate-500 hover:underline pt-2"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth!, form.email.trim(), form.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth!,
        form.email.trim(),
        form.password
      );
      await updateProfile(cred.user, { displayName: form.fullName.trim() });

      let profileImageUrl = "";
      if (avatarFile) {
        profileImageUrl = await uploadDeveloperImage({
          uid: cred.user.uid,
          kind: "avatar",
          file: avatarFile,
        });
      }

      // Persist pending registration draft locally until email is verified
      localStorage.setItem(
        `barq_pending_dev_${cred.user.uid}`,
        JSON.stringify({
          fullName: form.fullName.trim(),
          developerName: form.developerName.trim(),
          mobileNumber: form.phoneNumber.trim(),
          country: form.country.trim(),
          description: form.description.trim(),
          website: form.website.trim(),
          profileImageUrl,
          paymentCode: normalizePaymentCode(form.paymentCode),
        })
      );

      await sendEmailVerification(cred.user);
      setInfo(
        "Account created! Please verify your email address to complete registration."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError("");
    setBusy(true);
    try {
      await signInWithPopup(auth!, new GoogleAuthProvider());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Sign-In failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-barq-950 via-barq-900 to-slate-950 p-4 py-10">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl overflow-hidden border border-emerald-200/20">
        <div
          className="bg-barq-900 px-8 py-6 text-white flex items-center justify-between gap-4"
          style={brandHex ? { backgroundColor: brandHex } : undefined}
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center overflow-hidden shrink-0">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={storeName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Code2 className="w-6 h-6 text-emerald-200" />
              )}
            </div>
            <div>
              <h1 className="text-xl font-extrabold">{storeName}</h1>
              <p className="text-xs text-white/85 font-medium">
                {storeTagline}
              </p>
            </div>
          </div>
        </div>

        <div className="p-8 space-y-5">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold">
            <button
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`py-2 rounded-lg transition ${
                mode === "login"
                  ? "bg-white dark:bg-slate-900 shadow text-barq-800 dark:text-emerald-300"
                  : "text-slate-500"
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`py-2 rounded-lg transition ${
                mode === "register"
                  ? "bg-white dark:bg-slate-900 shadow text-barq-800 dark:text-emerald-300"
                  : "text-slate-500"
              }`}
            >
              Register Studio
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-medium">
              {error}
            </div>
          )}
          {info && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
              {info}
            </div>
          )}

          {mode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, email: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={form.password}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, password: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
              >
                {busy ? "Signing in..." : "Sign In to Developer Portal"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!form.email.trim()) {
                    setError("Enter your email first.");
                    return;
                  }
                  await sendPasswordResetEmail(auth!, form.email.trim());
                  setInfo("Password reset email sent.");
                }}
                className="text-xs font-semibold text-barq-700 hover:underline"
              >
                Forgot password?
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    minLength={2}
                    value={form.fullName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, fullName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Developer / Studio Name *
                  </label>
                  <input
                    required
                    minLength={2}
                    value={form.developerName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, developerName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, email: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Phone Number
                  </label>
                  <input
                    value={form.phoneNumber}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, phoneNumber: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Country *
                  </label>
                  <input
                    required
                    value={form.country}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, country: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, password: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Website (HTTPS)
                  </label>
                  <input
                    placeholder="https://studio.com"
                    value={form.website}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, website: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Profile Picture
                  </label>
                  <label className="w-full px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-barq-500">
                    <Upload className="w-4 h-4" />
                    <span className="truncate">
                      {avatarFile ? avatarFile.name : "Upload PNG / JPG"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        setAvatarFile(e.target.files?.[0] || null)
                      }
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Developer Description *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Tell our review team about your studio and applications..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Payment Code (Optional — from Super Admin)
                </label>
                <input
                  value={form.paymentCode}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      paymentCode: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="BARQ-XXXX-XXXX-XXXX"
                  className="w-full px-3 py-2 font-mono text-xs rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950"
                />
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                  Have a unique payment code from Super Admin? Enter it now and it will activate right after email verification.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-barq-50 dark:bg-barq-950/50 text-xs text-barq-900 dark:text-barq-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-barq-700" />
                New accounts start as <strong>pending</strong> unless verified by an auto-approve payment code.
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
              >
                {busy ? "Creating Account..." : "Submit Developer Registration"}
              </button>
            </form>
          )}

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="mx-3 text-xs text-slate-400">OR</span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-sm"
          >
            Continue with Google
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Form shown to a verified Google/Email user who has not yet submitted a developer profile.
 */
export function CompleteRegistrationCard({
  user,
  settings,
  onCompleted,
}: {
  user: User;
  settings?: SystemSettingsRecord | null;
  onCompleted: () => void;
}) {
  const [form, setForm] = useState({
    fullName: user.displayName || "",
    developerName: "",
    mobileNumber: "",
    country: "Pakistan",
    description: "",
    website: "",
    profileImageUrl: user.photoURL?.startsWith("https://") ? user.photoURL : "",
    paymentMethod: "jazzcash",
    paymentReference: "",
    paymentProofUrl: "",
    paymentCode: "",
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const feeEnabled = Boolean(settings?.developerFeeEnabled && Number(settings?.developerFeeAmount || 0) > 0);
  const feeCurrency = settings?.developerFeeCurrency || "PKR";
  const feeAmount = Number(settings?.developerFeeAmount || 0);
  const freeAppsLimit = settings?.freeAppModeEnabled ? Number(settings?.defaultFreeAppLimit || 0) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      let profileImageUrl = form.profileImageUrl.trim();
      if (avatarFile) {
        profileImageUrl = await uploadDeveloperImage({
          uid: user.uid,
          kind: "avatar",
          file: avatarFile,
        });
      }
      let paymentProofUrl = form.paymentProofUrl.trim();
      if (proofFile) {
        paymentProofUrl = await uploadDeveloperImage({
          uid: user.uid,
          kind: "payment",
          file: proofFile,
        });
      }
      await developerApi.registerDeveloper({
        fullName: form.fullName,
        developerName: form.developerName,
        mobileNumber: form.mobileNumber,
        country: form.country,
        description: form.description,
        website: form.website,
        profileImageUrl,
        paymentMethod: form.paymentReference.trim() || paymentProofUrl ? form.paymentMethod : undefined,
        paymentReference: form.paymentReference.trim(),
        paymentProofUrl,
        paymentAmount: feeEnabled ? feeAmount : 0,
        paymentCurrency: feeCurrency,
        paymentCode: normalizePaymentCode(form.paymentCode),
      });
      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 space-y-5">
      <div>
        <h2 className="text-2xl font-extrabold">Complete Developer Profile</h2>
        <p className="text-sm text-slate-500 mt-1">
          Submit your studio details for Super Admin approval. Uploading apps unlocks once approved.
        </p>
      </div>
      {error && (
        <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name *</label>
            <input
              required
              minLength={2}
              value={form.fullName}
              onChange={(e) =>
                setForm((f) => ({ ...f, fullName: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Developer / Studio Name *
            </label>
            <input
              required
              minLength={2}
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
            <label className="block text-xs font-semibold mb-1">Phone Number</label>
            <input
              value={form.mobileNumber}
              onChange={(e) =>
                setForm((f) => ({ ...f, mobileNumber: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Country *</label>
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Website</label>
            <input
              placeholder="https://studio.com"
              value={form.website}
              onChange={(e) =>
                setForm((f) => ({ ...f, website: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              Profile Picture (Optional)
            </label>
            <div className="space-y-2">
              <label className="w-full px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center gap-2 cursor-pointer text-xs">
                <Upload className="w-4 h-4" />
                <span className="truncate">
                  {avatarFile ? avatarFile.name : "Upload PNG / JPG (Cloudinary)"}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                />
              </label>
              <input
                placeholder="Or HTTPS avatar URL (Spark compatible)"
                value={form.profileImageUrl}
                onChange={(e) =>
                  setForm((f) => ({ ...f, profileImageUrl: e.target.value }))
                }
                className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            Studio Description *
          </label>
          <textarea
            required
            minLength={5}
            rows={4}
            value={form.description}
            onChange={(e) =>
              setForm((f) => ({ ...f, description: e.target.value }))
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
          <label className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
            <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Payment Code (Optional — from Super Admin)
          </label>
          <input
            value={form.paymentCode}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                paymentCode: e.target.value.toUpperCase(),
              }))
            }
            placeholder="BARQ-XXXX-XXXX-XXXX"
            className="w-full px-3 py-2 font-mono text-xs rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950"
          />
          <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
            Enter the unique one-time code issued by Super Admin to verify your registration payment instantly.
          </p>
        </div>

        {feeEnabled && (
          <div className="p-4 rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 space-y-3">
            <div className="flex items-start gap-2.5">
              <CreditCard className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Developer Registration Fee: {feeCurrency} {feeAmount.toLocaleString()}
                </p>
                {freeAppsLimit > 0 && (
                  <p className="text-emerald-800 dark:text-emerald-300 font-semibold">
                    Free Publishing Quota: You can publish up to {freeAppsLimit} free app(s) before payment is required.
                  </p>
                )}
                {(settings?.developerFeeAccountTitle || settings?.developerFeeAccountNumber) && (
                  <p className="text-amber-900 dark:text-amber-100 font-mono">
                    {settings.developerFeeAccountTitle} {settings.developerFeeAccountNumber}
                  </p>
                )}
                {settings?.developerFeeInstructions && (
                  <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                    {settings.developerFeeInstructions}
                  </p>
                )}
                <p className="text-amber-700 dark:text-amber-400">
                  Optional now: submit your payment proof below, or do it later from your Dashboard.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Payment Method</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, paymentMethod: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
                  value={form.paymentReference}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, paymentReference: e.target.value }))
                  }
                  placeholder="e.g. TXN-12345678"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Receipt Screenshot (Optional, Cloudinary)
              </label>
              <label className="w-full px-3 py-2 rounded-xl border border-dashed border-amber-400 dark:border-amber-700 flex items-center gap-2 cursor-pointer text-xs bg-white/80 dark:bg-slate-950/60">
                <Upload className="w-4 h-4 text-amber-700" />
                <span className="truncate">
                  {proofFile ? proofFile.name : "Upload receipt PNG / JPG / WebP"}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>
        )}
        <button
          disabled={busy}
          type="submit"
          className="px-6 py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-bold disabled:opacity-50"
        >
          {busy ? "Submitting..." : "Submit for Approval"}
        </button>
      </form>
    </div>
  );
}
