import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./firebase";
import type {
  AppRecord,
  AppVersionRecord,
  ApprovalHistoryRecord,
  CategoryRecord,
  DevNavSection,
  DeveloperProfile,
  SecurityScanRecord,
  StorePageRecord,
  SystemSettingsRecord,
} from "./types";
import { developerApi } from "./api/developerApi";
import {
  CompleteRegistrationCard,
  DevAuthGate,
} from "./components/DevAuthGate";
import { DevSidebarLayout } from "./components/DevSidebarLayout";
import { ToastContainer, ToastItem } from "./components/UiPrimitives";
import {
  DevAnalyticsView,
  DevDashboardView,
  MyAppsView,
} from "./views/DevOverviewViews";
import {
  AppUpdatesView,
  RejectionsView,
  UploadAppView,
} from "./views/DevAppWorkflowViews";
import { AccountSettingsView } from "./views/AccountSettingsView";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [unverifiedUser, setUnverifiedUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<DeveloperProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [versions, setVersions] = useState<AppVersionRecord[]>([]);
  const [history, setHistory] = useState<ApprovalHistoryRecord[]>([]);
  const [securityScans, setSecurityScans] = useState<SecurityScanRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [pages, setPages] = useState<StorePageRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettingsRecord | null>(null);
  const [active, setActive] = useState<DevNavSection>("dashboard");
  const [updateTargetId, setUpdateTargetId] = useState<string | undefined>(
    undefined
  );
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("barq_dev_dark") === "true";
    } catch {
      return false;
    }
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((kind: "success" | "error", text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem("barq_dev_dark", String(darkMode));
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    const storeName = settings?.storeName?.trim() || "Barq App Store";
    document.title = `${storeName} — Developer Portal`;
    const color = settings?.primaryColorHex?.trim() || "";
    if (/^#[0-9a-fA-F]{6}$/.test(color)) {
      document.documentElement.style.setProperty("--barq-brand", color);
    } else {
      document.documentElement.style.removeProperty("--barq-brand");
    }
    const faviconCandidate =
      (settings?.storeFaviconUrl?.trim().startsWith("https://")
        ? settings.storeFaviconUrl.trim()
        : "") ||
      (settings?.storeLogoUrl?.trim().startsWith("https://")
        ? settings.storeLogoUrl.trim()
        : "");
    if (faviconCandidate) {
      const iconLink = document.getElementById(
        "dynamic-favicon"
      ) as HTMLLinkElement | null;
      if (iconLink) {
        iconLink.href = faviconCandidate;
        iconLink.removeAttribute("type");
      }
      const appleLink = document.getElementById(
        "dynamic-apple-icon"
      ) as HTMLLinkElement | null;
      if (appleLink) {
        appleLink.href = faviconCandidate;
      }
    }
  }, [settings]);

  // Public global branding & fee configuration (loaded before login as well)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    return onSnapshot(
      doc(db, "system_settings", "global"),
      (snap) => {
        setSettings(
          snap.exists()
            ? ({ id: snap.id, ...snap.data() } as SystemSettingsRecord)
            : null
        );
      },
      () => {
        setSettings(null);
      }
    );
  }, []);

  // Active CMS pages (public read allowed by Firestore rules)
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    return onSnapshot(
      query(collection(db, "store_pages"), where("active", "==", true)),
      (snap) => {
        const list = snap.docs.map(
          (d) => ({ id: d.id, ...d.data() }) as StorePageRecord
        );
        list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        setPages(list);
      },
      () => {
        setPages([]);
      }
    );
  }, []);

  const hydratePendingDraft = useCallback(
    async (verifiedUser: User) => {
      const key = `barq_pending_dev_${verifiedUser.uid}`;
      const raw = localStorage.getItem(key);
      if (!raw) return;
      try {
        const payload = JSON.parse(raw) as {
          fullName: string;
          developerName: string;
          mobileNumber?: string;
          country: string;
          description: string;
          website?: string;
          profileImageUrl?: string;
          paymentCode?: string;
        };
        await developerApi.registerDeveloper(payload);
        localStorage.removeItem(key);
        addToast("success", "Developer profile synced after email verification.");
      } catch (err) {
        console.warn("Pending developer draft sync deferred:", err);
        addToast(
          "error",
          err instanceof Error
            ? `Registration sync failed: ${err.message}`
            : "Could not complete deferred registration. Please review your payment code."
        );
      }
    },
    [addToast]
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }
    return onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        setUser(null);
        setUnverifiedUser(null);
        setProfile(null);
        setProfileLoaded(false);
        setAuthReady(true);
        return;
      }
      if (!currentUser.emailVerified) {
        setUnverifiedUser(currentUser);
        setUser(null);
        setAuthReady(true);
        return;
      }
      setUnverifiedUser(null);
      setUser(currentUser);
      await hydratePendingDraft(currentUser);
      setAuthReady(true);
    });
  }, [hydratePendingDraft]);

  // Strict developer-scoped listeners (never queries another developer's data)
  useEffect(() => {
    if (!user || !db) return;
    const unsubs = [
      onSnapshot(doc(db, "developers", user.uid), (snap) => {
        setProfile(
          snap.exists()
            ? ({ id: snap.id, ...snap.data() } as DeveloperProfile)
            : null
        );
        setProfileLoaded(true);
      }),
      onSnapshot(
        query(collection(db, "apps"), where("developerId", "==", user.uid)),
        (s) =>
          setApps(s.docs.map((d) => ({ id: d.id, ...d.data() }) as AppRecord))
      ),
      onSnapshot(
        query(
          collection(db, "app_versions"),
          where("developerId", "==", user.uid)
        ),
        (s) =>
          setVersions(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as AppVersionRecord)
          )
      ),
      onSnapshot(
        query(
          collection(db, "approval_history"),
          where("developerId", "==", user.uid)
        ),
        (s) =>
          setHistory(
            s.docs.map(
              (d) => ({ id: d.id, ...d.data() }) as ApprovalHistoryRecord
            )
          )
      ),
      onSnapshot(
        query(
          collection(db, "security_scans"),
          where("developerId", "==", user.uid)
        ),
        (s) =>
          setSecurityScans(
            s.docs.map(
              (d) => ({ id: d.id, ...d.data() }) as SecurityScanRecord
            )
          )
      ),
      onSnapshot(
        query(collection(db, "categories"), where("active", "==", true)),
        (s) =>
          setCategories(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as CategoryRecord)
          )
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-barq-700 font-bold text-sm">
        Loading Barq Developer Portal...
      </div>
    );
  }

  if (!isFirebaseConfigured || !user) {
    return (
      <>
        <DevAuthGate
          unverifiedUser={unverifiedUser}
          settings={settings}
          onRefreshUser={async () => {
            if (auth?.currentUser) {
              await auth.currentUser.reload();
              if (auth.currentUser.emailVerified) {
                await hydratePendingDraft(auth.currentUser);
                setUnverifiedUser(null);
                setUser(auth.currentUser);
              }
            }
          }}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) =>
            setToasts((prev) => prev.filter((t) => t.id !== id))
          }
        />
      </>
    );
  }

  if (!profileLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-barq-700 font-bold text-sm">
        Verifying studio profile...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 py-12">
        <CompleteRegistrationCard
          user={user}
          settings={settings}
          onCompleted={() =>
            addToast("success", "Developer registration submitted as pending.")
          }
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) =>
            setToasts((prev) => prev.filter((t) => t.id !== id))
          }
        />
      </div>
    );
  }

  const rejectionCount = apps.filter(
    (a) => a.approvalStatus === "rejected"
  ).length;
  const devStatus = profile.status || profile.accountStatus || "pending";

  const renderContent = () => {
    switch (active) {
      case "dashboard":
        return (
          <DevDashboardView
            profile={profile}
            apps={apps}
            settings={settings}
            onToast={addToast}
            onNavigate={setActive}
          />
        );
      case "my-apps":
        return (
          <MyAppsView
            apps={apps}
            securityScans={securityScans}
            onSelectForUpdate={(id) => {
              setUpdateTargetId(id);
              setActive("app-updates");
            }}
            onSelectForResubmit={() => setActive("rejections")}
          />
        );
      case "upload-app":
        return (
          <UploadAppView
            profile={profile}
            categories={categories}
            settings={settings}
            appsCount={apps.length}
            onNavigate={setActive}
            onToast={addToast}
            onCreated={() => setActive("my-apps")}
          />
        );
      case "app-updates":
        return (
          <AppUpdatesView
            profile={profile}
            apps={apps}
            versions={versions}
            initialAppId={updateTargetId}
            onToast={addToast}
          />
        );
      case "rejections":
        return (
          <RejectionsView
            apps={apps}
            history={history}
            securityScans={securityScans}
            onToast={addToast}
          />
        );
      case "analytics":
        return <DevAnalyticsView apps={apps} />;
      case "account-settings":
        return (
          <AccountSettingsView
            user={user}
            profile={profile}
            settings={settings}
            onToast={addToast}
          />
        );
    }
  };

  return (
    <>
      <DevSidebarLayout
        active={active}
        onSelect={setActive}
        onLogout={() => auth && signOut(auth)}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        studioName={profile.developerName}
        status={devStatus}
        rejectionCount={rejectionCount}
        settings={settings}
        pages={pages}
      >
        {renderContent()}
      </DevSidebarLayout>
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
      />
    </>
  );
}

export default App;
