export const WARTA_TYPE = "BULLETIN";
export const WARTA_BUCKET = "katedral-media";
export const WARTA_FOLDER = "warta";
export const WARTA_MAX_FILE_BYTES = 30 * 1024 * 1024; // Batas input PDF di browser admin: 30 MB
export const WARTA_MAX_PAGES = 120;
export const WARTA_WARN_WEBP_BYTES = 12 * 1024 * 1024; // Peringatan bila total WebP > 12 MB
export const WARTA_WATERMARK_TEXT = "Katedral Santo Yosef Pontianak";

export type WartaMetadata = {
  editionNumber?: string | null;
  pages?: string[];
  pagePaths?: string[];
  folderPath?: string | null;
  aspectRatio?: number | null;
  originalPdfSize?: number | null;
  watermarkApplied?: boolean;
  // Legacy PDF fields (hanya untuk baca/hapus data lama)
  pdfUrl?: string | null;
  pdfPath?: string | null;
  fileSize?: number | null;
  pageCount?: number | null;
  summary?: string | null;
};

export type WartaItem = {
  id: string;
  title: string;
  slug: string;
  editionNumber: string | null;
  publishedDate: string; // YYYY-MM-DD
  pages: string[];
  pagePaths: string[];
  folderPath: string | null;
  aspectRatio: number; // width / height
  originalPdfSize: number | null;
  watermarkApplied: boolean;
  // Legacy
  pdfUrl: string | null;
  pdfPath: string | null;
  isLegacyPdf: boolean;
  fileSize: number | null;
  pageCount: number | null;
  summary: string | null;
  isPublished: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type RawContentRow = {
  id: string;
  type?: string | null;
  title?: string | null;
  slug?: string | null;
  body?: string | null;
  imageUrl?: string | null;
  eventDate?: string | null;
  isPublished?: boolean | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
};

export function getTodayKeyPontianak(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Pontianak",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

export function extractDateKey(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Pontianak",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

export function formatWartaDateIndo(
  rawDate: string | null | undefined,
  opts?: { uppercase?: boolean; shortMonth?: boolean }
): string {
  const key = extractDateKey(rawDate);
  if (!key) return "—";
  const [y, m, d] = key.split("-").map(Number);
  const formatted = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: opts?.shortMonth ? "short" : "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return opts?.uppercase ? formatted.toUpperCase() : formatted;
}

export function formatFileSize(bytes: number | null | undefined): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function slugifyWarta(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
  return base || "buletin-katedral";
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeWartaStoragePath(path: string | null | undefined): path is string {
  if (!path) return false;
  return (
    path.startsWith(`${WARTA_FOLDER}/`) &&
    !path.includes("..") &&
    !path.includes("//") &&
    !path.includes("\\")
  );
}

export function isSafeWartaFolderPath(path: string | null | undefined): path is string {
  if (!path) return false;
  return new RegExp(`^${WARTA_FOLDER}/[A-Za-z0-9_-]{8,40}$`).test(path);
}

export function parseWartaRow(row: RawContentRow): WartaItem | null {
  if (!row || !row.id) return null;

  let meta: Partial<WartaMetadata> = {};
  if (row.body && row.body.trim().startsWith("{")) {
    try {
      meta = JSON.parse(row.body) as Partial<WartaMetadata>;
    } catch {
      meta = {};
    }
  }

  const pages = Array.isArray(meta.pages)
    ? meta.pages
        .filter((u): u is string => typeof u === "string" && isSafeHttpUrl(u.trim()))
        .map((u) => u.trim())
    : [];

  const pagePaths = Array.isArray(meta.pagePaths)
    ? meta.pagePaths
        .filter((p): p is string => typeof p === "string" && isSafeWartaStoragePath(p.trim()))
        .map((p) => p.trim())
    : [];

  const legacyPdfUrl =
    (typeof meta.pdfUrl === "string" && meta.pdfUrl.trim() && isSafeHttpUrl(meta.pdfUrl.trim())
      ? meta.pdfUrl.trim()
      : null) ||
    (typeof row.imageUrl === "string" && row.imageUrl.trim() && isSafeHttpUrl(row.imageUrl.trim())
      ? row.imageUrl.trim()
      : null);

  if (pages.length === 0 && !legacyPdfUrl) return null;

  const title = (row.title ?? "").trim() || "Buletin Mingguan Katedral Santo Yosef";
  const slug = (row.slug ?? "").trim() || row.id;
  const publishedDate =
    extractDateKey(row.eventDate) ||
    extractDateKey(row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt) ||
    getTodayKeyPontianak();

  const toIso = (val?: string | Date | null): string | null => {
    if (!val) return null;
    return val instanceof Date ? val.toISOString() : String(val);
  };

  const aspectRatio =
    typeof meta.aspectRatio === "number" &&
    Number.isFinite(meta.aspectRatio) &&
    meta.aspectRatio >= 0.3 &&
    meta.aspectRatio <= 2.5
      ? meta.aspectRatio
      : 0.707;

  const computedPageCount =
    pages.length > 0
      ? pages.length
      : typeof meta.pageCount === "number" && Number.isFinite(meta.pageCount) && meta.pageCount > 0
        ? Math.round(meta.pageCount)
        : null;

  return {
    id: row.id,
    title,
    slug,
    editionNumber:
      typeof meta.editionNumber === "string" && meta.editionNumber.trim()
        ? meta.editionNumber.trim()
        : null,
    publishedDate,
    pages,
    pagePaths,
    folderPath:
      typeof meta.folderPath === "string" && isSafeWartaFolderPath(meta.folderPath.trim())
        ? meta.folderPath.trim()
        : null,
    aspectRatio,
    originalPdfSize:
      typeof meta.originalPdfSize === "number" &&
      Number.isFinite(meta.originalPdfSize) &&
      meta.originalPdfSize > 0
        ? meta.originalPdfSize
        : null,
    watermarkApplied: Boolean(meta.watermarkApplied),
    pdfUrl: legacyPdfUrl,
    pdfPath:
      typeof meta.pdfPath === "string" && isSafeWartaStoragePath(meta.pdfPath.trim())
        ? meta.pdfPath.trim()
        : null,
    isLegacyPdf: pages.length === 0 && Boolean(legacyPdfUrl),
    fileSize:
      typeof meta.fileSize === "number" && Number.isFinite(meta.fileSize) && meta.fileSize > 0
        ? meta.fileSize
        : null,
    pageCount: computedPageCount,
    summary:
      typeof meta.summary === "string" && meta.summary.trim()
        ? meta.summary.trim()
        : null,
    isPublished: row.isPublished !== false,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export function sortWartaDesc(items: WartaItem[]): WartaItem[] {
  return [...items].sort((a, b) => {
    const dateDiff = b.publishedDate.localeCompare(a.publishedDate);
    if (dateDiff !== 0) return dateDiff;
    const edA = Number((a.editionNumber ?? "").replace(/\D/g, "")) || 0;
    const edB = Number((b.editionNumber ?? "").replace(/\D/g, "")) || 0;
    if (edB !== edA) return edB - edA;
    return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
  });
}
