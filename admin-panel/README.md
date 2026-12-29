# Barq App Store — Super Admin Web Panel (`admin-panel/`)

Production React.js, TypeScript, Tailwind CSS, and Firebase Super Admin Dashboard for **BARQ APP STORE**.

## Features Included

- **19-item responsive sidebar** (desktop fixed sidebar + tablet/mobile drawer) with live pending counters and green/white + **Dark Mode** theme.
- **Role-verified Firebase Auth** (Email/Password, Google Sign-In, password reset, verified-email requirement, and `admin_users/{uid}` check).
- **Live Firebase Dashboard & Analytics** with 8 real-time KPIs and Recharts daily downloads, monthly downloads, downloads by category, approval breakdown, and top apps leaderboard.
- **Full Application Management** across *Applications*, *Pending Approvals*, *Published*, *Rejected*, *Suspended*, and *Featured Apps* with search, category/developer filters, approve/reject/publish/unpublish/suspend/restore actions, confirmation dialogs with required reasons, APK security-scan summary, version history, approval history, and metadata editing.
- **Developer & User Management** with profile modals, app/activity history, approval/rejection/suspension/reactivation through Cloud Functions.
- **Categories & Banners** with Firebase Storage uploads (`/categories/`, `/banners/`), sort order, activation, banner scheduling, and destination links.
- **Reviews, Reports & Notifications** with atomic rating recalculation, moderation workflow, and FCM broadcast composer.
- **Security Logs, Admin Settings & System Settings** displaying immutable `audit_logs` and `approval_history`, role/MFA management, branding, maintenance mode, registration/download toggles, and legal URLs.

## Setup & Local Development

1. Copy `.env.example` to `.env.local` and fill in your Firebase Web App values from **Firebase Console → Project Settings → Your Apps (Web)**:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies and run locally:
   ```bash
   npm install
   npm run dev
   ```
3. Build and deploy to Firebase Hosting alongside the updated Cloud Functions and Storage rules (from repo root):
   ```bash
   npm run build
   cd ..
   firebase deploy --only functions,storage,hosting
   ```
