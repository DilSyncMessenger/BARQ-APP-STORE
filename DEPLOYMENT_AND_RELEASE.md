# Barq App Store — Deployment, Release & Recovery Guide

This guide covers all 12 production deliverables for **Barq App Store** (`com.aistudio.barqstore.kqvmtp`), Firebase project `ai-studio-applet-webapp-60e13`, database `ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603`.

## 1. Deliverables Inventory

| # | Deliverable | Location / Status |
| --- | --- | --- |
| 1 | Android Studio Project | `/app/`, `/gradle/`, `/build.gradle.kts`, `/settings.gradle.kts` |
| 2 | Debug Android APK | Built & verified at `app/build/outputs/apk/debug/app-debug.apk` |
| 3 | Signed Release APK & AAB | Configured via `signingConfigs.release` env vars (see Section 2 — run with your upload keystore) |
| 4 | Super Admin Web Panel | `/admin-panel/` (React, TypeScript, Tailwind, Recharts, Firebase v11) |
| 5 | Developer Web Panel | `/developer-portal/` (React, TypeScript, Tailwind, Recharts, Firebase v11) |
| 6 | Firebase Backend Config | `/firebase.json`, `/.firebaserc.example`, `/firebase-blueprint.json`, `/firestore.indexes.json` |
| 7 | Database & Storage Rules | `/firestore.rules` (deployed & tested 11/11), `/storage.rules` |
| 8 | Cloud Functions Backend | `/functions/src/` (39 exported functions/triggers across 8 modules) |
| 9 | Production Configuration | `/.env.example`, `/functions/.env.example`, `/admin-panel/.env.example`, `/developer-portal/.env.example`, `/app/proguard-rules.pro` |
| 10 | Deployment Documentation | This file (`DEPLOYMENT_AND_RELEASE.md`) + `BACKEND_SETUP.md` |
| 11 | Testing & Security Report | `/PHASE_8_TESTING_REPORT.md`, `/walkthrough.md`, `/NOTIFICATIONS_ANALYTICS_TESTING.md`, `/DOWNLOAD_INSTALL_TESTING.md` |
| 12 | Backup & Recovery Runbook | Section 6 below |

## 2. Signed Release APK & Android App Bundle (AAB)

Never commit `.jks` keystores or passwords to Git. Generate an upload key once and store it in your password manager / CI secrets:

```bash
keytool -genkey -v -keystore my-upload-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

Set environment variables in CI/local shell and build:

```bash
export KEYSTORE_PATH="/secure/path/my-upload-key.jks"
export STORE_PASSWORD="<strong-store-password>"
export KEY_PASSWORD="<strong-key-password>"

# Signed Release APK (direct distribution)
./gradlew :app:assembleRelease

# Signed Android App Bundle (Google Play Console / Play App Signing)
./gradlew :app:bundleRelease
```

Outputs:
- Signed APK: `app/build/outputs/apk/release/app-release.apk`
- Signed AAB: `app/build/outputs/bundle/release/app-release.aab`

Note: `app/proguard-rules.pro` already contains keep rules for Firestore models, `BarqMessagingService`, and OkHttp. After validating a release build on physical test devices, you may enable `isMinifyEnabled = true` in `app/build.gradle.kts` (`buildTypes.release`) to shrink release artifacts further.

## 3. Production Environment Variables & Secrets

### Cloud Functions (`/functions/.env`)
- `FIRESTORE_DATABASE_ID=ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603`
- `SUPER_ADMIN_EMAIL=barqappofficial@gmail.com`
- `ENFORCE_APP_CHECK=true` (enable once App Check Play Integrity & reCAPTCHA Enterprise are registered)
- `ALLOWED_APK_BUCKET=<your-default-firebase-storage-bucket>`
- `ALLOWED_ORIGINS=https://admin.barqstore.app,https://developer.barqstore.app`
- Secret Manager (via `firebase functions:secrets:set VIRUSTOTAL_API_KEY`): optional VirusTotal v3 key for automated multi-engine hash reputation lookup.

### Web Portals (`admin-panel/.env.local` and `developer-portal/.env.local`)
Copy each `.env.example` and fill in your Firebase Web App SDK values (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_DATABASE_ID`).

## 4. Deploy Firebase Backend & Web Panels

```bash
# 1. Authenticate and select project
firebase login
firebase use ai-studio-applet-webapp-60e13

# 2. Deploy rules and indexes
firebase deploy --only firestore:rules,firestore:indexes,storage

# 3. Install, build, and deploy Cloud Functions (Node 20)
cd functions
npm install
npm run build
cd ..
firebase deploy --only functions

# 4. Build and deploy Super Admin Panel (default hosting site)
cd admin-panel
npm install
npm run build
cd ..
firebase deploy --only hosting
```

To host the Developer Portal on a dedicated Firebase Hosting site:
1. Create a second Hosting site in Firebase Console (e.g., `barq-developer-portal`).
2. Add a matching entry in `firebase.json` under `"hosting"` targeting `"developer-portal/dist"` with the same security headers block.
3. Build with `cd developer-portal && npm install && npm run build` and deploy via `firebase deploy --only hosting:<target>`.

## 5. First-Time Production Boot Checklist

1. Enable **Google Sign-In** and **Email/Password** (with email verification enforced for web portals) in Firebase Authentication.
2. Enable **Multi-Factor Authentication (SMS/TOTP)** on the Super Admin account (`barqappofficial@gmail.com`).
3. Register SHA-1 and SHA-256 fingerprints of your **release upload key** (and Play App Signing key) in Firebase Project Settings so Credential Manager Google Sign-In works in release builds.
4. Enable **Firebase App Check** (Play Integrity for Android, reCAPTCHA Enterprise for web) and set `ENFORCE_APP_CHECK=true`.
5. Sign in once on the Super Admin Panel with `barqappofficial@gmail.com` and run the one-time `bootstrapSuperAdmin` action to initialize `admin_users` and `system_settings/bootstrap_lock`.

## 6. Backup & Recovery Instructions

### A. Automated Firestore Exports (Recommended Daily)
Create a dedicated backup bucket in the same region as your database:

```bash
gsutil mb -l asia-southeast1 gs://barqstore-firestore-backups
gsutil versioning set on gs://barqstore-firestore-backups
```

Enable daily scheduled exports (or Cloud Scheduler + HTTP export job) for the named database:

```bash
gcloud firestore backups schedules create \
  --database=ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603 \
  --recurrence=daily \
  --retention=14d \
  --project=ai-studio-applet-webapp-60e13
```

Enable **Point-in-Time Recovery (PITR)** for 7-day minute-level rollback:

```bash
gcloud firestore databases update \
  --database=ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603 \
  --enable-pitr \
  --project=ai-studio-applet-webapp-60e13
```

### B. On-Demand Manual Export & Restore

```bash
# Export full snapshot
gcloud firestore export gs://barqstore-firestore-backups/$(date +%Y-%m-%d) \
  --database=ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603 \
  --project=ai-studio-applet-webapp-60e13

# Restore snapshot (verify target database carefully — overwrites matching docs)
gcloud firestore import gs://barqstore-firestore-backups/YYYY-MM-DD \
  --database=ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603 \
  --project=ai-studio-applet-webapp-60e13
```

### C. Cloud Storage (APK Artifacts & Media) Backup
Enable Object Versioning and a 30-day retention lifecycle policy on your default Storage bucket to protect against accidental APK deletion or overwrite:

```bash
gsutil versioning set on gs://<your-default-bucket>
```

### D. Incident Rollback & Recovery Playbook
1. **Bad APK / Compromised Listing:** Immediately click **Suspend** in the Super Admin Panel (`suspendApplication`). The app disappears from public queries and downloads are blocked immediately.
2. **Compromised Admin Account:** Remove the UID from `admin_users` (via another `super_admin` or Firebase Console), revoke refresh tokens via Admin SDK (`auth.revokeRefreshTokens(uid)`), and inspect `audit_logs`.
3. **Bad Rules or Functions Deployment:** Roll back `firestore.rules` / `storage.rules` from Git history and re-run `firebase deploy --only firestore:rules,storage`; redeploy the previous tagged Functions commit.
4. **Database Corruption:** Restore the latest clean scheduled backup or PITR timestamp into a temporary database first, validate record counts (`apps`, `developers`, `users`, `package_registry`), then cut over or selectively replay records.
5. **Upload Key Rotation:** If your release upload key is lost (and Play App Signing is active), request an upload key reset inside Google Play Console with a new `.jks` PEM certificate.
