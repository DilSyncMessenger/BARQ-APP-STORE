import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  type FirestoreError,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./firebase";
import type {
  AdminUserRecord,
  AppRecord,
  AppVersionRecord,
  ApprovalHistoryRecord,
  AuditLogRecord,
  BannerRecord,
  CategoryRecord,
  DeveloperRecord,
  DownloadRecord,
  NavSection,
  NotificationCampaignRecord,
  NotificationRecord,
  PaymentCodeRecord,
  ReportRecord,
  ReviewRecord,
  SecurityScanRecord,
  StorePageRecord,
  SystemSettingsRecord,
  UserRecord,
} from "./types";
import { AuthGate } from "./components/AuthGate";
import { SidebarLayout } from "./components/SidebarLayout";
import {
  ConfirmDialogState,
  ConfirmModal,
  ToastContainer,
  ToastMessage,
} from "./components/UiPrimitives";
import { DashboardView } from "./views/DashboardView";
import { AnalyticsView } from "./views/AnalyticsView";
import { ApplicationsView } from "./views/ApplicationsView";
import { DevelopersView } from "./views/DevelopersView";
import { UsersView } from "./views/UsersView";
import { BannersView, CategoriesView } from "./views/ContentViews";
import {
  NotificationsView,
  ReportsView,
  ReviewsView,
} from "./views/ModerationViews";
import {
  AdminSettingsView,
  SecurityLogsView,
  SystemSettingsView,
} from "./views/AdminSystemViews";
import { PagesView } from "./views/PagesView";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [adminLevel, setAdminLevel] = useState<string>("");
  const [active, setActive] = useState<NavSection>("dashboard");
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("barq_admin_dark") === "true";
    } catch {
      return false;
    }
  });

  // Live Firestore collections
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [versions, setVersions] = useState<AppVersionRecord[]>([]);
  const [developers, setDevelopers] = useState<DeveloperRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [banners, setBanners] = useState<BannerRecord[]>([]);
  const [pages, setPages] = useState<StorePageRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [campaigns, setCampaigns] = useState<NotificationCampaignRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ApprovalHistoryRecord[]>([]);
  const [securityScans, setSecurityScans] = useState<SecurityScanRecord[]>([]);
  const [paymentCodes, setPaymentCodes] = useState<PaymentCodeRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettingsRecord | null>(null);

  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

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
      localStorage.setItem("barq_admin_dark", String(darkMode));
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    if (!db) return;
    return onSnapshot(
      doc(db, "system_settings", "global"),
      (s) =>
        setSettings(
          s.exists() ? (s.data() as SystemSettingsRecord) : null
        ),
      () => {
        // Ignore pre-auth error if rules have not been redeployed yet
      }
    );
  }, []);

  useEffect(() => {
    if (!settings) return;
    if (settings.storeName) {
      document.title = `${settings.storeName} — Super Admin`;
    }
    if (
      settings.primaryColorHex &&
      /^#[0-9a-fA-F]{6}$/.test(settings.primaryColorHex)
    ) {
      document.documentElement.style.setProperty(
        "--barq-brand",
        settings.primaryColorHex
      );
    }
    const rawIcon = (settings.storeFaviconUrl || settings.storeLogoUrl || "").trim();
    if (rawIcon.startsWith("https://")) {
      const fav = document.getElementById("dynamic-favicon") as HTMLLinkElement | null;
      if (fav) {
        fav.removeAttribute("type");
        fav.href = rawIcon;
      }
      const apple = document.getElementById("dynamic-apple-icon") as HTMLLinkElement | null;
      if (apple) apple.href = rawIcon;
    }
  }, [settings]);

  // Auth & admin role verification
  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      setAuthReady(true);
      return;
    }
    let unsubAdmin: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      if (unsubAdmin) {
        unsubAdmin();
        unsubAdmin = null;
      }
      setAuthError("");
      if (!currentUser) {
        setUser(null);
        setAdminLevel("");
        setAuthReady(true);
        return;
      }

      if (!currentUser.emailVerified) {
        setAuthError(
          "Email verification is required before accessing the Super Admin Console."
        );
        await signOut(auth!);
        setUser(null);
        setAuthReady(true);
        return;
      }

      const tokenResult = await currentUser.getIdTokenResult();
      const claimRole =
        typeof tokenResult.claims.role === "string"
          ? tokenResult.claims.role
          : "";

      unsubAdmin = onSnapshot(
        doc(db!, "admin_users", currentUser.uid),
        (snap) => {
          if (snap.exists()) {
            setAdminLevel(String(snap.data()?.level || "admin"));
            setUser(currentUser);
            setAuthReady(true);
          } else if (
            claimRole === "super_admin" ||
            claimRole === "admin" ||
            currentUser.email?.toLowerCase() === "barqappofficial@gmail.com"
          ) {
            setAdminLevel(claimRole || "super_admin");
            setUser(currentUser);
            setAuthReady(true);
          } else {
            setAuthError(
              "Access denied: this account does not have administrator privileges."
            );
            void signOut(auth!);
            setUser(null);
            setAuthReady(true);
          }
        },
        (err: FirestoreError) => {
          setAuthError(`Role check failed: ${err.message}`);
          setAuthReady(true);
        }
      );
    });

    return () => {
      if (unsubAdmin) unsubAdmin();
      unsubAuth();
    };
  }, []);

  // Subscribe to all live Firestore admin collections once verified
  useEffect(() => {
    if (!user || !db) return;
    const onErr = (label: string) => (err: FirestoreError) => {
      console.error(`Firestore listener error (${label}):`, err);
    };

    const unsubs = [
      onSnapshot(
        collection(db, "apps"),
        (s) =>
          setApps(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as AppRecord)
          ),
        onErr("apps")
      ),
      onSnapshot(
        query(collection(db, "app_versions"), orderBy("createdAt", "desc"), limit(200)),
        (s) =>
          setVersions(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as AppVersionRecord)
          ),
        onErr("app_versions")
      ),
      onSnapshot(
        collection(db, "developers"),
        (s) =>
          setDevelopers(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as DeveloperRecord)
          ),
        onErr("developers")
      ),
      onSnapshot(
        collection(db, "users"),
        (s) =>
          setUsers(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as UserRecord)
          ),
        onErr("users")
      ),
      onSnapshot(
        collection(db, "admin_users"),
        (s) =>
          setAdmins(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as AdminUserRecord)
          ),
        onErr("admin_users")
      ),
      onSnapshot(
        collection(db, "categories"),
        (s) =>
          setCategories(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as CategoryRecord)
          ),
        onErr("categories")
      ),
      onSnapshot(
        collection(db, "banners"),
        (s) =>
          setBanners(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as BannerRecord)
          ),
        onErr("banners")
      ),
      onSnapshot(
        collection(db, "store_pages"),
        (s) =>
          setPages(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as StorePageRecord)
          ),
        onErr("store_pages")
      ),
      onSnapshot(
        collection(db, "app_reviews"),
        (s) =>
          setReviews(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as ReviewRecord)
          ),
        onErr("app_reviews")
      ),
      onSnapshot(
        collection(db, "app_reports"),
        (s) =>
          setReports(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as ReportRecord)
          ),
        onErr("app_reports")
      ),
      onSnapshot(
        query(collection(db, "downloads"), orderBy("createdAt", "desc"), limit(500)),
        (s) =>
          setDownloads(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as DownloadRecord)
          ),
        onErr("downloads")
      ),
      onSnapshot(
        query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(100)),
        (s) =>
          setNotifications(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as NotificationRecord)
          ),
        onErr("notifications")
      ),
      onSnapshot(
        query(collection(db, "notification_campaigns"), orderBy("createdAt", "desc"), limit(100)),
        (s) =>
          setCampaigns(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as NotificationCampaignRecord)
          ),
        onErr("notification_campaigns")
      ),
      onSnapshot(
        query(collection(db, "audit_logs"), orderBy("createdAt", "desc"), limit(200)),
        (s) =>
          setAuditLogs(
            s.docs.map((d) => ({ id: d.id, ...d.data() }) as AuditLogRecord)
          ),
        onErr("audit_logs")
      ),
      onSnapshot(
        query(
          collection(db, "approval_history"),
          orderBy("createdAt", "desc"),
          limit(200)
        ),
        (s) =>
          setApprovalHistory(
            s.docs.map(
              (d) => ({ id: d.id, ...d.data() }) as ApprovalHistoryRecord
            )
          ),
        onErr("approval_history")
      ),
      onSnapshot(
        query(
          collection(db, "security_scans"),
          orderBy("scannedAt", "desc"),
          limit(300)
        ),
        (s) =>
          setSecurityScans(
            s.docs.map(
              (d) => ({ id: d.id, ...d.data() }) as SecurityScanRecord
            )
          ),
        onErr("security_scans")
      ),
      onSnapshot(
        query(collection(db, "payment_codes"), orderBy("createdAt", "desc"), limit(300)),
        (s) =>
          setPaymentCodes(
            s.docs.map(
              (d) => ({ id: d.id, ...d.data() }) as PaymentCodeRecord
            )
          ),
        onErr("payment_codes")
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, [user]);

  const badges = useMemo(
    () => ({
      pendingApps: apps.filter((a) =>
        ["pending", "scanning", "security_review"].includes(a.approvalStatus)
      ).length,
      pendingDevs: developers.filter(
        (d) => (d.status || d.accountStatus) === "pending"
      ).length,
      openReports: reports.filter((r) => r.status === "open").length,
    }),
    [apps, developers, reports]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-barq-700 font-bold text-sm">
        Loading Barq Admin Console...
      </div>
    );
  }

  if (!isFirebaseConfigured || !user) {
    return <AuthGate errorBanner={authError} settings={settings} />;
  }

  const handleLogout = async () => {
    if (auth) await signOut(auth);
  };

  const renderSection = () => {
    switch (active) {
      case "dashboard":
        return (
          <DashboardView
            apps={apps}
            developers={developers}
            users={users}
            downloads={downloads}
            auditLogs={auditLogs}
            onNavigate={setActive}
          />
        );
      case "applications":
        return (
          <ApplicationsView
            mode="all"
            apps={apps}
            categories={categories}
            developers={developers}
            versions={versions}
            approvalHistory={approvalHistory}
            securityScans={securityScans}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "pending":
        return (
          <ApplicationsView
            mode="pending"
            apps={apps}
            categories={categories}
            developers={developers}
            versions={versions}
            approvalHistory={approvalHistory}
            securityScans={securityScans}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "published":
        return (
          <ApplicationsView
            mode="published"
            apps={apps}
            categories={categories}
            developers={developers}
            versions={versions}
            approvalHistory={approvalHistory}
            securityScans={securityScans}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "rejected":
        return (
          <ApplicationsView
            mode="rejected"
            apps={apps}
            categories={categories}
            developers={developers}
            versions={versions}
            approvalHistory={approvalHistory}
            securityScans={securityScans}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "suspended":
        return (
          <ApplicationsView
            mode="suspended"
            apps={apps}
            categories={categories}
            developers={developers}
            versions={versions}
            approvalHistory={approvalHistory}
            securityScans={securityScans}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "featured":
        return (
          <ApplicationsView
            mode="featured"
            apps={apps}
            categories={categories}
            developers={developers}
            versions={versions}
            approvalHistory={approvalHistory}
            securityScans={securityScans}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "developers":
        return (
          <DevelopersView
            developers={developers}
            apps={apps}
            paymentCodes={paymentCodes}
            settings={settings}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "users":
        return (
          <UsersView
            users={users}
            downloads={downloads}
            reviews={reviews}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "categories":
        return (
          <CategoriesView
            categories={categories}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "banners":
        return (
          <BannersView
            banners={banners}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "pages":
        return (
          <PagesView
            pages={pages}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "reviews":
        return (
          <ReviewsView
            reviews={reviews}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "reports":
        return (
          <ReportsView
            reports={reports}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "notifications":
        return (
          <NotificationsView
            notifications={notifications}
            campaigns={campaigns}
            users={users}
            developers={developers}
            apps={apps}
            onToast={addToast}
          />
        );
      case "analytics":
        return (
          <AnalyticsView
            apps={apps}
            developers={developers}
            downloads={downloads}
            users={users}
            reviews={reviews}
          />
        );
      case "security-logs":
        return (
          <SecurityLogsView
            auditLogs={auditLogs}
            approvalHistory={approvalHistory}
          />
        );
      case "admin-settings":
        return (
          <AdminSettingsView
            admins={admins}
            isSuperAdmin={adminLevel === "super_admin"}
            onConfirm={setConfirmState}
            onToast={addToast}
          />
        );
      case "system-settings":
        return (
          <SystemSettingsView settings={settings} onToast={addToast} />
        );
    }
  };

  return (
    <>
      <SidebarLayout
        active={active}
        onSelect={setActive}
        onLogout={handleLogout}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        adminEmail={user.email || user.uid}
        adminLevel={adminLevel}
        badges={badges}
        settings={settings}
      >
        {renderSection()}
      </SidebarLayout>

      <ConfirmModal
        state={confirmState}
        onClose={() => setConfirmState(null)}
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
export default App;
