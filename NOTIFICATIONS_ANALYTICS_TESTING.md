# Barq App Store — Phase 7: Notifications & Analytics Testing Guide

This document covers the architecture, security model, configuration, and verification checklist for the **Notification (FCM)** and **Analytics** systems across Android, Cloud Functions v2, Super Admin Web Panel, and Developer Portal.

---

## 1. Notification System (FCM + Firestore)

### Supported Notification Types
| Wire Type | Label | Android Channel ID | FCM Topic | User Toggle |
| --- | --- | --- | --- | --- |
| `new_app` | New App Published | `barq_new_apps` | `barq_new_apps` | `newApps` |
| `app_update` | App Update Available | `barq_app_updates` | `barq_app_updates` | `appUpdates` |
| `featured_app` | Featured App Announcement | `barq_featured_apps` | `barq_featured_apps` | `featuredApps` |
| `developer_approval` | Developer Approval | `barq_account_status` | User multicast | `developerStatus` |
| `developer_rejection` | Developer Rejection | `barq_account_status` | User multicast | `developerStatus` |
| `app_approval` | App Approval | `barq_account_status` | User multicast | `appStatus` |
| `app_rejection` | App Rejection | `barq_account_status` | User multicast | `appStatus` |
| `security_alert` | Security Alert | `barq_security_alerts` | `barq_security_alerts` | **Locked ON** |
| `maintenance_alert` | Maintenance Alert | `barq_maintenance_alerts` | `barq_maintenance_alerts` | `maintenanceAlerts` |
| `developer_announcement` | Custom Announcement | `barq_announcements` | `barq_all_users` / `barq_all_developers` | Master push |

### Automatic Server Triggers (Cloud Functions)
- **Developer approved / rejected** (`approveDeveloper`, `rejectDeveloper`) → writes `developer_approval` / `developer_rejection` + user FCM dispatch.
- **App approved / rejected / changes requested** (`approveApplication`, `rejectApplication`, `requestAppChanges`) → writes `app_approval` / `app_rejection` + user FCM dispatch.
- **App published / updated** (`publishApplication`) → writes `new_app` (topic `barq_new_apps`) or `app_update` (topic `barq_app_updates` when updating an existing published app) + developer confirmation.
- **Featured toggle enabled** (`updateAppMetadata`) → emits `featured_app` + topic `barq_featured_apps` when flipping `featured: false → true` on a published app.
- **Maintenance mode enabled** (`updateSystemSettings`) → emits `maintenance_alert` + topic `barq_maintenance_alerts` when flipping `maintenanceMode: false → true`.

### Admin Notification Panel Targeting Modes
- `all_users` — broadcasts to `barq_all_users` topic + global inbox doc.
- `selected_users` — searchable multi-select checklist of users; batch writes inbox docs + multicast FCM dispatch.
- `all_developers` — broadcasts to `barq_all_developers` topic + developer inbox doc.
- `selected_developers` — searchable multi-select checklist of developers; batch writes inbox docs + multicast FCM dispatch.
- `custom` — sends custom title/body/app deep-link to chosen broadcast channel.
- **History Tabs:** **Campaigns** (`notification_campaigns` ledger with recipient count, FCM delivered/failed counts, message ID, sender) and **Dispatches** (filterable/searchable per-doc feed).

### Android Notification Experience
- Runtime `POST_NOTIFICATIONS` permission banner on Android 13+ (API 33+) via `rememberLauncherForActivityResult`.
- `BarqMessagingService` creates all 7 Android 8+ notification channels, checks local DataStore preferences before posting, and attaches deep-link extras (`extra_notification_id`, `extra_related_app_id`, `extra_notification_type`).
- Notification history screen with unread count badge, **Mark all read**, filter chips (`All`, `New Apps`, `Updates`, `Featured`, `Status`, `Security`), clickable items opening App Details, and a **Notification Preferences** dialog where `Security Alerts` is locked ON.
- Real `isDeveloper` observation (`devProfile != null`) so non-developer users do not subscribe to developer-only broadcasts.

---

## 2. Analytics System

### Admin Analytics (`getAdminAnalytics` Callable + Verified Fallback)
- **Downloads:** Total Downloads, Daily (24h & 14-day Area chart), Weekly (7d & 12-week Bar chart), Monthly (30d & 6-month Bar chart).
- **Users:** Total Users, New Users (7d / 30d from `createdAt`), Active Users (7d / 30d from `lastActiveAt` and download activity).
- **Ecosystem:** Total Developers, Approved Developers, Average Store Rating, Total Reviews, 1–5★ Rating Distribution, Top Categories by Downloads, App Status Breakdown Pie, Most Popular Apps table.

### Developer Analytics (`getDeveloperAnalytics` Callable)
- Strictly scoped server-side to `apps` where `developerId == request.auth.uid` and their matching `downloads`.
- Displays Total / 24h / 7d / 30d Downloads, Total Reviews, Average Rating, interactive Daily/Weekly/Monthly trend toggle, Downloads by App, Ratings by App, and Per-Application Performance table.
- Zero end-user emails, UIDs, or FCM tokens are ever returned to developers.

### Anti-Fraud & PII Protection Controls
- Only download records with `counted == true` or status `completed`/`installed` contribute to download analytics.
- Client writes cannot tamper with `downloads.counted` or `apps.totalDownloads` outside single-count verified flows (enforced in `firestore.rules`).
- `/users/{userId}/devices/{deviceHash}` stores SHA-256 hashed device IDs and is strictly owner-only — even admins cannot read raw FCM tokens from Firestore client SDKs.
- `/notification_campaigns` and `/analytics_daily` are server-write-only and admin-read-only.

---

## 3. Automated Verification Commands

### Firestore Security Rules (Emulator)
```bash
FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" node --test firestore.test.js
```
Expected: **10/10 passing**, including Test 10 (`Phase 7 FCM tokens, notification prefs, read states, campaigns & analytics security`).

### Android Unit Tests (Robolectric)
```bash
./gradlew :app:testDebugUnitTest --tests "com.example.NotificationAnalyticsTest"
```

### Android Compilation
```bash
./gradlew :app:compileDebugKotlin
```

### Cloud Functions Build & Deploy (Run in environment with Node/npm & Firebase CLI)
```bash
cd functions
npm install
npm run build
firebase deploy --only functions,firestore:rules
```

---

## 4. Manual QA Checklist
1. **Android 13+ Permission:** Open Notifications screen on fresh install → confirm permission banner appears → tap **Enable** → grant permission → banner disappears.
2. **Preferences & Mandatory Lock:** Open Notification Preferences → toggle off **Push notifications** and verify **Security Alerts (Required)** stays locked ON. Save and verify Firestore `users/{uid}.notificationPrefs.securityAlerts == true`.
3. **Read State & Badge:** Tap an unread notification → unread indicator clears and badge count decrements; tap **Mark all read** → badge resets to 0.
4. **Deep Link:** Send a notification with a Related App selected → tap it in the Notifications screen (or system tray) → opens that app's details screen.
5. **Admin Targeting:** Test sending to **All Users**, **Selected Users**, **All Developers**, **Selected Developers**, and **Custom** → verify entry appears in **Campaigns** tab.
6. **Analytics Isolation:** Verify Admin sees marketplace-wide metrics while a Developer account sees strictly their own apps' stats with no user emails or UIDs visible.
