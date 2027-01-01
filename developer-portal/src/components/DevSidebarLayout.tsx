import React, { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Code2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  RefreshCw,
  Settings,
  Sun,
  UploadCloud,
  X,
} from "lucide-react";
import type {
  DevNavSection,
  DeveloperStatus,
  StorePageRecord,
  SystemSettingsRecord,
} from "../types";
import { StatusBadge } from "./UiPrimitives";

export function DevSidebarLayout({
  active,
  onSelect,
  onLogout,
  darkMode,
  onToggleDark,
  studioName,
  status,
  rejectionCount,
  settings,
  pages = [],
  children,
}: {
  active: DevNavSection;
  onSelect: (s: DevNavSection) => void;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  studioName: string;
  status: DeveloperStatus;
  rejectionCount: number;
  settings?: SystemSettingsRecord | null;
  pages?: StorePageRecord[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [activePage, setActivePage] = useState<StorePageRecord | null>(null);
  const footerPages = pages.filter(
    (p) =>
      p.active &&
      p.showInMenu &&
      (p.placement === "footer" || p.placement === "developer" || p.placement === "all")
  );
  const brandHex =
    settings?.primaryColorHex && /^#[0-9a-fA-F]{6}$/.test(settings.primaryColorHex)
      ? settings.primaryColorHex
      : "";
  const storeName = settings?.storeName?.trim() || "BARQ STUDIO";
  const logoUrl =
    settings?.storeLogoUrl && settings.storeLogoUrl.startsWith("https://")
      ? settings.storeLogoUrl
      : "";

  const items: {
    id: DevNavSection;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "my-apps", label: "My Applications", icon: Package },
    { id: "upload-app", label: "Upload New App", icon: UploadCloud },
    { id: "app-updates", label: "App Updates", icon: RefreshCw },
    {
      id: "rejections",
      label: "Rejection Management",
      icon: AlertTriangle,
      badge: rejectionCount,
    },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "account-settings", label: "Account Settings", icon: Settings },
  ];

  const handleNav = (id: DevNavSection) => {
    onSelect(id);
    setOpen(false);
  };

  const navContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-5 py-5 border-b border-emerald-800/40 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl bg-barq-600 text-white flex items-center justify-center overflow-hidden shrink-0"
            style={brandHex ? { backgroundColor: brandHex } : undefined}
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={storeName}
                className="w-full h-full object-cover"
              />
            ) : (
              <Code2 className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-white truncate">{storeName}</p>
            <p className="text-[11px] text-emerald-300 font-medium truncate">
              {settings?.storeTaglineEn?.trim() || "Developer Portal"}
            </p>
          </div>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="lg:hidden p-1.5 text-emerald-100"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const selected = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              style={selected && brandHex ? { backgroundColor: brandHex } : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                selected
                  ? "bg-emerald-500 text-white"
                  : "text-emerald-100/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1 text-left">{item.label}</span>
              {Boolean(item.badge && item.badge > 0) && (
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-rose-500 text-white">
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
      <aside className="hidden lg:block w-64 shrink-0 bg-barq-950 dark:bg-slate-900 fixed inset-y-0 left-0 z-30 border-r border-barq-900 dark:border-slate-800">
        {navContent()}
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-barq-950 dark:bg-slate-900 z-10 shadow-2xl">
            {navContent()}
          </aside>
        </div>
      )}

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setOpen(true)}
              className="lg:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold truncate">{studioName}</h2>
            <StatusBadge status={status} />
          </div>

          <button
            onClick={onToggleDark}
            aria-label="Toggle dark mode"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {children}
        </main>

        {(settings?.footerText?.trim() ||
          settings?.supportWhatsapp?.trim() ||
          settings?.websiteUrl?.trim() ||
          footerPages.length > 0) && (
          <footer className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-3">
            <span>{settings?.footerText?.trim() || `${storeName} Developer Portal`}</span>
            <div className="flex flex-wrap items-center gap-4">
              {footerPages.map((pg) =>
                pg.externalUrl?.startsWith("https://") && !pg.bodyEn?.trim() && !pg.bodyUr?.trim() ? (
                  <a
                    key={pg.id}
                    href={pg.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-barq-700 dark:text-emerald-300 hover:underline font-medium"
                  >
                    {pg.titleEn}
                  </a>
                ) : (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => setActivePage(pg)}
                    className="text-barq-700 dark:text-emerald-300 hover:underline font-medium"
                  >
                    {pg.titleEn}
                  </button>
                )
              )}
              {settings?.websiteUrl?.trim().startsWith("https://") && (
                <a
                  href={settings.websiteUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-barq-700 dark:text-emerald-300 hover:underline font-medium"
                >
                  Website
                </a>
              )}
              {settings?.supportWhatsapp?.trim() && (() => {
                const digits = settings.supportWhatsapp.replace(/[^0-9]/g, "");
                return digits ? (
                  <a
                    href={`https://wa.me/${digits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-barq-700 dark:text-emerald-300 hover:underline font-medium"
                  >
                    Support WhatsApp: {settings.supportWhatsapp.trim()}
                  </a>
                ) : (
                  <span>Support WhatsApp: {settings.supportWhatsapp.trim()}</span>
                );
              })()}
            </div>
          </footer>
        )}
      </div>

      {activePage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setActivePage(null)}
          />
          <div className="relative z-10 w-full max-w-xl max-h-[85vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold">{activePage.titleEn}</h3>
                {activePage.titleUr && (
                  <p className="text-sm text-slate-500" dir="rtl">
                    {activePage.titleUr}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActivePage(null)}
                aria-label="Close page"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {activePage.coverImageUrl?.startsWith("https://") && (
              <img
                src={activePage.coverImageUrl}
                alt={activePage.titleEn}
                className="w-full h-44 object-cover rounded-2xl"
              />
            )}
            {activePage.summaryEn && (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {activePage.summaryEn}
              </p>
            )}
            {activePage.bodyEn && (
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {activePage.bodyEn}
              </p>
            )}
            {activePage.bodyUr && (
              <p
                dir="rtl"
                className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed pt-3 border-t border-slate-200 dark:border-slate-800"
              >
                {activePage.bodyUr}
              </p>
            )}
            {activePage.externalUrl?.startsWith("https://") && (
              <a
                href={activePage.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-sm font-semibold text-barq-700 dark:text-emerald-300 hover:underline"
              >
                Open Link: {activePage.externalUrl}
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
