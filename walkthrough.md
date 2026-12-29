# Security Summary

Barq App Store completed its Phase 8 security audit and hardening across the Firebase backend, Firestore rules, Hosting configuration, and Android app. Every user-facing, developer, and administrator action enforces strict identity checks, ownership boundaries, and server-side rate limits.

## Key Safeguards Added & Verified

- **Strict APK storage path ownership:** Cloud Functions (`createApplication`, `uploadNewVersion`, `recordDownload`, `scanApkArtifact`, `onApkUploaded`) and Firestore rules enforce that APK paths strictly match `apks/{developerId}/{appFolder}/{filename}.apk` with no parent-directory traversal or cross-developer references.
- **Authoritative download counting:** `confirmDownloadComplete` validates the requested version against the currently published app release on the server and records completion atomically under the user + app + version key so download totals cannot be inflated with synthetic version numbers.
- **Account status & rate-limit enforcement:** Marketplace mutations (`recordDownload`, `confirmDownloadComplete`, `submitReview`, `reportApplication`, `registerFcmToken`), app submissions/updates, APK scans, and notification broadcasts check for suspended accounts and apply Firestore-backed fixed-window rate limits stored in the server-only `rate_limits` collection.
- **Bootstrap & privacy protection:** `system_settings/bootstrap_lock` is restricted to administrators only (keeping the Super Admin UID hidden from regular users), `deleteUserAccount` removes private `devices` (FCM tokens) and `notification_state` subcollections alongside profile/favorites/downloads, and `safeHttpsUrl` rejects URLs containing embedded credentials.
- **Archive scan budget protection:** Server-side APK static analysis enforces a 64 MB cumulative decompressed scan budget across manifest and DEX entries to guard against archive bombs with misleading headers.
- **Transport, Hosting & R8 hardening:** Remote app icons in Android require HTTPS only (no cleartext HTTP), Firebase Hosting sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security`, and `Permissions-Policy` headers with immutable asset caching, and `app/proguard-rules.pro` preserves Firestore models and messaging services for release builds.

## Environment & Residual Risks

- **Cloud Functions compilation/deploy:** Local `node_modules` and the TypeScript compiler are not installed inside this build container, so the Cloud Functions TypeScript updates were reviewed directly and must be compiled and deployed with `npm install && npm run build && firebase deploy --only functions` from a Node 20 environment.
- **Web panel builds:** Neither `admin-panel/` nor `developer-portal/` has `node_modules` or lockfiles in this container, so dependency vulnerability checks and production Vite builds must be run in CI or locally.
- **Optional malware reputation API & App Check:** Automated multi-engine malware lookup requires configuring `VIRUSTOTAL_API_KEY` in Functions secrets, and production App Check enforcement activates when `ENFORCE_APP_CHECK=true` is set alongside `ALLOWED_ORIGINS`.

## PoC Verification

Checks were run directly against the local Firestore emulator, Android Gradle toolchain, and static source inspections:

| Check | Result | Evidence |
| --- | --- | --- |
| Firestore rules test suite (11 suites incl. Phase 8 hardening) | Pass (11/11) | `FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" node --test firestore.test.js` — regular users denied on `system_settings/bootstrap_lock` and list; `rate_limits` denied for users and admins; cross-developer and `..` traversal `apkStoragePath` denied while valid owner path allowed |
| Live Firestore rules deployment | Pass | `deploy_firebase` completed successfully |
| Android auth hygiene check | Pass | `grep` confirmed zero `signInAnonymously`, `signInWithEmailAndPassword`, or `.apps.googleusercontent.com` references under `app/src/main` |
| Android compilation & debug APK | Pass | `compile_applet` succeeded (`app/build/outputs/apk/debug/app-debug.apk`) |
| Local JVM / Robolectric unit tests | Pass | `./gradlew :app:testDebugUnitTest` — `BUILD SUCCESSFUL` |
| Cloud Functions / Web panel runtime PoCs | Not runnable in container | `functions/`, `admin-panel/`, and `developer-portal/` have no `node_modules` installed here; verify via CI/emulator after installing dependencies |
