import React, { useState } from "react";
import {
  Activity,
  Ban,
  BarChart3,
  Bell,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  Flag,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Star,
  Sun,
  Users,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import type { NavSection, SystemSettingsRecord } from "../types";

interface SidebarItem {
  id: NavSection;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
}

export function SidebarLayout({
  active,
  onSelect,
  onLogout,
  darkMode,
  onToggleDark,
  adminEmail,
  adminLevel,
  badges,
  settings,
  children,
}: {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  adminEmail: string;
  adminLevel: string;
  badges: { pendingApps: number; pendingDevs: number; openReports: number };
  settings?: SystemSettingsRecord | null;
  children: React.ReactNode;
}) {
  const brandName = (settings?.storeName || "Barq App Store").toUpperCase();
  const brandLogo = settings?.storeLogoUrl?.startsWith("https://")
    ? settings.storeLogoUrl
    : "";
  const brandColor =
    settings?.primaryColorHex && /^#[0-9a-fA-F]{6}$/.test(settings.primaryColorHex)
      ? settings.primaryColorHex
      : undefined;
  const footerText =
    settings?.footerText?.trim() || `${settings?.storeName || "Barq App Store"} • Super Admin Console`;
  const [drawerOpen, setDrawerOpen] = useState(false);

  // All 18 navigation views + Logout button = 19 exact sidebar entries
  const items: SidebarItem[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "applications", label: "Applications", icon: Package },
    {
      id: "pending",
      label: "Pending Approvals",
      icon: Clock,
      badge: badges.pendingApps,
    },
    { id: "published", label: "Published Apps", icon: CheckCircle2 },
    { id: "rejected", label: "Rejected Apps", icon: XCircle },
    { id: "suspended", label: "Suspended Apps", icon: Ban },
    {
      id: "developers",
      label: "Developers",
      icon: Code2,
      badge: badges.pendingDevs,
    },
    { id: "users", label: "Users", icon: Users },
    { id: "categories", label: "Categories", icon: FolderKanban },
    { id: "reviews", label: "Reviews", icon: MessageSquare },
    {
      id: "reports",
      label: "Reports",
      icon: Flag,
      badge: badges.openReports,
    },
    { id: "banners", label: "Banners", icon: ImageIcon },
    { id: "pages", label: "Pages", icon: FileText },
    { id: "featured", label: "Featured Apps", icon: Star },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "security-logs", label: "Security Logs", icon: ShieldAlert },
    { id: "admin-settings", label: "Admin Settings", icon: ShieldCheck },
    { id: "system-settings", label: "System Settings", icon: Settings },
  ];

  const activeLabel =
    items.find((i) => i.id === active)?.label || "Dashboard";

  const handleSelect = (id: NavSection) => {
    onSelect(id);
    setDrawerOpen(false);
  };

  const renderNavContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-5 py-5 border-b border-emerald-800/40 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl bg-barq-600 text-white flex items-center justify-center shadow-md overflow-hidden shrink-0"
            style={brandColor ? { backgroundColor: brandColor } : undefined}
          >
            {brandLogo ? (
              <img src={brandLogo} alt={brandName} className="w-full h-full object-cover" />
            ) : (
              <Zap className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold tracking-tight text-white leading-tight truncate">
              {brandName}
            </p>
            <p className="text-[11px] text-emerald-300 font-medium">
              Super Admin
            </p>
          </div>
        </div>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-emerald-100 hover:bg-white/10"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isSelected = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                isSelected
                  ? "bg-emerald-500 text-white shadow-sm"
                  : "text-emerald-100/85 hover:bg-white/10 hover:text-white"
              }`}
              style={isSelected && brandColor ? { backgroundColor: brandColor } : undefined}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1 text-left">{item.label}</span>
              {Boolean(item.badge && item.badge > 0) && (
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                    isSelected
                      ? "bg-white text-barq-900"
                      : "bg-amber-400 text-amber-950"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-2 mt-2 border-t border-emerald-800/40 dark:border-slate-800">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-200 hover:bg-rose-500/20 hover:text-white transition"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-barq-950 dark:bg-slate-900 border-r border-barq-900 dark:border-slate-800 fixed inset-y-0 left-0 z-30">
        {renderNavContent()}
      </aside>

      {/* Mobile / Tablet drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-barq-950 dark:bg-slate-900 z-10 shadow-2xl">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold truncate">{activeLabel}</h2>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
              <Activity className="w-3 h-3" /> Live Firebase
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={onToggleDark}
              aria-label="Toggle dark mode"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <div className="hidden sm:block text-right">
              <p className="text-xs font-bold leading-tight truncate max-w-[180px]">
                {adminEmail}
              </p>
              <p className="text-[11px] text-barq-700 dark:text-barq-400 font-semibold capitalize">
                {adminLevel.replace("_", " ")}
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
        <footer className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-3">
          <span>{footerText}</span>
          <div className="flex flex-wrap items-center gap-3">
            {settings?.websiteUrl?.startsWith("https://") && (
              <a
                href={settings.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-barq-700 dark:text-emerald-400 hover:underline"
              >
                Website
              </a>
            )}
            {settings?.supportWhatsapp && (
              <a
                href={`https://wa.me/${settings.supportWhatsapp.replace(/[^0-9]/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-barq-700 dark:text-emerald-400 hover:underline"
              >
                WhatsApp: {settings.supportWhatsapp}
              </a>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
