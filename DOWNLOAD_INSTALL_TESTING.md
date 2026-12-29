# Barq App Store — Phase 6: Secure APK Download & Installation Testing Guide

## Architecture Overview

1. **Authorization & Temporary URLs (`/functions/src/marketplace.ts`)**
   - `recordDownload` verifies `approvalStatus == "published"` and `publicationStatus == "published"` inside a Firestore transaction, creates/reuses deterministic record `downloads/{uid}_{appId}_v{versionCode}` with `status: "waiting"`, and issues a **15-minute v4 signed Cloud Storage URL** (`expiresAt`).
   - `confirmDownloadComplete` atomically transitions the record to `completed` and increments `apps.totalDownloads` by **+1 at most once per `(userId, appId, versionCode)`** using the server-owned `counted` flag — blocking retry/cancellation/duplicate counter inflation.
   - If Cloud Functions are not yet deployed in a test environment, `MarketplaceRepository.authorizeDownload()` re-checks the live Firestore `apps/{appId}` document (`Source.SERVER`) to block unpublished/rejected/suspended apps and requires HTTPS URLs before streaming.

2. **Firestore Rules (`/firestore.rules`)**
   - `downloads.status` strictly allows: `waiting`, `started`, `downloading`, `paused`, `completed`, `failed`, `cancelled`, `installed`.
   - Clients can **never** set `counted: true` on create or mutate `counted` on update.
   - `apps.totalDownloads` updates are restricted to published apps and strictly `+1`.

3. **Android Download Manager & Verifier**
   - `ApkVerifier.kt`: Pure, unit-testable verification helpers (constant-time SHA-256 comparison, publication gate, HTTPS check, URL expiry check, `StatFs` safety buffer check, `minSdk` compatibility check, signing certificate compatibility check against both server metadata and installed apps, HTTP error classification, path-traversal-safe filenames).
   - `ApkDownloadManager.kt`: OkHttp streaming engine supporting:
     - HTTP `Range` **pause & resume** (`bytes=<offset>-`, handling `206 Partial Content` and resetting cleanly on `416`)
     - Instant **cancel** with `.part` file deletion
     - Duplicate-download reuse when a valid verified APK already exists locally
     - Real `StatFs` storage availability check (10 MB safety buffer) and one-tap **Clean up**
     - Full-file SHA-256 verification before atomic `.part` → `.apk` promotion
     - Full pre-install `verifyApkForInstall()` (SHA-256 + `PackageManager.getPackageArchiveInfo` + package name match + `minSdk` check + signing certificate check against server metadata and installed app)
     - Explicit user-consent `FileProvider` Package Installer intent launched via `ActivityResultContracts.StartActivityForResult` (handles `RESULT_CANCELED` gracefully; **no silent installs**).

## Status Lifecycle

`Waiting` → `Downloading` ↔ `Paused` → `Completed` → `Installed`  
Failure / user exit paths: `Failed` (with Retry) or `Cancelled` (with Retry & partial cleanup).

## Error Handling Matrix

| Condition | Typed Error | Behavior |
|---|---|---|
| Suspended / rejected / unpublished app | `UnpublishedApp` | Blocked in UI, repository, and Cloud Function |
| Global downloads disabled | `DownloadsDisabled` | Blocked before network request |
| Non-HTTPS or missing URL | `InsecureUrl` | Rejected immediately |
| HTTP 403 / 410 or past `expiresAt` | `ExpiredDownloadUrl` | Prompts Retry to fetch a fresh signed link |
| Low disk space / `ENOSPC` | `StorageFull` | Aborts before/during write; preserves partial safety |
| Socket timeout / 5xx | `NetworkFailure` | Keeps `.part` file for resumable Retry |
| SHA-256 mismatch | `ChecksumMismatch` | Deletes corrupt file; disables resume so Retry fetches fresh |
| Corrupt archive | `InvalidApk` | Blocks installer launch |
| Wrong package name | `PackageMismatch` | Blocks installer launch |
| Signing cert differs from server or installed app | `SignatureMismatch` | Blocks installer launch (protects updates) |
| `minSdk > Build.VERSION.SDK_INT` | `IncompatibleAndroidVersion` | Blocks installer launch with API details |
| Unknown sources disabled (API 26+) | `PermissionRequired` | Opens Android per-app install permission screen |
| User cancels installer dialog | `InstallerCancelled` | Shows notice; keeps verified APK ready in Downloads |

## Automated Tests

- **Firestore Emulator Rules (`firestore.test.js`)** — run with `node --test firestore.test.js` (9/9 passing, including Phase 6 statuses and `counted` tampering denial).
- **Android Unit & Robolectric Tests (`ApkDownloadSecurityTest.kt`)** — run with `./gradlew :app:testDebugUnitTest`.

## Manual QA Checklist (Physical Android Device / Emulator)

1. Publish a test app with valid HTTPS APK URL, SHA-256 checksum, and signing certificate fingerprint via the Admin/Developer panels.
2. Verify Download button is enabled for published apps and disabled for suspended/rejected/unpublished apps.
3. Start download → confirm `Waiting` → `Downloading` progress & byte readout (`downloaded / total`).
4. Tap **Pause**, confirm status switches to `Paused`, then tap **Resume** and confirm byte progress continues from partial offset (when server supports HTTP `Range`).
5. Tap **Cancel** mid-download and confirm `.part` file is removed and status is `Cancelled`.
6. Complete a download, confirm SHA-256 verified badge, then tap **Retry**/re-download to confirm `totalDownloads` does **not** artificially inflate.
7. Tap **Install APK**, review the pre-install verification modal (Package, Version, Min SDK, SHA-256, Signing Cert), cancel once in the Android Package Installer to verify graceful cancellation handling, then accept to install.
8. Test low-storage / airplane mode failure states and confirm **Clean up** frees space on the Downloads screen.
9. Publish a higher `versionCode` update signed with the same key and verify **Update Available** + **What's New** appears on both App Details and the Library Updates tab.
