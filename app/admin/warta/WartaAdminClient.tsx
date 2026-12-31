"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  ExternalLink,
  Upload,
  FileText,
  X,
  Search,
  Loader2,
  BookOpen,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import {
  WARTA_MAX_FILE_BYTES,
  WARTA_WARN_FILE_BYTES,
  formatFileSize,
  formatWartaDateIndo,
  getTodayKeyPontianak,
  type WartaItem,
} from "@/lib/warta-utils";

interface WartaAdminClientProps {
  initialItems: WartaItem[];
}

type FormState = {
  id: string | null;
  title: string;
  editionNumber: string;
  publishedDate: string;
  summary: string;
  pageCount: string;
  pdfUrl: string;
  pdfPath: string;
  fileSize: number | null;
  fileName: string;
  isPublished: boolean;
};

const createEmptyForm = (): FormState => ({
  id: null,
  title: "",
  editionNumber: "",
  publishedDate: getTodayKeyPontianak(),
  summary: "",
  pageCount: "",
  pdfUrl: "",
  pdfPath: "",
  fileSize: null,
  fileName: "",
  isPublished: true,
});

export function WartaAdminClient({ initialItems }: WartaAdminClientProps) {
  const [items, setItems] = useState<WartaItem[]>(initialItems);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(createEmptyForm);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...items].sort((a, b) =>
      b.publishedDate.localeCompare(a.publishedDate)
    );
    if (!q) return sorted;
    return sorted.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        (i.editionNumber ?? "").toLowerCase().includes(q) ||
        formatWartaDateIndo(i.publishedDate).toLowerCase().includes(q)
    );
  }, [items, search]);

  const openCreate = () => {
    setForm(createEmptyForm());
    setModalOpen(true);
  };

  const openEdit = (item: WartaItem) => {
    setForm({
      id: item.id,
      title: item.title,
      editionNumber: item.editionNumber ?? "",
      publishedDate: item.publishedDate,
      summary: item.summary ?? "",
      pageCount: item.pageCount ? String(item.pageCount) : "",
      pdfUrl: item.pdfUrl,
      pdfPath: item.pdfPath ?? "",
      fileSize: item.fileSize,
      fileName: item.pdfPath ? item.pdfPath.split("/").pop() ?? "file.pdf" : "PDF tersimpan",
      isPublished: item.isPublished,
    });
    setModalOpen(true);
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Pilih file berformat PDF (.pdf).");
      return;
    }
    if (file.size > WARTA_MAX_FILE_BYTES) {
      toast.error("Ukuran file maksimal 30 MB.");
      return;
    }

    setUploading(true);
    try {
      const signRes = await fetch("/api/admin/warta/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: "application/pdf",
          size: file.size,
        }),
      });
      const signData = (await signRes.json()) as {
        signedUrl?: string;
        path?: string;
        publicUrl?: string;
        error?: string;
      };

      if (!signRes.ok || !signData.signedUrl || !signData.publicUrl || !signData.path) {
        toast.error(signData.error || "Gagal menyiapkan unggahan PDF.");
        return;
      }

      const putRes = await fetch(signData.signedUrl, {
        method: "PUT",
        headers: {
          "Content-Type": "application/pdf",
          "x-upsert": "false",
          "cache-control": "max-age=31536000",
        },
        body: file,
      });

      if (!putRes.ok) {
        const errText = await putRes.text().catch(() => "");
        let msg = "Gagal mengunggah PDF ke Supabase Storage.";
        try {
          const parsed = JSON.parse(errText) as { message?: string; error?: string };
          if (parsed.message || parsed.error) msg = parsed.message || parsed.error || msg;
        } catch {
          if (errText) msg = errText.slice(0, 160);
        }
        toast.error(msg);
        return;
      }

      setForm((prev) => ({
        ...prev,
        pdfUrl: signData.publicUrl!,
        pdfPath: signData.path!,
        fileSize: file.size,
        fileName: file.name,
      }));

      if (file.size > WARTA_WARN_FILE_BYTES) {
        toast.warning(
          `PDF terunggah (${formatFileSize(file.size)}). Disarankan kompres ke 1–4 MB agar cepat dibuka di HP umat.`
        );
      } else {
        toast.success("PDF berhasil diunggah.");
      }
    } catch {
      toast.error("Terjadi kesalahan koneksi saat mengunggah PDF.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Judul buletin wajib diisi.");
      return;
    }
    if (!form.publishedDate) {
      toast.error("Tanggal terbit wajib diisi.");
      return;
    }
    if (!form.pdfUrl) {
      toast.error("Silakan unggah file PDF buletin terlebih dahulu.");
      return;
    }

    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const parsedPages = Number(form.pageCount);
      const res = await fetch("/api/admin/warta", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: form.id } : {}),
          title: form.title.trim(),
          editionNumber: form.editionNumber.trim() || null,
          publishedDate: form.publishedDate,
          summary: form.summary.trim() || null,
          pageCount:
            Number.isFinite(parsedPages) && parsedPages > 0
              ? Math.round(parsedPages)
              : null,
          pdfUrl: form.pdfUrl,
          pdfPath: form.pdfPath || null,
          fileSize: form.fileSize,
          isPublished: form.isPublished,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        item?: WartaItem | null;
        error?: string;
      };

      if (!res.ok || !data.success || !data.item) {
        toast.error(data.error || "Gagal menyimpan buletin.");
        return;
      }

      if (isEdit) {
        setItems((prev) => prev.map((r) => (r.id === data.item!.id ? data.item! : r)));
        toast.success("Buletin berhasil diperbarui.");
      } else {
        setItems((prev) => [data.item!, ...prev]);
        toast.success("Buletin baru berhasil ditambahkan.");
      }
      setModalOpen(false);
    } catch {
      toast.error("Terjadi kesalahan koneksi saat menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (item: WartaItem) => {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/admin/warta", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          action: "TOGGLE_PUBLISHED",
          isPublished: !item.isPublished,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        item?: WartaItem | null;
        error?: string;
      };
      if (!res.ok || !data.success || !data.item) {
        toast.error(data.error || "Gagal mengubah status tayang.");
        return;
      }
      setItems((prev) => prev.map((r) => (r.id === data.item!.id ? data.item! : r)));
      toast.success(
        data.item.isPublished
          ? "Buletin ditayangkan ke publik."
          : "Buletin diubah ke draf (disembunyikan)."
      );
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: WartaItem) => {
    const ok = window.confirm(`Hapus buletin "${item.title}" beserta file PDF-nya?`);
    if (!ok) return;

    setBusyId(item.id);
    try {
      const res = await fetch(`/api/admin/warta?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.error(data.error || "Gagal menghapus buletin.");
        return;
      }
      setItems((prev) => prev.filter((r) => r.id !== item.id));
      toast.success("Buletin berhasil dihapus.");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setBusyId(null);
    }
  };

  const isLargeFile = Boolean(form.fileSize && form.fileSize > WARTA_WARN_FILE_BYTES);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-[#E8E0D0] shadow-sm p-4 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9C8B7A]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul buletin, edisi, atau tanggal terbit..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#E8E0D0] bg-[#FAF7F2] text-sm text-[#2C1F14] placeholder:text-[#9C8B7A] focus:outline-none focus:border-[#B8960C]"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#B8960C] text-white text-sm font-semibold hover:bg-[#9A7A00] transition-colors shadow-sm cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Tambah Buletin
        </button>
      </div>

      {/* Info Banner */}
      <div className="bg-[#FAF7F2] border border-[#E8E0D0] rounded-xl px-4 py-3 text-[13px] text-[#6B5744] flex items-start gap-2.5">
        <BookOpen className="h-4 w-4 text-[#B8960C] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Unggah file PDF buletin mingguan (maks. 30 MB; sangat disarankan dikompres menjadi <strong>1–4 MB / 150 dpi</strong> agar cepat dibuka di ponsel dan hemat bandwidth Supabase). Pastikan bucket <strong>katedral-media</strong> mengizinkan <code>application/pdf</code>.
        </p>
      </div>

      {/* Tabel */}
      <div className="bg-white rounded-xl border border-[#E8E0D0] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F5F0E8] text-[#6B5744] text-[11px] uppercase tracking-wider border-b border-[#E8E0D0]">
              <tr>
                <th className="px-5 py-3.5 font-bold">Tanggal Terbit</th>
                <th className="px-5 py-3.5 font-bold">Judul / Edisi</th>
                <th className="px-5 py-3.5 font-bold">File PDF</th>
                <th className="px-5 py-3.5 font-bold">Status</th>
                <th className="px-5 py-3.5 font-bold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE8DF]">
              {filtered.map((item) => {
                const sizeLabel = formatFileSize(item.fileSize);
                const rowIsLarge = Boolean(
                  item.fileSize && item.fileSize > WARTA_WARN_FILE_BYTES
                );
                return (
                  <tr key={item.id} className="hover:bg-[#FAF7F2] transition-colors">
                    <td className="px-5 py-4 whitespace-nowrap text-xs font-semibold text-[#8A6D07] uppercase tracking-wider">
                      {formatWartaDateIndo(item.publishedDate, { uppercase: true, shortMonth: true })}
                    </td>
                    <td className="px-5 py-4">
                      <p
                        className="text-lg font-bold text-[#2C1F14] leading-snug lining-nums"
                        style={{ fontFamily: "var(--font-cormorant)" }}
                      >
                        {item.title}
                      </p>
                      {item.editionNumber && (
                        <p className="text-[11px] text-[#9C8B7A] mt-0.5">
                          Edisi #{item.editionNumber}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-[#6B5744] whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <a
                          href={item.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#8A6D07] hover:underline font-medium"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Buka PDF</span>
                        </a>
                        <span
                          className={`text-[11px] ${
                            rowIsLarge ? "text-[#B45309] font-semibold" : "text-[#9C8B7A]"
                          }`}
                        >
                          {[
                            item.pageCount ? `${item.pageCount} hal.` : null,
                            sizeLabel,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      {item.isPublished ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#E8F5E9] text-[#2E7D32] border border-[#C8E6C9]">
                          Tayang
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F5F0E8] text-[#6B5744] border border-[#DDD8D0]">
                          Draf
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {item.isPublished && (
                          <Link
                            href={`/warta/${item.slug}`}
                            target="_blank"
                            className="p-2 rounded-lg border border-[#E8E0D0] text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14] transition-colors"
                            title="Lihat di halaman publik"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Link>
                        )}
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleTogglePublished(item)}
                          className="p-2 rounded-lg border border-[#E8E0D0] text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14] disabled:opacity-50 cursor-pointer"
                          title={item.isPublished ? "Sembunyikan (Draf)" : "Tayangkan"}
                        >
                          {item.isPublished ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => openEdit(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#B8960C] text-[#8A6D07] text-xs font-semibold hover:bg-[#FFF8E1] disabled:opacity-50 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleDelete(item)}
                          className="p-2 rounded-lg border border-[#E5C1C1] text-[#8B3A3A] hover:bg-[#FAEDED] disabled:opacity-50 cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-14 text-center text-[#9C8B7A] text-sm">
                    {search.trim()
                      ? "Tidak ada buletin yang cocok dengan pencarian."
                      : "Belum ada buletin katedral. Klik \"Tambah Buletin\" untuk mengunggah edisi pertama."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah/Edit */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2C1F14]/55 backdrop-blur-sm"
          onClick={() => {
            if (!saving && !uploading) setModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-[#E8E0D0] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#FAF7F2] border-b border-[#E8E0D0] flex items-center justify-between">
              <div>
                <h2
                  className="text-2xl font-bold text-[#2C1F14]"
                  style={{ fontFamily: "var(--font-cormorant)" }}
                >
                  {form.id ? "Edit Buletin Katedral" : "Tambah Buletin Katedral"}
                </h2>
                <p className="text-xs text-[#9C8B7A] mt-0.5">
                  File PDF otomatis tampil dalam mode flipbook &amp; gulir di menu Warta.
                </p>
              </div>
              <button
                type="button"
                disabled={saving || uploading}
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-[#6B5744] hover:bg-[#EDE8DF] cursor-pointer"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    No. Edisi
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.editionNumber}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => {
                        const autoPrefix = "Buletin Mingguan Katedral Santo Yosef #";
                        const shouldAutoTitle =
                          !prev.id &&
                          (!prev.title.trim() ||
                            prev.title.startsWith(autoPrefix) ||
                            prev.title.startsWith("Warta Mingguan Paroki Katedral #"));
                        return {
                          ...prev,
                          editionNumber: val,
                          title:
                            shouldAutoTitle && val.trim()
                              ? `${autoPrefix}${val.trim()}`
                              : prev.title,
                        };
                      });
                    }}
                    placeholder="cth: 341"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Tanggal Terbit <span className="text-[#8B3A3A]">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={form.publishedDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, publishedDate: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                  Judul Buletin <span className="text-[#8B3A3A]">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="cth: Buletin Mingguan Katedral Santo Yosef #341"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                  File PDF Buletin <span className="text-[#8B3A3A]">*</span>
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-[#DDD8D0] hover:border-[#B8960C] rounded-xl p-5 text-center bg-[#FAF7F2] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {uploading ? (
                    <div className="flex flex-col items-center gap-2 text-[#8A6D07]">
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <span className="text-xs font-semibold">Mengunggah PDF ke Supabase...</span>
                    </div>
                  ) : form.pdfUrl ? (
                    <div className="flex flex-col items-center gap-1.5">
                      <FileText className="h-6 w-6 text-[#8A6D07]" />
                      <span className="text-sm font-semibold text-[#2C1F14]">
                        {form.fileName || "PDF sudah terunggah"}
                      </span>
                      <span className="text-xs text-[#6B5744]">
                        {formatFileSize(form.fileSize) || "Klik untuk mengganti file"}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-[#6B5744]">
                      <Upload className="h-6 w-6 text-[#B8960C]" />
                      <span className="text-sm font-semibold text-[#2C1F14]">
                        Klik untuk memilih file PDF
                      </span>
                      <span className="text-xs text-[#9C8B7A]">Maksimal 30 MB · ideal 1–4 MB</span>
                    </div>
                  )}
                </button>

                {isLargeFile && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#F5D08A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#D97706]" />
                    <p className="leading-snug">
                      Ukuran file cukup besar ({formatFileSize(form.fileSize)}). File tetap bisa disimpan, namun disarankan dikompres ke <strong>1–4 MB (150 dpi)</strong> agar cepat dibuka umat melalui jaringan seluler.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Jumlah Hal.
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={form.pageCount}
                    onChange={(e) => setForm((prev) => ({ ...prev, pageCount: e.target.value }))}
                    placeholder="Opsional"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                    Ringkasan Singkat
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={form.summary}
                    onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
                    placeholder="Opsional — topik utama edisi ini"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD8D0] text-sm text-[#2C1F14] focus:outline-none focus:border-[#B8960C]"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E8E0D0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isPublished}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, isPublished: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 accent-[#B8960C]"
                />
                <span className="text-xs text-[#6B5744] leading-relaxed">
                  <strong className="text-[#2C1F14] block">
                    Langsung tayangkan ke halaman publik
                  </strong>
                  Hapus centang untuk menyimpan sebagai draf terlebih dahulu.
                </span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#EDE8DF]">
                <button
                  type="button"
                  disabled={saving || uploading}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#DDD8D0] text-sm font-medium text-[#6B5744] hover:bg-[#FAF7F2] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading || !form.pdfUrl}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#B8960C] text-white text-sm font-semibold hover:bg-[#9A7A00] disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {form.id ? "Simpan Perubahan" : "Simpan Buletin"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
