# Barq App Store — GitHub Actions Live Deployment Guide

Yeh repo ab automated GitHub Actions CI/CD workflows ke saath tayyar hai:

1. **`.github/workflows/firebase-deploy.yml`** — Firestore security rules test & deploy, Cloud Functions build & deploy, Super Admin Panel deploy, aur Developer Portal build & deploy.
2. **`.github/workflows/android-release.yml`** — Android JVM/Robolectric tests, Debug APK build, aur version tag (`v1.0.0` waghera) ya manual run par **Signed Release APK + AAB** aur GitHub Release publish.

---

## Step 1: Repo ko GitHub par Push karein

Chat mein diye gaye **GitHub** button par click karein aur apna repo connect / push kar dein.

---

## Step 2: GitHub Secrets add karein

GitHub repo mein jayein: **Settings → Secrets and variables → Actions → New repository secret**

### Zaroori Firebase Secrets
| Secret Name | Value kahan se milegi |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Google Cloud Console → IAM → Service Accounts → JSON key content paste karein (minimum roles: Firebase Admin, Cloud Functions Developer, Storage Admin, Service Account User) |
| `VITE_FIREBASE_API_KEY` | Firebase Console → Project Settings → Web App config |
| `VITE_FIREBASE_APP_ID` | Firebase Console → Project Settings → Web App config |
| `SUPER_ADMIN_EMAIL` | `barqappofficial@gmail.com` |

### Optional Security Secret
| Secret Name | Purpose |
| --- | --- |
| `VIRUSTOTAL_API_KEY` | Automated multi-engine APK malware reputation lookup |

### Signed Android Release Secrets (APK + AAB ke liye)
Apni upload keystore file ko pehle base64 mein convert karein:
```bash
base64 -w 0 my-upload-key.jks
```
Phir yeh secrets add karein:
| Secret Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64 output of `my-upload-key.jks` |
| `ANDROID_STORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_PASSWORD` | Upload key password |
| `GOOGLE_SERVICES_JSON_B64` | Optional: agar production `app/google-services.json` override karna ho |

---

## Step 3: GitHub Repository Variables add karein

**Settings → Secrets and variables → Actions → Variables → New repository variable**

| Variable Name | Value / Example |
| --- | --- |
| `FIREBASE_PROJECT_ID` | Already defaulted: `ai-studio-applet-webapp-60e13` |
| `FIRESTORE_DATABASE_ID` | Already defaulted: `ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603` |
| `VITE_FIREBASE_STORAGE_BUCKET` | Already defaulted: `ai-studio-applet-webapp-60e13.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Already defaulted: `157034780311` |
| `ALLOWED_APK_BUCKET` | Already defaulted: `ai-studio-applet-webapp-60e13.firebasestorage.app` |
| `DEVELOPER_HOSTING_SITE` | Doosri Firebase Hosting site ID (Developer Portal auto-deploy ke liye) |
| `ALLOWED_ORIGINS` | Comma-separated live URLs (e.g. `https://admin.example.com,https://dev.example.com`) |
| `ENFORCE_APP_CHECK` | App Check enable karne ke baad `true` set karein |

---

## Step 4: Live Deploy Chalayein

### Option A — Firebase Backend + Web Panels Live
1. GitHub repo ke **Actions** tab mein jayein.
2. **Deploy Firebase Backend & Web Portals** select karein.
3. **Run workflow** dabayein aur `all` choose karein (ya `main` branch par push kar dein).

### Option B — Signed Android APK & AAB Release
```bash
git tag v1.0.0
git push origin v1.0.0
```
GitHub Actions automatically tests chalayega, **Signed `app-release.apk`** aur **`app-release.aab`** banayega, aur **Releases** tab par attach kar dega.
