# Barq App Store — Developer Portal (`developer-portal/`)

Production React.js, TypeScript, Tailwind CSS, and Firebase Developer Console for **BARQ APP STORE**.

## Features Included

- **Studio Registration & Mandatory Email Verification:** Full Name, Developer/Studio Name, Email, Phone, Country, Password, Profile Picture upload, Description, Website, and Google Sign-In. Accounts start strictly as `pending` until approved by Super Admin.
- **Developer Dashboard & Analytics:** Live KPIs (Total, Published, Pending, Rejected, Suspended apps, Total Downloads, Total Reviews) and Recharts performance charts.
- **Secure APK Uploader:** Resumable Firebase Storage upload to private `/apks/{developerId}/...` with live progress bar, cancel button, `.apk` extension + 250 MB size + ZIP magic-byte header validation, real browser SHA-256 hashing (`crypto.subtle`), icon/screenshot uploads, and completion confirmation. Only approved developers can upload.
- **My Applications & Version Updates:** Full app status table and update submission flow enforcing package name parity, strictly increasing `versionCode`, matching signing certificate fingerprint, and Super Admin approval.
- **Rejection Management:** Shows rejection reason, reviewer feedback, submission timestamp, and direct resubmission.
- **Account Settings:** Profile editing, avatar upload, password change, verified email update (`verifyBeforeUpdateEmail`), and audited account deletion request.
- **Strict Tenant Isolation:** Every Firestore query filters strictly by `developerId == auth.uid`, backed by `firestore.rules`, `storage.rules`, and Cloud Functions.

## Setup & Local Development

1. Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies and run locally:
   ```bash
   npm install
   npm run dev
   ```
3. Build for deployment:
   ```bash
   npm run build
   ```
4. To deploy alongside `admin-panel/` on Firebase Hosting, create a second Hosting site (`barq-developer`) in Firebase Console, map it via `firebase target:apply hosting developer <site-id>`, and run `firebase deploy --only hosting`.
