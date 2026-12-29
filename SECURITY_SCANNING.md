# Barq App Store — Phase 4 APK Security Scanning Guide

This document describes the real (non-simulated) APK validation, static security analysis, malware scanning integration, and admin approval gating implemented in **Barq App Store**.

## 1. Architecture Overview

- **Private Storage (`storage.rules`)**: APKs are stored under `/apks/{developerId}/{appId}/{filename}.apk`. Only the owning approved developer can upload; public writes and unrestricted listing are forbidden.
- **Isolated Server Scanner (`functions/src/security.ts`)**:
  - Runs strictly inside Cloud Functions v2 (`memory: "1GiB"`, `timeoutSeconds: 120`) using `adm-zip` and Node.js `crypto`.
  - **Zero code execution**: Uploaded APK files are never executed or installed on the server.
  - Exposes:
    - `onApkUploaded`: Automatic `onObjectFinalized` Storage trigger for `/apks/{devId}/{appId}/*.apk`.
    - `scanApkArtifact`: Callable endpoint for admins or the owning approved developer to run/re-run a scan.
- **Immutable Scan Ledger (`security_scans/{scanId}`)**:
  - Enforced by `firestore.rules`: readable only by the owning developer or verified admins.
  - `allow create, update, delete: if false;` — clients cannot tamper with scan records, even with Super Admin credentials.

## 2. Real Validation & Detection Matrix

| Check | Implementation | Failure Behavior |
|---|---|---|
| Size Bounds | 1 KB minimum, 250 MB maximum | Rejected (`validApkStructure = false`) |
| Magic Bytes | Verifies real ZIP/PK header (`50 4B 03/05/07 04/06/08`) | Rejected (blocks renamed `.exe`/`.txt`/`.zip` fakes) |
| Zip Slip Guard | Blocks entries containing `..` or leading `/` | Rejected |
| Zip Bomb Guard | Entry count limit `<= 25,000` | Rejected |
| Required APK Files | Verifies `AndroidManifest.xml` and at least one `classes*.dex` | Rejected |
| Integrity Checksum | Server-side SHA-256 compared against client-submitted `apkSha256` | Rejected on mismatch |
| Signing Verification | Detects v1 JAR signature (`META-INF/*.RSA\|DSA\|EC`) and v2/v3 APK Sig Block (`APK Sig Block 42`) and extracts SHA-256 cert fingerprint | Rejected if unsigned |
| Suspicious Permissions | Scans `AndroidManifest.xml` (UTF-8 & UTF-16LE) for 18 sensitive permissions; 9 high-risk (e.g., SMS, Accessibility, Device Admin, Install Packages, Overlay) | Raises `riskLevel` and displays warnings in Admin Review |
| Dangerous API Signatures | Scans `classes*.dex` (up to 24 MB per DEX) for 9 risky APIs (`DexClassLoader`, `InMemoryDexClassLoader`, `Runtime.exec`, `ProcessBuilder`, `addJavascriptInterface`, `SmsManager`, `AES/ECB/`, `getDeviceId`, `getSubscriberId`) | Raises `riskLevel` and lists file + severity |
| Malware Lookup | Real HTTP lookup to **VirusTotal API v3** (`GET /api/v3/files/{sha256}`) | `malicious` auto-rejects; unset API key reports `provider_unconfigured` (never fakes `"clean"`) |

## 3. Approval & Publish Gates (`functions/src/apps.ts`)

1. **`approveApplication`**:
   - Requires `latestScanId` pointing to an existing `security_scans/{scanId}` document.
   - Blocks approval unless `passedRequiredChecks === true` and `scan.sha256 === app.apkSha256`.
   - Records `approvalDate`, `approvedByAdminId`, `approvedApkSha256`, `approvedVersionName`, `approvedVersionCode`, and clears `changesRequested`.
2. **`requestAppChanges`**:
   - Returns the app to the developer (`approvalStatus: "rejected"`, `changesRequested: true`) with revision notes and logs `REQUEST_APP_CHANGES`.
3. **`rejectApplication`**:
   - Permanently rejects the build with a required reason (`changesRequested: false`) and logs `REJECT_APP`.
4. **`publishApplication`**:
   - Requires `app.apkSha256 === app.approvedApkSha256` (prevents swapping the APK binary after approval) and records `publishedByAdminId`.
5. **Updates (`uploadNewVersion`)**:
   - Enforces strictly higher `versionCode` and matching `signingCertificateFingerprint` when already recorded, then re-runs `scanApkArtifact`.

## 4. Configuring Real Malware Scanning (VirusTotal v3)

Add your VirusTotal API key to Firebase Functions secrets (never commit it to git or frontend code):

```bash
firebase functions:secrets:set VIRUSTOTAL_API_KEY
```

For local emulator testing, copy `functions/.env.example` to `functions/.env` and set:

```env
VIRUSTOTAL_API_KEY=your_virustotal_v3_api_key
```

> **Note:** Until `VIRUSTOTAL_API_KEY` is configured, scans transparently record `malwareScanStatus: "provider_unconfigured"`. Unknown hashes return `"not_yet_indexed"`. Neither state is ever misrepresented as `"clean"`.

### Optional Hardening: Full File Sandbox (Cloud Run + ClamAV)
For binary-level analysis of brand-new hashes not yet indexed by VirusTotal:
- Deploy an internal Cloud Run service running `clamd` (ClamAV) and/or `apktool` + `apksigner verify` in a non-root, egress-restricted container with a 512 MB tmpfs.
- Call that private endpoint from `executeServerScan()` using Google Cloud IAM ID tokens (`google-auth-library`).

## 5. Testing & Deployment Verification

### A. Firestore Security Rules Tests (Verified: 8/8 Passed)
```bash
FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" node --test firestore.test.js
```
Includes verification that `security_scans` is readable only by the owning developer or admin, and cannot be created/updated/deleted by any client.

### B. Build & Deploy Web Panels & Cloud Functions (Run Locally / CI)
```bash
# 1. Install and build Cloud Functions
cd functions && npm install && npm run build && cd ..

# 2. Install and build Super Admin Web Panel
cd admin-panel && npm install && npm run build && cd ..

# 3. Install and build Developer Portal
cd developer-portal && npm install && npm run build && cd ..

# 4. Deploy Storage rules, Cloud Functions, and Hosting
firebase deploy --only firestore:rules,storage,functions,hosting
```

### C. Manual Security Smoke Tests
1. **Fake APK**: Rename a `.txt` file to `fake.apk` and upload → rejected client-side by magic-byte check; if forced into Storage, `analyzeApkBuffer` rejects with `Invalid ZIP/APK magic bytes`.
2. **Unsigned / Missing Manifest APK**: Upload a `.zip` renamed to `.apk` without `AndroidManifest.xml` or signature → server scan marks `validApkStructure: false`, `passedRequiredChecks: false`, auto-rejects app, and blocks `approveApplication`.
3. **Valid Signed APK**: Upload a signed release `.apk` → server computes matching SHA-256, extracts certificate fingerprint, permissions, and DEX findings, moves app to `security_review`, and enables Admin **Approve** / **Request Changes** / **Reject** / **Suspend**.
4. **Post-Approval Tamper Check**: Attempt to publish if `apkSha256` differs from `approvedApkSha256` → blocked by `publishApplication`.
