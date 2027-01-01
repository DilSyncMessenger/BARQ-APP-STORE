import React, { useMemo, useState } from "react";
import {
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type { StorePagePlacement, StorePageRecord } from "../types";
import { adminApi, uploadAdminAsset } from "../api/adminApi";
import {
  ConfirmDialogState,
  EmptyState,
  Modal,
  StatusBadge,
} from "../components/UiPrimitives";

const PLACEMENT_OPTIONS: Array<{ value: StorePagePlacement; label: string }> = [
  { value: "all", label: "Everywhere (All)" },
  { value: "legal", label: "Legal & Policies" },
  { value: "footer", label: "Footer Links" },
  { value: "home", label: "Home Screen" },
  { value: "developer", label: "Developer Portal" },
];

function slugifyTitle(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function PagesView({
  pages,
  onConfirm,
  onToast,
}: {
  pages: StorePageRecord[];
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [placementFilter, setPlacementFilter] = useState<"all_filter" | StorePagePlacement>("all_filter");
  const [modalOpen, setModalOpen] = useState(false);
  const [previewPage, setPreviewPage] = useState<StorePageRecord | null>(null);
  const [editing, setEditing] = useState<StorePageRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [form, setForm] = useState({
    slug: "",
    titleEn: "",
    titleUr: "",
    summaryEn: "",
    summaryUr: "",
    bodyEn: "",
    bodyUr: "",
    coverImageUrl: "",
    externalUrl: "",
    placement: "legal" as StorePagePlacement,
    showInMenu: true,
    sortOrder: 0,
    active: true,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...pages]
      .filter((p) => {
        if (placementFilter !== "all_filter" && p.placement !== placementFilter) {
          return false;
        }
        if (!q) return true;
        return (
          p.titleEn.toLowerCase().includes(q) ||
          (p.titleUr || "").toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          (p.summaryEn || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [pages, search, placementFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      slug: "",
      titleEn: "",
      titleUr: "",
      summaryEn: "",
      summaryUr: "",
      bodyEn: "",
      bodyUr: "",
      coverImageUrl: "",
      externalUrl: "",
      placement: "legal",
      showInMenu: true,
      sortOrder: pages.length,
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (page: StorePageRecord) => {
    setEditing(page);
    setForm({
      slug: page.slug,
      titleEn: page.titleEn,
      titleUr: page.titleUr || "",
      summaryEn: page.summaryEn || "",
      summaryUr: page.summaryUr || "",
      bodyEn: page.bodyEn || "",
      bodyUr: page.bodyUr || "",
      coverImageUrl: page.coverImageUrl || "",
      externalUrl: page.externalUrl || "",
      placement: page.placement,
      showInMenu: Boolean(page.showInMenu),
      sortOrder: Number(page.sortOrder || 0),
      active: Boolean(page.active),
    });
    setModalOpen(true);
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadAdminAsset("pages", file);
      setForm((f) => ({ ...f, coverImageUrl: url }));
      onToast("success", "Page cover image uploaded to Cloudinary.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const res = await adminApi.seedDefaultStorePages();
      onToast(
        "success",
        res.created > 0
          ? `Added ${res.created} default pages. You can edit or delete any of them.`
          : "All default pages already exist."
      );
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to seed pages.");
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleActive = async (page: StorePageRecord) => {
    try {
      await adminApi.upsertStorePage({
        pageId: page.id,
        slug: page.slug,
        titleEn: page.titleEn,
        titleUr: page.titleUr,
        summaryEn: page.summaryEn,
        summaryUr: page.summaryUr,
        bodyEn: page.bodyEn,
        bodyUr: page.bodyUr,
        coverImageUrl: page.coverImageUrl,
        externalUrl: page.externalUrl,
        placement: page.placement,
        showInMenu: page.showInMenu,
        sortOrder: page.sortOrder,
        active: !page.active,
      });
      onToast(
        "success",
        `${page.titleEn} is now ${!page.active ? "published" : "hidden"}.`
      );
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const finalSlug = editing ? editing.id : slugifyTitle(form.slug || form.titleEn);
      await adminApi.upsertStorePage({
        pageId: editing?.id,
        slug: finalSlug,
        titleEn: form.titleEn,
        titleUr: form.titleUr,
        summaryEn: form.summaryEn,
        summaryUr: form.summaryUr,
        bodyEn: form.bodyEn,
        bodyUr: form.bodyUr,
        coverImageUrl: form.coverImageUrl,
        externalUrl: form.externalUrl,
        placement: form.placement,
        showInMenu: form.showInMenu,
        sortOrder: form.sortOrder,
        active: form.active,
      });
      onToast("success", editing ? "Page updated." : "Page created.");
      setModalOpen(false);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">
            Create, edit, publish, hide, or delete store pages (About, Privacy, Terms, FAQ, Developer Guide, or custom pages). Changes sync live to the Android app, Admin Panel, and Developer Portal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSeedDefaults}
            disabled={seeding}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {seeding ? "Adding..." : "Load Default Pages"}
          </button>
          <button
            onClick={openCreate}
            className="px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-sm font-semibold flex items-center gap-2"
          >
            <FilePlus2 className="w-4 h-4" /> New Page
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search pages by title or slug..."
          className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
        <select
          value={placementFilter}
          onChange={(e) =>
            setPlacementFilter(e.target.value as "all_filter" | StorePagePlacement)
          }
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        >
          <option value="all_filter">All placements</option>
          {PLACEMENT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No pages found"
          description="Click 'Load Default Pages' to populate About, Privacy, Terms, and policy pages, or click 'New Page' to create a custom page."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((page) => (
            <div
              key={page.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col"
            >
              {page.coverImageUrl?.startsWith("https://") && (
                <div className="h-32 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <img
                    src={page.coverImageUrl}
                    alt={page.titleEn}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-barq-700 shrink-0" />
                      <h3 className="font-bold truncate">{page.titleEn}</h3>
                    </div>
                    <StatusBadge status={page.active ? "active" : "hidden"} />
                  </div>
                  {page.titleUr && (
                    <p className="text-xs text-slate-500 truncate" dir="rtl">
                      {page.titleUr}
                    </p>
                  )}
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {page.summaryEn || page.bodyEn || "No content added yet."}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500">
                    <span className="font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      /{page.slug}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-barq-800 dark:text-emerald-300 font-semibold capitalize">
                      {page.placement}
                    </span>
                    <span>Order #{page.sortOrder}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => handleToggleActive(page)}
                    className="text-xs font-semibold text-barq-700 dark:text-emerald-400 hover:underline"
                  >
                    {page.active ? "Hide" : "Publish"}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setPreviewPage(page)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Preview"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => openEdit(page)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() =>
                        onConfirm({
                          title: `Delete page "${page.titleEn}"?`,
                          message:
                            "This permanently removes the page from the Android app and both web portals.",
                          confirmLabel: "Delete Page",
                          destructive: true,
                          onConfirm: async () => {
                            await adminApi.deleteStorePage(page.id);
                            onToast("success", "Page deleted.");
                          },
                        })
                      }
                      className="p-2 rounded-lg bg-red-600 hover:bg-red-700 text-white"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? `Edit Page: ${editing.titleEn}` : "Create New Page"}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Title (English) *
              </label>
              <input
                required
                value={form.titleEn}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({
                    ...f,
                    titleEn: val,
                    slug: !editing && !f.slug ? slugifyTitle(val) : f.slug,
                  }));
                }}
                placeholder="e.g. Help & FAQ"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Title (Urdu)
              </label>
              <input
                dir="rtl"
                value={form.titleUr}
                onChange={(e) =>
                  setForm((f) => ({ ...f, titleUr: e.target.value }))
                }
                placeholder="مثلاً مدد اور سوالات"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Page Slug *
              </label>
              <input
                required
                disabled={Boolean(editing)}
                value={form.slug}
                onChange={(e) =>
                  setForm((f) => ({ ...f, slug: slugifyTitle(e.target.value) }))
                }
                placeholder="help-faq"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Placement
              </label>
              <select
                value={form.placement}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    placement: e.target.value as StorePagePlacement,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {PLACEMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Sort Order
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                value={form.sortOrder}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    sortOrder: Number(e.target.value || 0),
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Short Summary (English)
              </label>
              <input
                value={form.summaryEn}
                onChange={(e) =>
                  setForm((f) => ({ ...f, summaryEn: e.target.value }))
                }
                maxLength={300}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Short Summary (Urdu)
              </label>
              <input
                dir="rtl"
                value={form.summaryUr}
                onChange={(e) =>
                  setForm((f) => ({ ...f, summaryUr: e.target.value }))
                }
                maxLength={300}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Page Content (English)
            </label>
            <textarea
              rows={5}
              value={form.bodyEn}
              onChange={(e) =>
                setForm((f) => ({ ...f, bodyEn: e.target.value }))
              }
              maxLength={15000}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Page Content (Urdu)
            </label>
            <textarea
              rows={4}
              dir="rtl"
              value={form.bodyUr}
              onChange={(e) =>
                setForm((f) => ({ ...f, bodyUr: e.target.value }))
              }
              maxLength={15000}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Cover Image (Cloudinary)
              </label>
              <div className="flex items-center gap-2">
                <input
                  value={form.coverImageUrl}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, coverImageUrl: e.target.value }))
                  }
                  placeholder="https://... or upload"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <label className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 text-xs font-semibold">
                  <Upload className="w-4 h-4" />
                  {uploading ? "..." : "Upload"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleUploadCover}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Optional External HTTPS Link
              </label>
              <input
                value={form.externalUrl}
                onChange={(e) =>
                  setForm((f) => ({ ...f, externalUrl: e.target.value }))
                }
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) =>
                  setForm((f) => ({ ...f, active: e.target.checked }))
                }
              />
              Published (visible to users)
            </label>
            <label className="flex items-center gap-2 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.showInMenu}
                onChange={(e) =>
                  setForm((f) => ({ ...f, showInMenu: e.target.checked }))
                }
              />
              Show link in navigation / footer
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-5 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-semibold disabled:opacity-50"
            >
              {saving ? "Saving..." : editing ? "Update Page" : "Create Page"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(previewPage)}
        title={previewPage?.titleEn || "Page Preview"}
        onClose={() => setPreviewPage(null)}
        maxWidth="max-w-xl"
      >
        {previewPage && (
          <div className="space-y-4 text-sm">
            {previewPage.coverImageUrl?.startsWith("https://") && (
              <img
                src={previewPage.coverImageUrl}
                alt={previewPage.titleEn}
                className="w-full h-44 object-cover rounded-xl"
              />
            )}
            {previewPage.summaryEn && (
              <p className="font-medium text-slate-700 dark:text-slate-200">
                {previewPage.summaryEn}
              </p>
            )}
            {previewPage.bodyEn && (
              <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {previewPage.bodyEn}
              </p>
            )}
            {previewPage.titleUr && (
              <div dir="rtl" className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="font-bold text-base">{previewPage.titleUr}</h4>
                {previewPage.bodyUr && (
                  <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {previewPage.bodyUr}
                  </p>
                )}
              </div>
            )}
            {previewPage.externalUrl?.startsWith("https://") && (
              <a
                href={previewPage.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-barq-700 dark:text-emerald-400 font-semibold hover:underline"
              >
                <ExternalLink className="w-4 h-4" />
                {previewPage.externalUrl}
              </a>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
