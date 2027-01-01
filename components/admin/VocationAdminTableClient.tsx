"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { VocationItem } from "@/lib/panggilan-utils";

export function VocationAdminTableClient({
  initialItems,
}: {
  initialItems: VocationItem[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<VocationItem[]>(initialItems);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("SEMUA");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VocationItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const categories = useMemo(() => {
    const s = new Set<string>();
    for (const item of items) {
      if (item.category) s.add(item.category);
    }
    return Array.from(s);
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== "SEMUA" && (item.category || "") !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.category || "").toLowerCase().includes(q) ||
        (item.contact.name || "").toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter]);

  const handleTogglePublish = async (item: VocationItem) => {
    setTogglingId(item.id);
    try {
      const res = await fetch("/api/admin/panggilan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          title: item.title,
          category: item.category || "",
          summary: item.summary || "",
          displayOrder: item.displayOrder,
          imageUrl: item.imageUrl || "",
          imageCaption: item.imageCaption || "",
          author: item.author || "",
          html: item.html,
          images: item.images,
          contact: item.contact,
          isPublished: !item.isPublished,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengubah status.");

      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id ? { ...x, isPublished: !item.isPublished } : x
        )
      );
      toast.success(
        !item.isPublished
          ? "Entri kini tayang di Portal Panggilan."
          : "Entri diubah ke Draf."
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memperbarui status.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/admin/panggilan?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus entri.");

      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      toast.success(`"${deleteTarget.title}" berhasil dihapus.`);
      setDeleteTarget(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus entri.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Bar pencarian & filter */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#DDD8D0] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9C8B7A]"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama ordo, biara, atau narahubung..."
            className="h-10 w-full rounded-lg border border-[#DDD8D0] bg-[#FAF7F2] pl-9 pr-3 text-sm text-[#2C1F14] outline-none focus:border-[#B8960C] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#DDD8D0] bg-[#FAF7F2] px-3 text-sm text-[#4A3728] outline-none focus:border-[#B8960C]"
          >
            <option value="SEMUA">Semua Kategori</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabel */}
      <div className="overflow-hidden rounded-xl border border-[#DDD8D0] bg-white shadow-sm">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F0E8] text-[#B8960C]">
              <Compass size={22} />
            </div>
            <p className="text-sm font-semibold text-[#3D2B1F]">
              {items.length === 0
                ? "Belum ada entri Portal Panggilan."
                : "Tidak ada entri yang cocok dengan filter."}
            </p>
            <p className="mt-1 text-xs text-[#9C8B7A]">
              {items.length === 0
                ? "Klik tombol \"Tambah Ordo / Biara\" di atas untuk mulai mengisi."
                : "Coba ubah kata kunci atau pilih Semua Kategori."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E8E0D0] bg-[#FAF7F2] text-[11px] font-bold uppercase tracking-wider text-[#6B5744]">
                  <th className="px-4 py-3 text-center w-16">Urut</th>
                  <th className="px-4 py-3">Ordo / Biara</th>
                  <th className="px-4 py-3">Kontak</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE8DC]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF7F2]/60 transition-colors">
                    <td className="px-4 py-3 text-center font-mono text-xs font-bold text-[#6B5744]">
                      #{item.displayOrder}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-16 flex-shrink-0 overflow-hidden rounded-lg border border-[#E8E0D0] bg-[#2C1F14]">
                          {item.imageUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              className="h-full w-full object-cover object-top"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#D4AF37]">
                              <Compass size={16} />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[#2C1F14] truncate max-w-[260px]">
                            {item.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {item.category ? (
                              <span className="rounded-full bg-[#FDF3D0] px-2 py-0.5 text-[10px] font-bold text-[#8A6D08]">
                                {item.category}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#A89880]">Tanpa kategori</span>
                            )}
                            {item.images.length > 0 && (
                              <span className="text-[10px] text-[#9C8B7A]">
                                · {item.images.length} foto galeri
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B5744]">
                      {item.contact.name || item.contact.whatsapp || item.contact.phone || item.contact.email ? (
                        <div>
                          {item.contact.name && (
                            <p className="font-semibold text-[#3D2B1F]">{item.contact.name}</p>
                          )}
                          <p className="text-[#9C8B7A]">
                            {item.contact.whatsapp || item.contact.phone || item.contact.email}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[#B8ADA0]">Belum diisi</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={togglingId === item.id}
                        onClick={() => handleTogglePublish(item)}
                        title="Klik untuk ubah Tayang / Draf"
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-60 ${
                          item.isPublished
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                            : "bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
                        }`}
                      >
                        {togglingId === item.id ? (
                          <Loader2 size={11} className="animate-spin" />
                        ) : item.isPublished ? (
                          <Eye size={11} />
                        ) : (
                          <EyeOff size={11} />
                        )}
                        {item.isPublished ? "Tayang" : "Draf"}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {item.isPublished && (
                          <Link
                            prefetch={false}
                            href={`/panggilan/${item.slug}`}
                            target="_blank"
                            title="Lihat halaman publik"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E8E0D0] text-[#6B5744] hover:border-[#B8960C] hover:text-[#B8960C] transition-colors"
                          >
                            <ExternalLink size={14} />
                          </Link>
                        )}
                        <Link
                          prefetch={false}
                          href={`/admin/panggilan/${item.id}`}
                          title="Edit"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E8E0D0] text-[#6B5744] hover:border-[#B8960C] hover:bg-[#FDF3D0] hover:text-[#B8960C] transition-colors"
                        >
                          <Pencil size={14} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          title="Hapus"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E8E0D0] text-[#9C8B7A] hover:border-red-300 hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal konfirmasi hapus */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#E8E0D0]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="absolute right-4 top-4 rounded-full p-1 text-[#9C8B7A] hover:bg-[#F5F0E8] hover:text-[#2C1F14]"
            >
              <X size={16} />
            </button>
            <h3
              className="text-2xl font-bold text-[#2C1F14]"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              Hapus Entri Panggilan?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#6B5744]">
              Entri <strong className="text-[#2C1F14]">{deleteTarget.title}</strong> beserta foto sampul dan galeri yang tersimpan akan dihapus permanen.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="cursor-pointer rounded-lg border border-[#DDD8D0] px-4 py-2 text-xs font-bold text-[#6B5744] hover:bg-[#FAF7F2]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
