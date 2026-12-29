import React, { useState } from "react";
import { Edit3, Plus, Trash2, Upload } from "lucide-react";
import type { BannerRecord, CategoryRecord } from "../types";
import { adminApi, uploadAdminAsset } from "../api/adminApi";
import {
  ConfirmDialogState,
  EmptyState,
  Modal,
  StatusBadge,
} from "../components/UiPrimitives";

export function CategoriesView({
  categories,
  onConfirm,
  onToast,
}: {
  categories: CategoryRecord[];
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    nameEn: "",
    nameUr: "",
    iconKey: "apps",
    bannerUrl: "",
    sortOrder: 0,
    active: true,
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      nameEn: "",
      nameUr: "",
      iconKey: "apps",
      bannerUrl: "",
      sortOrder: categories.length,
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (cat: CategoryRecord) => {
    setEditing(cat);
    setForm({
      nameEn: cat.nameEn,
      nameUr: cat.nameUr,
      iconKey: cat.iconKey,
      bannerUrl: cat.bannerUrl || "",
      sortOrder: cat.sortOrder,
      active: cat.active,
    });
    setModalOpen(true);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadAdminAsset("categories", file);
      setForm((f) => ({ ...f, bannerUrl: url }));
      onToast("success", "Category icon uploaded.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertCategory({
        categoryId: editing?.id,
        ...form,
      });
      onToast("success", editing ? "Category updated." : "Category created.");
      setModalOpen(false);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Save failed.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">
          Manage store categories, order, icons, and visibility.
        </p>
        <button
          onClick={openCreate}
          className="px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-sm font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> New Category
        </button>
      </div>

      {categories.length === 0 ? (
        <EmptyState
          title="No categories configured"
          description="Create your first category to organize apps in Barq App Store."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...categories]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((cat) => (
              <div
                key={cat.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-start justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-barq-50 dark:bg-barq-950/60 flex items-center justify-center overflow-hidden shrink-0">
                    {cat.bannerUrl ? (
                      <img
                        src={cat.bannerUrl}
                        alt={cat.nameEn}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-barq-700 uppercase">
                        {cat.iconKey.slice(0, 3)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold truncate">{cat.nameEn}</p>
                    <p className="text-xs text-slate-500 truncate">{cat.nameUr}</p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <StatusBadge status={cat.active ? "active" : "hidden"} />
                      <span className="text-[11px] text-slate-400">
                        Order #{cat.sortOrder}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => openEdit(cat)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Edit"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() =>
                      onConfirm({
                        title: `Delete ${cat.nameEn}?`,
                        message:
                          "Removes this category from the store. Existing apps remain intact.",
                        confirmLabel: "Delete Category",
                        destructive: true,
                        onConfirm: async () => {
                          await adminApi.deleteCategory(cat.id);
                          onToast("success", "Category deleted.");
                        },
                      })
                    }
                    className="p-2 rounded-lg bg-red-600 hover:bg-red-700 text-white"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? "Edit Category" : "Create Category"}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Name (English)
              </label>
              <input
                required
                value={form.nameEn}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nameEn: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Name (Urdu)
              </label>
              <input
                required
                dir="rtl"
                value={form.nameUr}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nameUr: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Icon Key</label>
              <input
                required
                value={form.iconKey}
                onChange={(e) =>
                  setForm((f) => ({ ...f, iconKey: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Sort Order
              </label>
              <input
                type="number"
                min={0}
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

          <div>
            <label className="block text-xs font-semibold mb-1">
              Category Icon Image (PNG / JPG / WebP)
            </label>
            <div className="flex items-center gap-2">
              <input
                value={form.bannerUrl}
                onChange={(e) =>
                  setForm((f) => ({ ...f, bannerUrl: e.target.value }))
                }
                placeholder="https://... or upload below"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <label className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 text-xs font-semibold">
                <Upload className="w-4 h-4" />
                {uploading ? "..." : "Upload"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleUpload}
                />
              </label>
            </div>
          </div>

          <label className="flex items-center gap-2 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) =>
                setForm((f) => ({ ...f, active: e.target.checked }))
              }
            />
            Enabled in Storefront
          </label>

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
              className="px-5 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-semibold"
            >
              Save Category
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function BannersView({
  banners,
  onConfirm,
  onToast,
}: {
  banners: BannerRecord[];
  onConfirm: (state: ConfirmDialogState) => void;
  onToast: (kind: "success" | "error", text: string) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BannerRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    titleEn: "",
    titleUr: "",
    subtitleEn: "",
    subtitleUr: "",
    imageUrl: "",
    artworkKey: "featured",
    destinationType: "none" as "app" | "category" | "url" | "none",
    destinationId: "",
    sortOrder: 0,
    active: true,
    startsAt: "",
    endsAt: "",
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      titleEn: "",
      titleUr: "",
      subtitleEn: "",
      subtitleUr: "",
      imageUrl: "",
      artworkKey: "featured",
      destinationType: "none",
      destinationId: "",
      sortOrder: banners.length,
      active: true,
      startsAt: "",
      endsAt: "",
    });
    setModalOpen(true);
  };

  const openEdit = (b: BannerRecord) => {
    setEditing(b);
    setForm({
      titleEn: b.titleEn,
      titleUr: b.titleUr,
      subtitleEn: b.subtitleEn,
      subtitleUr: b.subtitleUr,
      imageUrl: b.imageUrl || "",
      artworkKey: b.artworkKey,
      destinationType: b.destinationType,
      destinationId: b.destinationId || "",
      sortOrder: b.sortOrder,
      active: b.active,
      startsAt: b.startsAt || "",
      endsAt: b.endsAt || "",
    });
    setModalOpen(true);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadAdminAsset("banners", file);
      setForm((f) => ({ ...f, imageUrl: url }));
      onToast("success", "Banner image uploaded.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.upsertBanner({
        bannerId: editing?.id,
        ...form,
      });
      onToast("success", editing ? "Banner updated." : "Banner created.");
      setModalOpen(false);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Save failed.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">
          Upload, schedule, activate, and link promotional homepage banners.
        </p>
        <button
          onClick={openCreate}
          className="px-4 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white text-sm font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> New Banner
        </button>
      </div>

      {banners.length === 0 ? (
        <EmptyState
          title="No banners configured"
          description="Add featured banners to promote apps, events, or collections."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[...banners]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((b) => (
              <div
                key={b.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="h-36 bg-gradient-to-r from-barq-900 to-barq-700 relative">
                  {b.imageUrl && (
                    <img
                      src={b.imageUrl}
                      alt={b.titleEn}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute top-3 right-3">
                    <StatusBadge status={b.active ? "active" : "hidden"} />
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="font-bold text-base">{b.titleEn}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{b.subtitleEn}</p>
                    {(b.startsAt || b.endsAt) && (
                      <p className="text-[11px] text-barq-700 dark:text-barq-400 mt-2 font-medium">
                        Schedule: {b.startsAt || "Now"} → {b.endsAt || "Ongoing"}
                      </p>
                    )}
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <button
                      onClick={() => openEdit(b)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() =>
                        onConfirm({
                          title: `Delete banner "${b.titleEn}"?`,
                          message:
                            "This permanently removes the promotional banner.",
                          confirmLabel: "Delete Banner",
                          destructive: true,
                          onConfirm: async () => {
                            await adminApi.deleteBanner(b.id);
                            onToast("success", "Banner deleted.");
                          },
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? "Edit Banner" : "Create Banner"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Title (English)
              </label>
              <input
                required
                value={form.titleEn}
                onChange={(e) =>
                  setForm((f) => ({ ...f, titleEn: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Title (Urdu)
              </label>
              <input
                required
                dir="rtl"
                value={form.titleUr}
                onChange={(e) =>
                  setForm((f) => ({ ...f, titleUr: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Subtitle (English)
              </label>
              <input
                value={form.subtitleEn}
                onChange={(e) =>
                  setForm((f) => ({ ...f, subtitleEn: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Subtitle (Urdu)
              </label>
              <input
                dir="rtl"
                value={form.subtitleUr}
                onChange={(e) =>
                  setForm((f) => ({ ...f, subtitleUr: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Banner Image
            </label>
            <div className="flex items-center gap-2">
              <input
                value={form.imageUrl}
                onChange={(e) =>
                  setForm((f) => ({ ...f, imageUrl: e.target.value }))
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
                  onChange={handleUpload}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Destination Type
              </label>
              <select
                value={form.destinationType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    destinationType: e.target.value as
                      | "app"
                      | "category"
                      | "url"
                      | "none",
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="none">None</option>
                <option value="app">App ID</option>
                <option value="category">Category ID</option>
                <option value="url">HTTPS URL</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Destination Target / URL
              </label>
              <input
                value={form.destinationId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, destinationId: e.target.value }))
                }
                placeholder="appId, categoryId, or https://..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Schedule Start
              </label>
              <input
                type="date"
                value={form.startsAt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, startsAt: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Schedule End
              </label>
              <input
                type="date"
                value={form.endsAt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, endsAt: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) =>
                setForm((f) => ({ ...f, active: e.target.checked }))
              }
            />
            Active on Storefront
          </label>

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
              className="px-5 py-2 rounded-xl bg-barq-700 hover:bg-barq-800 text-white font-semibold"
            >
              Save Banner
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
