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
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import {
  WARTA_MAX_FILE_BYTES,
  WARTA_MAX_PAGES,
  WARTA_WARN_WEBP_BYTES,
  WARTA_WATERMARK_TEXT,
  formatFileSize,
  formatWartaDateIndo,
  getTodayKeyPontianak,
  type WartaItem,
} from "@/lib/warta-utils";

const PDF_WORKER_URL = "/pdf.worker.min.mjs";
const SIGN_BATCH_SIZE = 10;
const UPLOAD_CONCURRENCY = 3;

interface WartaAdminClientProps {
  initialItems: WartaItem[];
}

interface MinimalPdfViewport {
  width: number;
  height: number;
}

interface MinimalPdfPage {
  getViewport(params: { scale: number }): MinimalPdfViewport;
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    canvas: HTMLCanvasElement;
    viewport: MinimalPdfViewport;
  }): { promise: Promise<void> };
  cleanup?(): void;
}

interface MinimalPdfDoc {
  numPages: number;
  getPage(num: number): Promise<MinimalPdfPage>;
  destroy?(): void;
}

interface SignedUploadItem {
  pageNum: number;
  path: string;
  signedUrl: string;
  publicUrl: string;
  contentType: string;
}

type ProgressState = {
  current: number;
  total: number;
  stage: "prepare" | "convert" | "upload";
} | null;

type FormState = {
  id: string | null;
  title: string;
  editionNumber: string;
  publishedDate: string;
  summary: string;
  pages: string[];
  pagePaths: string[];
  folderPath: string | null;
  aspectRatio: number;
  originalPdfSize: number | null;
  watermarkApplied: boolean;
  fileSize: number | null;
  fileName: string;
  isLegacyPdf: boolean;
  isPublished: boolean;
};

const createEmptyForm = (): FormState => ({
  id: null,
  title: "",
  editionNumber: "",
  publishedDate: getTodayKeyPontianak(),
  summary: "",
  pages: [],
  pagePaths: [],
  folderPath: null,
  aspectRatio: 0.707,
  originalPdfSize: null,
  watermarkApplied: false,
  fileSize: null,
  fileName: "",
  isLegacyPdf: false,
  isPublished: true,
});

function detectWebpSupport(): boolean {
  try {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    return c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
}

function drawSubtleWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string
) {
  const clean = text.trim();
  if (!clean) return;
  ctx.save();
  const fontSize = Math.max(18, Math.round(width * 0.032));
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.rotate((-30 * Math.PI) / 180);

  const measured = ctx.measureText(clean).width;
  const stepX = Math.max(measured * 1.55, Math.round(width * 0.62));
  const stepY = Math.max(fontSize * 8.5, Math.round(height * 0.24));
  const diag = Math.hypot(width, height);

  ctx.fillStyle = "rgba(44, 31, 20, 0.085)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = Math.max(1, Math.round(fontSize * 0.035));

  let rowIndex = 0;
  for (let y = -diag; y <= diag; y += stepY) {
    const offsetX = rowIndex % 2 === 0 ? 0 : stepX / 2;
    for (let x = -diag; x <= diag; x += stepX) {
      ctx.strokeText(clean, x + offsetX, y);
      ctx.fillText(clean, x + offsetX, y);
    }
    rowIndex++;
  }
  ctx.restore();
}

export function WartaAdminClient({ initialItems }: WartaAdminClientProps) {
  const [items, setItems] = useState<WartaItem[]>(initialItems);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(createEmptyForm);
  const [useWatermark, setUseWatermark] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<ProgressState>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tempFolderRef = useRef<string | null>(null);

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

  const cleanupTempFolder = async () => {
    const folder = tempFolderRef.current;
    tempFolderRef.current = null;
    if (!folder) return;
    await fetch(
      `/api/admin/warta/upload?folderPath=${encodeURIComponent(folder)}`,
      { method: "DELETE" }
    ).catch(() => null);
  };

  const closeModal = () => {
    if (saving || processing) return;
    setModalOpen(false);
    void cleanupTempFolder();
  };

  const openCreate = () => {
    tempFolderRef.current = null;
    setUseWatermark(true);
    setProgress(null);
    setForm(createEmptyForm());
    setModalOpen(true);
  };

  const openEdit = (item: WartaItem) => {
    tempFolderRef.current = null;
    setUseWatermark(item.isLegacyPdf ? true : item.watermarkApplied);
    setProgress(null);
    setForm({
      id: item.id,
      title: item.title,
      editionNumber: item.editionNumber ?? "",
      publishedDate: item.publishedDate,
      summary: item.summary ?? "",
      pages: item.pages,
      pagePaths: item.pagePaths,
      folderPath: item.folderPath,
      aspectRatio: item.aspectRatio,
      originalPdfSize: item.originalPdfSize,
      watermarkApplied: item.watermarkApplied,
      fileSize: item.fileSize,
      fileName:
        item.pages.length > 0
          ? `${item.pages.length} halaman WebP tersimpan`
          : "PDF format lama",
      isLegacyPdf: item.isLegacyPdf,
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
      toast.error("Ukuran file PDF maksimal 30 MB.");
      return;
    }

    setProcessing(true);
    setProgress({ current: 0, total: 1, stage: "prepare" });

    let pdfDoc: MinimalPdfDoc | null = null;
    await cleanupTempFolder();

    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;

      const bytes = await file.arrayBuffer();
      const rawDoc = await pdfjs.getDocument({
        data: new Uint8Array(bytes),
      }).promise;
      pdfDoc = rawDoc as unknown as MinimalPdfDoc;

      const numPages = pdfDoc.numPages;
      if (!numPages || numPages < 1) {
        throw new Error("Dokumen PDF tidak memiliki halaman.");
      }
      if (numPages > WARTA_MAX_PAGES) {
        throw new Error(`Jumlah halaman maksimal ${WARTA_MAX_PAGES} halaman per edisi.`);
      }

      const contentType = detectWebpSupport() ? "image/webp" : "image/jpeg";
      const quality = contentType === "image/webp" ? 0.8 : 0.82;

      // Minta signed upload URL per batch 10 halaman (aman di batas subrequest Workers)
      const uploadsMap = new Map<number, SignedUploadItem>();
      let folderId = "";
      let folderPath = "";

      for (let start = 1; start <= numPages; start += SIGN_BATCH_SIZE) {
        const pageNumbers: number[] = [];
        for (let p = start; p < start + SIGN_BATCH_SIZE && p <= numPages; p++) {
          pageNumbers.push(p);
        }

        const signRes = await fetch("/api/admin/warta/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(folderId ? { folderId } : {}),
            pageNumbers,
            contentType,
          }),
        });
        const signData = (await signRes.json()) as {
          folderId?: string;
          folderPath?: string;
          uploads?: SignedUploadItem[];
          error?: string;
        };

        if (
          !signRes.ok ||
          !signData.folderId ||
          !signData.folderPath ||
          !Array.isArray(signData.uploads)
        ) {
          throw new Error(signData.error || "Gagal menyiapkan tautan unggah halaman.");
        }

        folderId = signData.folderId;
        folderPath = signData.folderPath;
        tempFolderRef.current = folderPath;

        for (const item of signData.uploads) {
          uploadsMap.set(item.pageNum, item);
        }
      }

      const pageUrls: string[] = new Array(numPages);
      const pagePaths: string[] = new Array(numPages);
      const errorBox: { error: Error | null } = { error: null };
      const inFlight = new Set<Promise<void>>();
      let totalOutputBytes = 0;
      let aspectRatio = 0.707;
      let completedUploads = 0;

      const runUpload = async (
        target: SignedUploadItem,
        blob: Blob,
        pageNum: number
      ): Promise<void> => {
        try {
          const putRes = await fetch(target.signedUrl, {
            method: "PUT",
            headers: {
              "Content-Type": target.contentType,
              "x-upsert": "false",
              "cache-control": "max-age=31536000",
            },
            body: blob,
          });
          if (!putRes.ok) {
            const errText = await putRes.text().catch(() => "");
            throw new Error(
              `Gagal mengunggah halaman ${pageNum}${errText ? `: ${errText.slice(0, 120)}` : ""}`
            );
          }
          pageUrls[pageNum - 1] = target.publicUrl;
          pagePaths[pageNum - 1] = target.path;
          completedUploads++;
          setProgress({
            current: completedUploads,
            total: numPages,
            stage: "upload",
          });
        } catch (err) {
          if (!errorBox.error) {
            errorBox.error =
              err instanceof Error ? err : new Error(`Gagal mengunggah halaman ${pageNum}.`);
          }
        }
      };

      const applyWatermarkNow = useWatermark;

      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        if (errorBox.error) break;
        setProgress({
          current: pageNum,
          total: numPages,
          stage: "convert",
        });

        const page = await pdfDoc.getPage(pageNum);
        const baseVp = page.getViewport({ scale: 1 });
        if (pageNum === 1 && baseVp.height > 0) {
          aspectRatio = Number((baseVp.width / baseVp.height).toFixed(4));
        }

        const desiredW = Math.min(1360, Math.max(1150, Math.round(baseVp.width * 2.2)));
        const scale = Math.min(
          3,
          desiredW / baseVp.width,
          1850 / Math.max(baseVp.width, baseVp.height)
        );
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          page.cleanup?.();
          throw new Error("Browser gagal membuat kanvas konversi.");
        }

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: ctx,
          canvas,
          viewport,
        }).promise;

        if (applyWatermarkNow) {
          drawSubtleWatermark(ctx, canvas.width, canvas.height, WARTA_WATERMARK_TEXT);
        }

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), contentType, quality)
        );

        page.cleanup?.();
        canvas.width = 0;
        canvas.height = 0;

        if (!blob) {
          throw new Error(`Gagal mengubah halaman ${pageNum} menjadi gambar.`);
        }

        totalOutputBytes += blob.size;

        const target = uploadsMap.get(pageNum);
        if (!target) {
          throw new Error(`Tautan unggah halaman ${pageNum} tidak tersedia.`);
        }

        const uploadPromise = runUpload(target, blob, pageNum);
        inFlight.add(uploadPromise);
        void uploadPromise.finally(() => {
          inFlight.delete(uploadPromise);
        });

        if (inFlight.size >= UPLOAD_CONCURRENCY) {
          await Promise.race(inFlight);
        }
      }

      await Promise.all(inFlight);

      if (errorBox.error) {
        throw errorBox.error;
      }

      setForm((prev) => ({
        ...prev,
        pages: pageUrls,
        pagePaths,
        folderPath,
        aspectRatio,
        originalPdfSize: file.size,
        watermarkApplied: applyWatermarkNow,
        fileSize: totalOutputBytes,
        fileName: `${numPages} hal. ${contentType === "image/webp" ? "WebP" : "JPEG"}`,
        isLegacyPdf: false,
      }));

      const origLabel = formatFileSize(file.size) ?? "";
      const outLabel = formatFileSize(totalOutputBytes) ?? "";
      const pct =
        file.size > totalOutputBytes
          ? ` (hemat ${Math.round((1 - totalOutputBytes / file.size) * 100)}%)`
          : "";

      if (totalOutputBytes > WARTA_WARN_WEBP_BYTES) {
        toast.warning(
          `Selesai: ${numPages} hal. (${origLabel} → ${outLabel})${pct}. Ukuran masih agak besar.`
        );
      } else {
        toast.success(
          `Konversi selesai: ${numPages} hal. (${origLabel} → ${outLabel})${pct}.`
        );
      }
    } catch (err) {
      await cleanupTempFolder();
      console.error("Konversi/unggah buletin gagal:", err);
      toast.error(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses PDF buletin."
      );
    } finally {
      pdfDoc?.destroy?.();
      setProcessing(false);
      setProgress(null);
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
    if (form.pages.length === 0 && !form.isLegacyPdf) {
      toast.error("Silakan unggah file PDF buletin terlebih dahulu.");
      return;
    }

    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch("/api/admin/warta", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: form.id } : {}),
          title: form.title.trim(),
          editionNumber: form.editionNumber.trim() || null,
          publishedDate: form.publishedDate,
          summary: form.summary.trim() || null,
          pages: form.pages,
          pagePaths: form.pagePaths,
          folderPath: form.folderPath,
          aspectRatio: form.aspectRatio,
          originalPdfSize: form.originalPdfSize,
          watermarkApplied: form.watermarkApplied,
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

      // Folder baru sudah resmi tersimpan — jangan dihapus saat modal ditutup
      tempFolderRef.current = null;

      if (isEdit) {
        setItems((prev) => prev.map((r) => (r.id === data.item!.id ? data.item! : r)));
        toast.success("Buletin berhasil diperbarui.");
      } else {
        setItems((prev) => [data.item!, ...prev]);
        toast.success("Buletin baru berhasil disimpan.");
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
    const ok = window.confirm(
      `Hapus buletin "${item.title}" beserta seluruh halaman gambarnya?`
    );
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

  const savedPct =
    form.originalPdfSize && form.fileSize && form.originalPdfSize > form.fileSize
      ? Math.round((1 - form.fileSize / form.originalPdfSize) * 100)
      : null;

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.current / progress.total) * 100))
      : 0;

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
          File PDF (maks. 30 MB / {WARTA_MAX_PAGES} hal.) otomatis diubah menjadi <strong>gambar WebP ringan per halaman</strong> dengan watermark tipis di browser Anda. <strong>File PDF asli tidak diunggah ke server publik</strong> sehingga umat hanya bisa membacanya langsung di website.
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
                <th className="px-5 py-3.5 font-bold">Format &amp; Ukuran</th>
                <th className="px-5 py-3.5 font-bold">Status</th>
                <th className="px-5 py-3.5 font-bold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE8DF]">
              {filtered.map((item) => {
                const sizeLabel = formatFileSize(item.fileSize);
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
                      {item.isLegacyPdf ? (
                        <div className="flex flex-col gap-1">
                          <span className="inline-flex w-fit items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#F5D08A]">
                            <AlertTriangle className="h-3 w-3" /> Format Lama (PDF)
                          </span>
                          <span className="text-[11px] text-[#9C8B7A]">
                            Edit &amp; unggah ulang PDF
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#2C1F14]">
                              <FileText className="h-3.5 w-3.5 text-[#B8960C]" />
                              {item.pageCount ?? item.pages.length} hal. WebP
                            </span>
                            {item.watermarkApplied && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FAF7F2] border border-[#E8E0D0] text-[10px] font-semibold text-[#8A6D07]"
                                title={`Watermark: ${WARTA_WATERMARK_TEXT}`}
                              >
                                <ShieldCheck className="h-2.5 w-2.5" /> WM
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[#9C8B7A]">
                            {sizeLabel || "—"}
                            {item.originalPdfSize && item.fileSize && item.originalPdfSize > item.fileSize
                              ? ` (dari ${formatFileSize(item.originalPdfSize)})`
                              : ""}
                          </span>
                        </div>
                      )}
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
                        {item.isPublished && !item.isLegacyPdf && (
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
          onClick={closeModal}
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
                  PDF dikonversi ke WebP per halaman · Tanpa tombol unduh di situs publik.
                </p>
              </div>
              <button
                type="button"
                disabled={saving || processing}
                onClick={closeModal}
                className="p-2 rounded-lg text-[#6B5744] hover:bg-[#EDE8DF] cursor-pointer disabled:opacity-40"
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

              {/* Opsi Watermark Tipis */}
              <label className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF7F2] border border-[#E8E0D0] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={processing}
                  checked={useWatermark}
                  onChange={(e) => setUseWatermark(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#B8960C]"
                />
                <span className="text-xs text-[#6B5744] leading-relaxed">
                  <strong className="text-[#2C1F14] flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#B8960C]" />
                    Tambahkan watermark tipis otomatis
                  </strong>
                  Mencetak teks transparan &ldquo;{WARTA_WATERMARK_TEXT}&rdquo; diagonal di setiap halaman saat PDF dikonversi.
                </span>
              </label>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6B5744] mb-1.5">
                  Pilih File PDF Sumber <span className="text-[#8B3A3A]">*</span>
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-[#DDD8D0] hover:border-[#B8960C] rounded-xl p-5 text-center bg-[#FAF7F2] transition-colors cursor-pointer disabled:opacity-80 disabled:cursor-wait"
                >
                  {processing ? (
                    <div className="flex flex-col items-center gap-2.5 text-[#8A6D07]">
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <span className="text-xs font-semibold">
                        {progress?.stage === "prepare" && "Membaca dokumen PDF..."}
                        {progress?.stage === "convert" &&
                          `Mengonversi halaman ${progress.current} / ${progress.total} ke WebP...`}
                        {progress?.stage === "upload" &&
                          `Mengunggah halaman ${progress.current} / ${progress.total} (${progressPct}%)...`}
                      </span>
                      <div className="w-full max-w-xs h-2 rounded-full bg-[#E8E0D0] overflow-hidden">
                        <div
                          className="h-full bg-[#B8960C] transition-all duration-200"
                          style={{ width: `${progress?.stage === "prepare" ? 5 : progressPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] text-[#9C8B7A]">
                        Jangan tutup jendela ini sampai selesai.
                      </span>
                    </div>
                  ) : form.pages.length > 0 ? (
                    <div className="flex flex-col items-center gap-1.5">
                      <CheckCircle2 className="h-6 w-6 text-[#2E7D32]" />
                      <span className="text-sm font-semibold text-[#2C1F14]">
                        {form.fileName || `${form.pages.length} halaman WebP siap`}
                      </span>
                      <span className="text-xs text-[#6B5744]">
                        {[
                          formatFileSize(form.fileSize),
                          savedPct !== null ? `hemat ${savedPct}% dari PDF` : null,
                          form.watermarkApplied ? "berwatermark" : "tanpa watermark",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      <span className="text-[11px] text-[#8A6D07] underline mt-0.5">
                        Klik untuk mengganti dengan PDF lain
                      </span>
                    </div>
                  ) : form.isLegacyPdf ? (
                    <div className="flex flex-col items-center gap-1.5 text-[#92400E]">
                      <AlertTriangle className="h-6 w-6 text-[#D97706]" />
                      <span className="text-sm font-semibold">
                        Edisi ini masih format PDF lama
                      </span>
                      <span className="text-xs text-[#6B5744]">
                        Klik di sini untuk memilih PDF lalu mengonversinya ke WebP.
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-[#6B5744]">
                      <Upload className="h-6 w-6 text-[#B8960C]" />
                      <span className="text-sm font-semibold text-[#2C1F14]">
                        Klik untuk memilih file PDF
                      </span>
                      <span className="text-xs text-[#9C8B7A]">
                        Maks. 30 MB / {WARTA_MAX_PAGES} hal. · Otomatis jadi WebP ringan
                      </span>
                    </div>
                  )}
                </button>

                {form.pages.length > 0 && form.fileSize && form.fileSize > WARTA_WARN_WEBP_BYTES && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#F5D08A] bg-[#FFFBEB] px-3 py-2 text-[12px] text-[#92400E]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#D97706]" />
                    <p className="leading-snug">
                      Total halaman WebP cukup besar ({formatFileSize(form.fileSize)}). Tetap bisa disimpan, namun pastikan jumlah halaman tidak berlebihan agar cepat dibuka di HP.
                    </p>
                  </div>
                )}
              </div>

              <div>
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
                  disabled={saving || processing}
                  onClick={closeModal}
                  className="px-4 py-2 rounded-lg border border-[#DDD8D0] text-sm font-medium text-[#6B5744] hover:bg-[#FAF7F2] cursor-pointer disabled:opacity-40"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || processing || (form.pages.length === 0 && !form.isLegacyPdf)}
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
