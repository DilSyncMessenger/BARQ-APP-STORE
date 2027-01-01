import React, { useState } from "react";
import {
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { Lock, ShieldCheck, Zap, Mail, KeyRound } from "lucide-react";
import { auth, isFirebaseConfigured } from "../firebase";
import type { SystemSettingsRecord } from "../types";

export function AuthGate({
  errorBanner,
  settings,
}: {
  errorBanner?: string;
  settings?: SystemSettingsRecord | null;
}) {
  const brandName = (settings?.storeName || "Barq App Store").toUpperCase();
  const brandLogo = settings?.storeLogoUrl?.startsWith("https://")
    ? settings.storeLogoUrl
    : "";
  const brandColor =
    settings?.primaryColorHex && /^#[0-9a-fA-F]{6}$/.test(settings.primaryColorHex)
      ? settings.primaryColorHex
      : undefined;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");
  const [info, setInfo] = useState("");

  if (!isFirebaseConfigured || !auth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl p-8 space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-barq-700 text-white flex items-center justify-center">
            <Zap className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Configure Firebase Web SDK
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Copy <code className="font-mono text-barq-700 dark:text-barq-400">admin-panel/.env.example</code> to{" "}
            <code className="font-mono text-barq-700 dark:text-barq-400">admin-panel/.env.local</code> and add your Firebase Web App credentials (<code className="font-mono">VITE_FIREBASE_API_KEY</code> and <code className="font-mono">VITE_FIREBASE_APP_ID</code>) to connect this Super Admin Panel to your live backend.
          </p>
          <div className="p-4 rounded-xl bg-barq-50 dark:bg-barq-950/50 border border-barq-200 dark:border-barq-800 text-xs text-barq-900 dark:text-barq-200">
            Database ID: <span className="font-mono">ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603</span>
          </div>
        </div>
      </div>
    );
  }

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");
    setInfo("");
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth!, email.trim(), password);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Failed to sign in."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError("");
    setInfo("");
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth!, provider);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Google Sign-In failed."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!email.trim()) {
      setLocalError("Enter your admin email address first.");
      return;
    }
    setLocalError("");
    try {
      await sendPasswordResetEmail(auth!, email.trim());
      setInfo("Password reset link sent to your email address.");
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Could not send reset email."
      );
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-barq-950 via-barq-900 to-slate-950 p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-emerald-200/20 overflow-hidden">
        <div
          className="bg-barq-900 px-8 py-7 text-white flex items-center gap-4"
          style={brandColor ? { backgroundColor: brandColor } : undefined}
        >
          <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 overflow-hidden">
            {brandLogo ? (
              <img src={brandLogo} alt={brandName} className="w-full h-full object-cover" />
            ) : (
              <Zap className="w-7 h-7 text-emerald-300" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight truncate">
              {brandName}
            </h1>
            <p className="text-xs text-emerald-100 font-medium flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Super Admin Console
            </p>
          </div>
        </div>

        <div className="p-8 space-y-5">
          {(errorBanner || localError) && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-medium">
              {errorBanner || localError}
            </div>
          )}
          {info && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
              {info}
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Administrator Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@barqstore.app"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-barq-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-barq-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-sm font-bold transition disabled:opacity-50"
            >
              {busy ? "Verifying..." : "Sign In Securely"}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleReset}
              className="text-barq-700 dark:text-barq-400 font-semibold hover:underline"
            >
              Reset password
            </button>
            <span className="text-slate-400 flex items-center gap-1">
              <Lock className="w-3 h-3" /> Role-verified
            </span>
          </div>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="flex-shrink mx-3 text-xs text-slate-400 font-medium">
              OR
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleLogin}
            className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition flex items-center justify-center gap-2"
          >
            Continue with Google
          </button>
        </div>
      </div>
    </div>
  );
}
