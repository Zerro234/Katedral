"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import Cropper from "react-easy-crop";
import type { Area } from "react-easy-crop";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Images,
  Loader2,
  Phone,
  Save,
  Trash2,
  X,
} from "lucide-react";
import ImageUpload from "@/components/admin/ImageUpload";
import getCroppedImg from "@/lib/cropImage";
import { compressImageToWebP } from "@/lib/compress-image";
import {
  VOCATION_CATEGORIES,
  VOCATION_STARTER_HTML,
  type VocationItem,
} from "@/lib/panggilan-utils";
import "react-quill-new/dist/quill.snow.css";

const ReactQuill = dynamic(
  async () => {
    const { default: RQ } = await import("react-quill-new");
    return function EditorWrapper({ forwardedRef, ...props }: any) {
      return <RQ ref={forwardedRef} {...props} />;
    };
  },
  { ssr: false }
);

const QUILL_FORMATS = [
  "header",
  "bold",
  "italic",
  "underline",
  "list",
  "align",
  "link",
  "image",
  "blockquote",
];

interface VocationFormClientProps {
  mode: "create" | "edit";
  initialData?: VocationItem;
}

export function VocationFormClient({
  mode,
  initialData,
}: VocationFormClientProps) {
  const router = useRouter();
  const quillRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(initialData?.title ?? "");
  const [category, setCategory] = useState(initialData?.category ?? "");
  const [summary, setSummary] = useState(initialData?.summary ?? "");
  const [displayOrder, setDisplayOrder] = useState<string>(
    String(initialData?.displayOrder ?? 10)
  );
  const [isPublished, setIsPublished] = useState(
    initialData ? initialData.isPublished : true
  );
  const [imageUrl, setImageUrl] = useState(initialData?.imageUrl ?? "");
  const [imageCaption, setImageCaption] = useState(
    initialData?.imageCaption ?? ""
  );
  const [author, setAuthor] = useState(
    initialData?.author ?? "Tim Panggilan Paroki"
  );
  const [html, setHtml] = useState(
    mode === "edit" ? (initialData?.html ?? "") : VOCATION_STARTER_HTML
  );
  const [galleryImages, setGalleryImages] = useState<string[]>(
    initialData?.images ?? []
  );

  // Blok Kontak Terstruktur
  const [contactName, setContactName] = useState(initialData?.contact.name ?? "");
  const [contactRole, setContactRole] = useState(initialData?.contact.role ?? "");
  const [contactWhatsapp, setContactWhatsapp] = useState(
    initialData?.contact.whatsapp ?? ""
  );
  const [contactPhone, setContactPhone] = useState(initialData?.contact.phone ?? "");
  const [contactEmail, setContactEmail] = useState(initialData?.contact.email ?? "");
  const [contactAddress, setContactAddress] = useState(
    initialData?.contact.address ?? ""
  );
  const [contactWebsite, setContactWebsite] = useState(
    initialData?.contact.website ?? ""
  );
  const [contactWebsiteLabel, setContactWebsiteLabel] = useState(
    initialData?.contact.websiteLabel ?? ""
  );

  // Status UI
  const [saving, setSaving] = useState(false);
  const [quillUploading, setQuillUploading] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [maxModalMsg, setMaxModalMsg] = useState("");

  // Drag & drop sorting galeri
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  // Cropper galeri
  const [cropperOpen, setCropperOpen] = useState(false);
  const [cropTargetIdx, setCropTargetIdx] = useState<number | null>(null);
  const [cropImageSrc, setCropImageSrc] = useState("");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [cropAspectRatio, setCropAspectRatio] = useState<number | undefined>(
    undefined
  );
  const [originalAspect, setOriginalAspect] = useState<number | undefined>(
    undefined
  );
  const [cropping, setCropping] = useState(false);

  const uploadFile = async (file: File): Promise<string> => {
    const compressedFile = await compressImageToWebP(file, {
      maxDimension: 1280,
      quality: 0.8,
    });
    const formData = new FormData();
    formData.append("file", compressedFile);
    const res = await fetch("/api/admin/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upload gagal");
    return data.url;
  };

  const insertImageToEditor = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("File bukan gambar.");
      return;
    }
    const maxInputSize =
      file.type === "image/gif" ? 5 * 1024 * 1024 : 20 * 1024 * 1024;
    if (file.size > maxInputSize) {
      toast.error(
        file.type === "image/gif"
          ? "Ukuran GIF maksimal 5MB."
          : "Ukuran gambar maksimal 20MB sebelum kompresi."
      );
      return;
    }

    setQuillUploading(true);
    const loadingToast = toast.loading("Mengunggah gambar ke dalam profil...");
    try {
      const url = await uploadFile(file);
      const quill = quillRef.current?.getEditor();
      if (quill) {
        const range = quill.getSelection(true);
        const index = range ? range.index : Math.max(0, quill.getLength() - 1);
        quill.insertEmbed(index, "image", url);
        quill.setSelection(index + 1);
      }
      toast.success("Gambar berhasil disisipkan", { id: loadingToast });
    } catch {
      toast.error("Gagal mengunggah gambar", { id: loadingToast });
    } finally {
      setQuillUploading(false);
    }
  };

  const imageHandler = () => {
    const input = document.createElement("input");
    input.setAttribute("type", "file");
    input.setAttribute("accept", "image/jpeg,image/png,image/webp,image/gif");
    input.click();
    input.onchange = async () => {
      const file = input.files ? input.files[0] : null;
      if (!file) return;
      await insertImageToEditor(file);
    };
  };

  const handleEditorPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find((item) => item.type.startsWith("image/"));
    let file = imageItem?.getAsFile() || null;

    if (!file && e.clipboardData?.files?.length) {
      file =
        Array.from(e.clipboardData.files).find((f) =>
          f.type.startsWith("image/")
        ) || null;
    }
    if (!file) return;
    e.preventDefault();
    e.stopPropagation();
    await insertImageToEditor(file);
  };

  const handleEditorDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer?.files || []).filter((f) =>
      f.type.startsWith("image/")
    );
    if (files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    for (const file of files) {
      await insertImageToEditor(file);
    }
  };

  const quillModules = useMemo(
    () => ({
      toolbar: {
        container: [
          [{ header: [2, 3, false] }],
          ["bold", "italic", "underline"],
          [{ list: "ordered" }, { list: "bullet" }],
          [{ align: [] }],
          ["blockquote", "link", "image"],
          ["clean"],
        ],
        handlers: {
          image: imageHandler,
        },
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const processGalleryFiles = async (files: FileList) => {
    const validFiles = Array.from(files).filter((file) => {
      if (!file.type.startsWith("image/")) {
        toast.error(`File ${file.name} bukan gambar.`);
        return false;
      }
      const maxSize =
        file.type === "image/gif" ? 5 * 1024 * 1024 : 20 * 1024 * 1024;
      if (file.size > maxSize) {
        toast.error(`File ${file.name} terlalu besar.`);
        return false;
      }
      return true;
    });

    if (validFiles.length === 0) return;
    const remaining = 10 - galleryImages.length;
    if (remaining <= 0) {
      setMaxModalMsg("Maksimal 10 foto dokumentasi. Hapus beberapa foto terlebih dahulu.");
      return;
    }
    if (validFiles.length > remaining) {
      setMaxModalMsg(
        `Maksimal 10 foto. Hanya ${remaining} foto pertama yang akan diunggah.`
      );
    }

    const batch = validFiles.slice(0, remaining);
    setUploadingCount((prev) => prev + batch.length);
    for (const file of batch) {
      try {
        const url = await uploadFile(file);
        setGalleryImages((prev) => [...prev, url]);
      } catch (err) {
        toast.error(
          `Gagal mengunggah ${file.name}: ${
            err instanceof Error ? err.message : "Error"
          }`
        );
      } finally {
        setUploadingCount((prev) => Math.max(0, prev - 1));
      }
    }
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setGalleryImages((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleGalleryDropSort = (targetIdx: number) => {
    setDragOverIdx(null);
    if (draggedIdx === null || draggedIdx === targetIdx) return;
    setGalleryImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(draggedIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setDraggedIdx(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      const msg = "Nama ordo / biara / komunitas wajib diisi.";
      setError(msg);
      toast.error(msg);
      return;
    }

    if (/data:image\//i.test(html)) {
      const msg =
        "Ditemukan gambar tempelan base64 di editor. Hapus lalu unggah ulang lewat tombol gambar agar website tetap ringan.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const numericOrder = Math.max(0, Math.min(9999, parseInt(displayOrder, 10) || 0));

    setSaving(true);
    try {
      const payload = {
        ...(mode === "edit" && initialData ? { id: initialData.id } : {}),
        title: trimmedTitle,
        category: category.trim(),
        summary: summary.trim(),
        displayOrder: numericOrder,
        isPublished,
        imageUrl: imageUrl.trim(),
        imageCaption: imageCaption.trim(),
        author: author.trim() || "Tim Panggilan Paroki",
        html,
        images: galleryImages,
        contact: {
          name: contactName.trim(),
          role: contactRole.trim(),
          whatsapp: contactWhatsapp.trim(),
          phone: contactPhone.trim(),
          email: contactEmail.trim(),
          address: contactAddress.trim(),
          website: contactWebsite.trim(),
          websiteLabel: contactWebsiteLabel.trim(),
        },
      };

      const res = await fetch("/api/admin/panggilan", {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan data.");

      toast.success(
        mode === "create"
          ? "Entri Portal Panggilan berhasil ditambahkan."
          : "Perubahan Portal Panggilan berhasil disimpan."
      );
      router.push("/admin/panggilan");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        <Link
          href="/admin/panggilan"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD8D0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#6B6560] hover:bg-[#FAF7F2] transition-colors"
        >
          <ArrowLeft size={14} /> Kembali
        </Link>
        <h1
          className="text-2xl md:text-3xl font-bold text-[#2C1F14]"
          style={{ fontFamily: "var(--font-cormorant)" }}
        >
          {mode === "create"
            ? "Tambah Ordo / Biara Baru"
            : `Edit: ${initialData?.title ?? "Portal Panggilan"}`}
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-8 rounded-2xl border border-[#DDD8D0] bg-white p-6 md:p-8 shadow-sm"
      >
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        {/* ── Bagian 1: Identitas & Sampul Kartu ── */}
        <section className="space-y-5">
          <div className="border-b border-[#EFE8DC] pb-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-[#B8960C]">
              1. Identitas &amp; Foto Sampul Kartu
            </h2>
            <p className="mt-1 text-xs text-[#9C8B7A]">
              Informasi ini tampil pada kartu di halaman utama Portal Panggilan.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            <div className="md:col-span-9">
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Nama Ordo / Biara / Komunitas <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="cth: Seminari Tinggi St. Yosef, Suster SFIC, Ordo Kapusin (OFMCap)"
                className="h-11 w-full rounded-md border border-[#DDD8D0] px-4 text-sm text-[#2C1F14] outline-none focus:border-[#B8960C] focus:ring-1 focus:ring-[#B8960C]"
              />
            </div>

            <div className="md:col-span-3">
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Urutan Tampil
              </label>
              <input
                type="number"
                min={0}
                max={9999}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="h-11 w-full rounded-md border border-[#DDD8D0] px-4 text-sm text-[#2C1F14] outline-none focus:border-[#B8960C] focus:ring-1 focus:ring-[#B8960C]"
              />
              <p className="mt-1 text-[11px] text-[#A89880]">Kecil tampil lebih awal.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Kategori <span className="font-normal text-[#A89880]">(Opsional)</span>
              </label>
              <input
                list="vocation-category-list"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Pilih atau ketik kategori..."
                className="h-11 w-full rounded-md border border-[#DDD8D0] px-4 text-sm text-[#2C1F14] outline-none focus:border-[#B8960C] focus:ring-1 focus:ring-[#B8960C]"
              />
              <datalist id="vocation-category-list">
                {VOCATION_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Status Publikasi
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsPublished(true)}
                  className={`h-11 flex-1 cursor-pointer rounded-md border text-xs font-bold transition-colors ${
                    isPublished
                      ? "border-[#2C1F14] bg-[#2C1F14] text-[#FAF7F2]"
                      : "border-[#DDD8D0] bg-white text-[#6B5744] hover:border-[#B8960C]"
                  }`}
                >
                  Tayang di Publik
                </button>
                <button
                  type="button"
                  onClick={() => setIsPublished(false)}
                  className={`h-11 flex-1 cursor-pointer rounded-md border text-xs font-bold transition-colors ${
                    !isPublished
                      ? "border-amber-600 bg-amber-50 text-amber-800"
                      : "border-[#DDD8D0] bg-white text-[#6B5744] hover:border-[#B8960C]"
                  }`}
                >
                  Simpan Draf
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
              Ringkasan Singkat Kartu{" "}
              <span className="font-normal text-[#A89880]">(Opsional, 1–2 kalimat)</span>
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="cth: Kongregasi suster yang berkarya dalam bidang pendidikan, kesehatan, dan pastoral umat."
              className="w-full rounded-md border border-[#DDD8D0] px-4 py-2.5 text-sm text-[#2C1F14] outline-none focus:border-[#B8960C] focus:ring-1 focus:ring-[#B8960C]"
            />
          </div>

          <div className="space-y-4 rounded-xl border border-[#EDE8DF] bg-[#FAF7F2] p-5">
            <ImageUpload
              label="Foto Sampul Kartu (Upload Manual — Opsional)"
              value={imageUrl}
              onChange={(url) => setImageUrl(url)}
              placeholder="https://example.com/foto-ordo.webp"
              aspectRatio={4 / 3}
              helpText="Disarankan rasio 4:3 (mis. 800×600 px). Foto tampil dengan fokus bagian atas agar wajah tidak terpotong."
            />
            {!imageUrl && (
              <p className="text-[11px] text-[#9C8B7A]">
                Jika dikosongkan, kartu akan menampilkan latar espresso elegan dengan ikon panggilan.
              </p>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Keterangan / Sumber Foto Sampul{" "}
                <span className="font-normal text-[#A89880]">(Opsional)</span>
              </label>
              <input
                type="text"
                value={imageCaption}
                onChange={(e) => setImageCaption(e.target.value)}
                placeholder="cth: Kegiatan rekoleksi panggilan · Foto: Dokumentasi Biara"
                className="h-10 w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm italic text-[#6B5744] outline-none focus:border-[#B8960C]"
              />
            </div>
          </div>
        </section>

        {/* ── Bagian 2: Isi Detail ala Berita ── */}
        <section className="space-y-4">
          <div className="border-b border-[#EFE8DC] pb-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-[#B8960C]">
              2. Isi Profil, Syarat &amp; Foto Artikel
            </h2>
            <p className="mt-1 text-xs text-[#9C8B7A]">
              Bebas menyusun profil, tahapan formasi, syarat, jadwal, dan menyisipkan foto di sela teks (otomatis dikompresi ke WebP).
            </p>
          </div>

          <div
            className="rounded-md bg-white pb-12"
            onPasteCapture={handleEditorPaste}
            onDropCapture={handleEditorDrop}
          >
            <ReactQuill
              forwardedRef={quillRef}
              modules={quillModules}
              formats={QUILL_FORMATS}
              theme="snow"
              value={html}
              onChange={(content: string) => setHtml(content)}
              className="h-[520px] pb-12 mb-4"
              placeholder="Tuliskan profil lengkap, tahapan formasi, dan persyaratan..."
            />
          </div>

          <div className="pt-2">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
              Dipublikasikan Oleh{" "}
              <span className="font-normal text-[#A89880]">(Opsional)</span>
            </label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="cth: Tim Panggilan Paroki"
              className="h-10 w-full max-w-md rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm text-[#2C1F14] outline-none focus:border-[#B8960C]"
            />
          </div>
        </section>

        {/* ── Bagian 3: Galeri Foto Tambahan (Opsional) ── */}
        <section className="space-y-4 rounded-xl border border-[#EDE8DF] bg-[#F5F0E8] p-5">
          <div className="flex items-center gap-2">
            <Images size={16} className="text-[#B8960C]" />
            <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-[#6B5744]">
              3. Galeri Foto Tambahan ({galleryImages.length}/10)
            </h2>
            <span className="text-[11px] text-[#9C8B7A]">(Opsional)</span>
          </div>

          {(galleryImages.length > 0 || uploadingCount > 0) && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {galleryImages.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  draggable
                  onDragStart={(e) => {
                    setDraggedIdx(idx);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    setDragOverIdx(idx);
                  }}
                  onDragLeave={() => setDragOverIdx(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleGalleryDropSort(idx);
                  }}
                  onDragEnd={() => {
                    setDraggedIdx(null);
                    setDragOverIdx(null);
                  }}
                  className={`group relative aspect-[4/3] cursor-grab overflow-hidden rounded-xl border-2 bg-[#FAF7F2] shadow-sm active:cursor-grabbing ${
                    draggedIdx === idx ? "opacity-40" : ""
                  } ${
                    dragOverIdx === idx
                      ? "scale-105 border-[#B8960C] shadow-md z-10"
                      : "border-[#DDD8D0]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`galeri ${idx + 1}`}
                    className="h-full w-full object-cover pointer-events-none"
                  />
                  <div
                    className={`absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 p-2 opacity-0 transition-opacity ${
                      draggedIdx === null ? "group-hover:opacity-100" : "pointer-events-none"
                    }`}
                  >
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-[#2C1F14] hover:bg-[#B8960C] hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === galleryImages.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-[#2C1F14] hover:bg-[#B8960C] hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCropTargetIdx(idx);
                          setCropImageSrc(url);
                          setCropAspectRatio(undefined);
                          setZoom(1);
                          setCrop({ x: 0, y: 0 });
                          setCroppedAreaPixels(null);
                          setCropperOpen(true);
                        }}
                        className="rounded-md bg-white px-2.5 py-1 text-[10px] font-bold text-[#2C1F14] hover:bg-[#FDF3D0]"
                      >
                        Crop
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setGalleryImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-red-700"
                      >
                        <Trash2 size={10} /> Hapus
                      </button>
                    </div>
                  </div>
                  <span className="absolute bottom-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-[9px] font-bold text-white">
                    {idx + 1}
                  </span>
                </div>
              ))}

              {Array.from({ length: uploadingCount }).map((_, i) => (
                <div
                  key={i}
                  className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#B8960C]/40 bg-[#FFF8E1]"
                >
                  <Loader2 className="h-7 w-7 animate-spin text-[#B8960C]" />
                  <span className="text-[11px] font-bold text-[#B8960C]">
                    Mengunggah...
                  </span>
                </div>
              ))}
            </div>
          )}

          {galleryImages.length < 10 && (
            <div
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (e.dataTransfer.files) processGalleryFiles(e.dataTransfer.files);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onClick={() => !saving && !cropping && fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
                dragging
                  ? "border-[#B8960C] bg-[#FFF8E1]"
                  : "border-[#DDD8D0] bg-white hover:border-[#B8960C] hover:bg-[#FFF8E1]"
              }`}
            >
              <Images size={22} className="text-[#B8960C]" />
              <p className="text-sm font-bold text-[#2C1F14]">
                Klik atau seret foto kegiatan komunitas ke sini
              </p>
              <p className="text-xs text-[#9C8B7A]">
                JPG, PNG, WebP (otomatis dikompres ke WebP) · Maksimal 10 foto
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) processGalleryFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          )}
        </section>

        {/* ── Bagian 4: Blok Kontak Terstruktur ── */}
        <section className="space-y-5 rounded-xl border border-[#2C1F14]/15 bg-[#FAF7F2] p-5 md:p-6">
          <div className="flex items-start gap-3 border-b border-[#E8E0D0] pb-3">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#2C1F14] text-[#D4AF37]">
              <Phone size={15} />
            </div>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-[#2C1F14]">
                4. Kontak Panggilan (Tampil di Bagian Paling Bawah)
              </h2>
              <p className="mt-0.5 text-xs text-[#7A6855]">
                Semua kolom opsional — hanya kolom yang diisi yang akan muncul sebagai kartu &amp; tombol aksi di halaman publik.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Nama Narahubung
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="cth: Rm. Yohanes / Sr. Maria"
                className="h-10 w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm outline-none focus:border-[#B8960C]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Peran / Jabatan
              </label>
              <input
                type="text"
                value={contactRole}
                onChange={(e) => setContactRole(e.target.value)}
                placeholder="cth: Promotor Panggilan / Sekretariat Biara"
                className="h-10 w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm outline-none focus:border-[#B8960C]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Nomor WhatsApp
              </label>
              <input
                type="text"
                value={contactWhatsapp}
                onChange={(e) => setContactWhatsapp(e.target.value)}
                placeholder="cth: 081234567890"
                className="h-10 w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm outline-none focus:border-[#B8960C]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Nomor Telepon
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="cth: (0561) 734xxx"
                className="h-10 w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm outline-none focus:border-[#B8960C]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Email Resmi
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="cth: panggilan@contoh-biara.org"
                className="h-10 w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm outline-none focus:border-[#B8960C]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Alamat Rumah Bina / Sekretariat
              </label>
              <textarea
                rows={2}
                value={contactAddress}
                onChange={(e) => setContactAddress(e.target.value)}
                placeholder="cth: Jl. Pattimura No. ..., Pontianak"
                className="w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#B8960C]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Tautan Eksternal (Instagram / Website / Form)
              </label>
              <input
                type="text"
                value={contactWebsite}
                onChange={(e) => setContactWebsite(e.target.value)}
                placeholder="https://instagram.com/..."
                className="h-10 w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm outline-none focus:border-[#B8960C]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#6B6560]">
                Label Tombol Tautan
              </label>
              <input
                type="text"
                value={contactWebsiteLabel}
                onChange={(e) => setContactWebsiteLabel(e.target.value)}
                placeholder="cth: Instagram Resmi / Formulir Pendaftaran"
                className="h-10 w-full rounded-md border border-[#DDD8D0] bg-white px-3.5 text-sm outline-none focus:border-[#B8960C]"
              />
            </div>
          </div>
        </section>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#EFE8DC] pt-5">
          <Link
            href="/admin/panggilan"
            className="rounded-lg border border-[#DDD8D0] bg-white px-5 py-2.5 text-sm font-bold text-[#6B5744] hover:bg-[#FAF7F2]"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={saving || quillUploading || cropping || uploadingCount > 0}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#B8960C] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#9A7A00] disabled:opacity-60"
          >
            {saving || quillUploading || uploadingCount > 0 ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            {quillUploading || uploadingCount > 0
              ? "Menunggu Unggahan..."
              : mode === "create"
                ? "Simpan Entri"
                : "Simpan Perubahan"}
          </button>
        </div>
      </form>

      {/* Crop Modal */}
      {cropperOpen && cropImageSrc && cropTargetIdx !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E8E0D0] bg-[#FAF7F2] px-6 py-4">
              <h3 className="font-bold text-[#2C1F14]">Sesuaikan Foto Galeri</h3>
              <button
                type="button"
                disabled={cropping}
                onClick={() => setCropperOpen(false)}
                className="text-[#9C8B7A] hover:text-red-600"
              >
                <X size={20} />
              </button>
            </div>
            <div className="relative h-[50vh] w-full bg-black">
              <Cropper
                image={cropImageSrc}
                mediaProps={{ crossOrigin: "anonymous" }}
                crop={crop}
                zoom={zoom}
                aspect={cropAspectRatio}
                onCropChange={setCrop}
                onCropComplete={(_c, px) => setCroppedAreaPixels(px)}
                onZoomChange={setZoom}
                onMediaLoaded={(size) =>
                  setOriginalAspect(size.naturalWidth / size.naturalHeight)
                }
              />
            </div>
            <div className="flex flex-col gap-4 border-t border-[#E8E0D0] bg-white p-5">
              <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: "Bebas", value: undefined, isFull: false },
                    { label: "Penuh", value: originalAspect, isFull: true },
                    { label: "4:3", value: 4 / 3, isFull: false },
                    { label: "16:9", value: 16 / 9, isFull: false },
                    { label: "1:1", value: 1, isFull: false },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        setCropAspectRatio(opt.value);
                        if (opt.isFull) {
                          setZoom(1);
                          setCrop({ x: 0, y: 0 });
                        }
                      }}
                      className={`rounded border px-2.5 py-1 text-xs font-semibold ${
                        cropAspectRatio === opt.value
                          ? "border-[#B8960C] bg-[#B8960C] text-white"
                          : "border-transparent bg-[#F5F0E8] text-[#6B5744]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex w-full items-center gap-3 sm:w-1/3">
                  <span className="text-xs font-bold text-[#6B5744]">Zoom</span>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.1}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full accent-[#B8960C]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={cropping}
                  onClick={() => setCropperOpen(false)}
                  className="rounded-lg bg-[#F5F0E8] px-4 py-2 text-xs font-bold text-[#6B5744]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={cropping}
                  onClick={async () => {
                    if (!croppedAreaPixels || cropTargetIdx === null || cropping) return;
                    setCropping(true);
                    try {
                      const file = await getCroppedImg(
                        cropImageSrc,
                        croppedAreaPixels,
                        0
                      );
                      if (!file) throw new Error("Gagal memotong gambar.");
                      const url = await uploadFile(file);
                      setGalleryImages((prev) => {
                        const next = [...prev];
                        next[cropTargetIdx] = url;
                        return next;
                      });
                      setCropperOpen(false);
                    } catch {
                      toast.error("Gagal memotong gambar.");
                    } finally {
                      setCropping(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D6A4F] px-5 py-2 text-xs font-bold text-white disabled:opacity-60"
                >
                  {cropping && <Loader2 size={14} className="animate-spin" />}
                  Terapkan Crop
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Peringatan batas foto */}
      {maxModalMsg && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setMaxModalMsg("")}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-500">
              <AlertTriangle size={24} />
            </div>
            <h3
              className="text-xl font-bold text-[#2C1F14]"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              Batas Foto Tercapai
            </h3>
            <p className="mt-2 text-sm text-[#6B5744]">{maxModalMsg}</p>
            <button
              type="button"
              onClick={() => setMaxModalMsg("")}
              className="mt-5 w-full rounded-xl bg-[#B8960C] py-2.5 text-sm font-bold text-white hover:bg-[#9A7A00]"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
