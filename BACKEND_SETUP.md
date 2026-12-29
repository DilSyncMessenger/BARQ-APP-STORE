# Barq App Store — Phase 1 Firebase Backend Setup Guide

This document explains how to configure, test, and deploy the complete production Firebase backend for **Barq App Store**.

> **Important:** Do **not** commit real passwords, API keys, or Firebase service account JSON files to source control. Use Firebase Functions secrets/environment variables and console configuration.

---

## 1. Architecture & Components Included

| Component | File / Folder | Purpose |
| :--- | :--- | :--- |
| **Firestore Schema** | `firebase-blueprint.json` | 17 collections covering RBAC, apps, versions, `package_registry`, reviews, reports, downloads, favorites, notifications, approval history, audit logs, and settings |
| **Firestore Security Rules** | `firestore.rules` | Default-deny rules enforcing 5 roles (`super_admin`, `admin`, `developer`, `user`, `guest`), owner isolation, verified-email admin bootstrap, immutable audit ledgers, and atomic `package_registry` uniqueness locks |
| **Firestore Indexes** | `firestore.indexes.json` | 10 composite indexes for apps, reviews, downloads, notifications, approval history, versions, and reports |
| **Cloud Storage Rules** | `storage.rules` | Default-deny rules keeping `/apks/...` and `/aabs/...` private (never publicly readable), with strict MIME and file-size limits for assets, avatars, and banners |
| **Cloud Functions v2** | `functions/src/` | TypeScript Node 20 backend implementing all privileged workflows, custom claims, signed download URLs, atomic rating aggregation, FCM notifications, and account deletion |
| **Project Aliases** | `.firebaserc.example` | Development and production environment template |
| **Rules Test Suite** | `firestore.test.js` | Automated Node/emulator tests verifying RBAC, isolation, anti-spoofing, duplicate-package locks, suspended-developer guards, and ledger immutability |

---

## 2. Development & Production Project Configuration

1. Copy `.firebaserc.example` to `.firebaserc` and replace the placeholder development/production project IDs:
   ```bash
   cp .firebaserc.example .firebaserc
   ```
2. Switch environments via the Firebase CLI:
   ```bash
   firebase use development
   firebase use production
   ```
3. The provisioned Android Firestore database ID is:
   ```
   ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603
   ```

---

## 3. Firebase Console Setup Checklist

Enable the following services in your Firebase Console for both **development** and **production** projects:

1. **Authentication**
   - Enable **Google Sign-In** (already configured in the Android app via Jetpack Credential Manager).
   - Enable **Email/Password** and **Email Link / Verification** for the Web Admin & Developer panels.
   - Enable **Multi-Factor Authentication (MFA / 2FA)** (SMS or TOTP authenticator) under *Authentication → Sign-in method → Multi-factor authentication* and require it for all `super_admin` and `admin` accounts.
2. **Cloud Storage**
   - Provision the default bucket and deploy `storage.rules`.
   - Keep `/apks/...` and `/aabs/...` private; downloads are served via 15-minute v4 signed URLs issued by the `recordDownload` Cloud Function.
3. **Firebase App Check**
   - Register the Android app with **Play Integrity** and Web Admin/Developer panels with **reCAPTCHA Enterprise**.
   - Once registered, set `ENFORCE_APP_CHECK=true` in Cloud Functions environment config and enable enforcement on Firestore, Storage, and Authentication.
4. **Firebase Cloud Messaging (FCM)**
   - Ensure Cloud Messaging API (v1) is enabled. Clients subscribe to `all_users` or `all_developers` topics to receive broadcasts from `sendNotifications`.
5. **Firebase Analytics & Crashlytics**
   - Enable Google Analytics and Crashlytics in the Console to monitor app health and store telemetry.

---

## 4. Cloud Functions Deployment

1. Install dependencies and build the TypeScript functions:
   ```bash
   cd functions
   npm install
   npm run build
   ```
2. Configure server-side environment variables (never hardcode secrets):
   ```bash
   cp functions/.env.example functions/.env
   # Set SUPER_ADMIN_EMAIL, FIRESTORE_DATABASE_ID, ALLOWED_APK_BUCKET, ENFORCE_APP_CHECK
   ```
   For production, store `SUPER_ADMIN_EMAIL` using Firebase Functions secrets/parameters or CI environment injection.
3. Deploy rules, indexes, Storage rules, and Cloud Functions:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage,functions
   ```

---

## 5. Cloud Functions Endpoint Reference

| Function | Access Level | Responsibility |
| :--- | :--- | :--- |
| `bootstrapSuperAdmin` | Verified `SUPER_ADMIN_EMAIL` (one-time lock) | Assigns initial `super_admin` custom claim, creates `admin_users` doc, records lock in `system_settings/bootstrap_lock` |
| `manageAdminRole` | `super_admin` only | Grants/revokes `super_admin`, `admin`, or `moderator` roles and custom claims |
| `registerDeveloper` | Verified user | Registers developer with mandatory `status = "pending"` and `accountStatus = "pending"` |
| `approveDeveloper` | `admin` / `super_admin` | Approves developer, assigns `developer` custom claim, notifies developer, writes audit log |
| `rejectDeveloper` | `admin` / `super_admin` | Rejects registration with mandatory reason and notifies developer |
| `suspendDeveloper` | `admin` / `super_admin` | Suspends developer and revokes `developer` claim |
| `createApplication` | Approved developer | Creates draft app while atomically claiming `package_registry/{safePkg}` to prevent duplicate package names |
| `submitApplication` | Approved developer (owner) | Verifies APK storage path + SHA-256 checksum and transitions app to `pending` |
| `approveApplication` | `admin` / `super_admin` (not app owner) | Approves app after integrity check, appends `approval_history` and `audit_logs` |
| `rejectApplication` | `admin` / `super_admin` | Rejects submission with mandatory reason |
| `publishApplication` | `admin` / `super_admin` | Publishes an approved app, sets `publishedAt`, sends `new_app` notification |
| `uploadNewVersion` | Approved developer (owner) | Enforces strictly increasing `versionCode` and matching signing certificate fingerprint |
| `suspendApplication` | `admin` / `super_admin` | Immediately removes app from public listings and logs action |
| `recordDownload` | Authenticated user | Atomically increments `totalDownloads`, logs download record, returns 15-min signed APK URL |
| `submitReview` | Authenticated user | Enforces one active review per user per app (`${appId}_${uid}`) and recalculates `averageRating` & `reviewCount` transactionally |
| `reportApplication` | Authenticated user | Files a policy/security report in `app_reports` |
| `deleteUserAccount` | Authenticated user (self) | Removes user profile, favorites, download records, and deletes Auth account |
| `sendNotifications` | `admin` / `super_admin` | Writes Firestore notification and dispatches FCM topic broadcast |

---

## 6. Super Admin Bootstrap Procedure

1. Sign in to the Admin Panel or app with the configured `SUPER_ADMIN_EMAIL` account and ensure its email is verified.
2. Call the `bootstrapSuperAdmin` callable function once.
3. Verify `admin_users/{uid}` exists with `level: "super_admin"` and `system_settings/bootstrap_lock` is created.
4. Enroll MFA/2FA immediately on the Super Admin account.
5. Refresh the user's ID token (`getIdToken(true)`) so the `role: "super_admin"` custom claim takes effect.

---

## 7. Local Rules Verification

Run the automated Firestore security rules test suite against the local emulator:

```bash
FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" node --test firestore.test.js
```

Note: The Android app in `app/src/main/` authenticates exclusively via Google Sign-In (`CredentialManager`) and uses the named Firestore database ID from `strings.xml`. Never add `signInAnonymously()` or embed service account credentials in client code.
