export const VOCATION_TYPE = "VOCATION";
export const VOCATION_BUCKET = "katedral-media";
export const VOCATION_BANNER_PATH = "/banner-portal-panggilan.webp";

// Header Portal Panggilan (dikunci rapi di kode)
export const VOCATION_HEADER = {
  eyebrow: "Portal Panggilan",
  title: "Portal Panggilan",
  subtitle:
    "Dalam Gereja Katolik, panggilan meng-Gereja adalah anugerah dan jawaban iman setiap pribadi untuk mengikuti Kristus serta melayani sesama — termasuk panggilan khusus menjadi imam, biarawan, biarawati, dan misionaris bagi ladang Tuhan.",
  scriptureQuote:
    "Tuaian memang banyak, tetapi pekerja sedikit. Karena itu mintalah kepada Tuan yang empunya tuaian, supaya Ia mengirimkan pekerja-pekerja untuk tuaian itu.",
  scriptureRef: "Matius 9:37–38",
} as const;

export const VOCATION_CATEGORIES = [
  "Imam Diosesan",
  "Imam Biarawan",
  "Biarawati / Suster",
  "Bruder",
  "Seminari",
  "Tarekat / Komunitas",
] as const;

export const VOCATION_STARTER_HTML = `<h2>Profil Singkat</h2>
<p>Tuliskan pengenalan singkat mengenai ordo, kongregasi, tarekat, biara, atau seminari ini.</p>
<h2>Tahapan Panggilan &amp; Formasi</h2>
<ul>
  <li><strong>Pendampingan Awal / Aspiransi:</strong> ...</li>
  <li><strong>Postulat / Novisiat:</strong> ...</li>
</ul>
<h2>Persyaratan Umum</h2>
<ul>
  <li>Beragama Katolik dan sudah menerima Sakramen Baptis</li>
  <li>Memiliki kerinduan melayani Tuhan dan sesama dalam Gereja</li>
</ul>
<h2>Jadwal Pendampingan / Rekoleksi</h2>
<p>Cantumkan jadwal pertemuan, rekoleksi panggilan, atau alur pendaftaran.</p>`;

export type VocationContact = {
  name?: string | null;
  role?: string | null;
  whatsapp?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  website?: string | null;
  websiteLabel?: string | null;
};

export type VocationBodyMeta = {
  category?: string | null;
  summary?: string | null;
  displayOrder?: number | null;
  html?: string | null;
  images?: string[];
  contact?: VocationContact;
};

export type VocationItem = {
  id: string;
  title: string;
  slug: string;
  category: string | null;
  summary: string | null;
  displayOrder: number;
  imageUrl: string | null;
  imageCaption: string | null;
  author: string | null;
  html: string;
  images: string[];
  contact: {
    name: string;
    role: string;
    whatsapp: string;
    phone: string;
    email: string;
    address: string;
    website: string;
    websiteLabel: string;
  };
  isPublished: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type RawVocationRow = {
  id: string;
  type?: string | null;
  title?: string | null;
  slug?: string | null;
  body?: string | null;
  imageUrl?: string | null;
  imageCaption?: string | null;
  author?: string | null;
  location?: string | null;
  isPublished?: boolean | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
};

export function slugifyVocation(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 75);
  return base || "panggilan";
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  return isSafeHttpUrl(trimmed);
}

export function normalizeWebsiteUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isSafeHttpUrl(candidate) ? candidate : "";
}

export function normalizeWhatsAppUrl(
  raw: string | null | undefined,
  title?: string
): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const intl = digits.startsWith("0")
    ? `62${digits.slice(1)}`
    : digits.startsWith("8")
      ? `62${digits}`
      : digits;
  const message = title
    ? `Salam damai, saya ingin bertanya informasi panggilan mengenai ${title} dari Portal Panggilan Katedral Santo Yosef Pontianak.`
    : "Salam damai, saya ingin bertanya informasi mengenai panggilan Gereja.";
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export function normalizeTelHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d+]/g, "");
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
}

export function extractPlainText(html: string | null | undefined, maxLen = 160): string {
  if (!html) return "";
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen).trim()}...`;
}

export function sanitizeVocationHtml(input: string | null | undefined): string {
  if (!input) return "";
  let html = input.replace(/&nbsp;/g, " ");

  // Buang tag berbahaya / tidak relevan
  html = html.replace(/<script[\s\S]*?<\/script>/gi, "");
  html = html.replace(/<style[\s\S]*?<\/style>/gi, "");
  html = html.replace(/<iframe[\s\S]*?<\/iframe>/gi, "");
  html = html.replace(/<object[\s\S]*?<\/object>/gi, "");
  html = html.replace(/<\/?(?:embed|form|input|button|textarea|select|meta|link)[^>]*>/gi, "");

  // Buang event handler inline dan inline style (agar kontras/font tetap terkontrol)
  html = html.replace(/\s+on[a-z]+\s*=\s*"[^"]*"/gi, "");
  html = html.replace(/\s+on[a-z]+\s*=\s*'[^']*'/gi, "");
  html = html.replace(/\s+on[a-z]+\s*=\s*[^\s>]+/gi, "");
  html = html.replace(/\s+style\s*=\s*"[^"]*"/gi, "");
  html = html.replace(/\s+style\s*=\s*'[^']*'/gi, "");

  // Amankan atribut href
  html = html.replace(
    /href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_m, dbl: string | undefined, sgl: string | undefined) => {
      const val = (dbl ?? sgl ?? "").trim();
      if (
        val.startsWith("https://") ||
        val.startsWith("http://") ||
        val.startsWith("mailto:") ||
        val.startsWith("tel:") ||
        (val.startsWith("/") && !val.startsWith("//"))
      ) {
        return `href="${val.replace(/"/g, "&quot;")}"`;
      }
      return 'href="#"';
    }
  );

  // Amankan atribut src (tolak base64 & protokol berbahaya)
  html = html.replace(
    /src\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_m, dbl: string | undefined, sgl: string | undefined) => {
      const val = (dbl ?? sgl ?? "").trim();
      if (isSafeImageUrl(val)) {
        return `src="${val.replace(/"/g, "&quot;")}"`;
      }
      return 'src=""';
    }
  );

  return html;
}

export function extractKatedralUploadPaths(urlsOrHtml: Array<string | null | undefined>): string[] {
  const found = new Set<string>();
  const regex = /\/storage\/v1\/object\/public\/katedral-media\/(uploads\/[A-Za-z0-9._-]+)/gi;
  for (const item of urlsOrHtml) {
    if (!item) continue;
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(item)) !== null) {
      const path = match[1];
      if (path && path.startsWith("uploads/") && !path.includes("..") && !path.includes("//")) {
        found.add(path);
      }
    }
  }
  return Array.from(found);
}

export function parseVocationRow(row: RawVocationRow): VocationItem | null {
  if (!row || !row.id) return null;

  let meta: Partial<VocationBodyMeta> = {};
  if (row.body && row.body.trim().startsWith("{")) {
    try {
      meta = JSON.parse(row.body) as Partial<VocationBodyMeta>;
    } catch {
      meta = { html: row.body };
    }
  } else if (row.body) {
    meta = { html: row.body };
  }

  const images = Array.isArray(meta.images)
    ? meta.images
        .filter((u): u is string => typeof u === "string" && isSafeImageUrl(u))
        .map((u) => u.trim())
    : [];

  const displayOrder =
    typeof meta.displayOrder === "number" && Number.isFinite(meta.displayOrder)
      ? Math.max(0, Math.round(meta.displayOrder))
      : 10;

  const rawContact = meta.contact && typeof meta.contact === "object" ? meta.contact : {};
  const toStr = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const toIso = (v?: string | Date | null): string | null =>
    !v ? null : v instanceof Date ? v.toISOString() : String(v);

  return {
    id: row.id,
    title: (row.title ?? "").trim() || "Komunitas Panggilan",
    slug: (row.slug ?? "").trim() || row.id,
    category: toStr(meta.category) || null,
    summary: toStr(meta.summary) || null,
    displayOrder,
    imageUrl: row.imageUrl && isSafeImageUrl(row.imageUrl) ? row.imageUrl.trim() : null,
    imageCaption: toStr(row.imageCaption) || null,
    author: toStr(row.author) || null,
    html: typeof meta.html === "string" ? meta.html : "",
    images,
    contact: {
      name: toStr(rawContact.name),
      role: toStr(rawContact.role),
      whatsapp: toStr(rawContact.whatsapp),
      phone: toStr(rawContact.phone),
      email: toStr(rawContact.email),
      address: toStr(rawContact.address) || toStr(row.location),
      website: toStr(rawContact.website),
      websiteLabel: toStr(rawContact.websiteLabel),
    },
    isPublished: row.isPublished !== false,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export function sortVocationItems(items: VocationItem[]): VocationItem[] {
  return [...items].sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    return a.title.localeCompare(b.title, "id");
  });
}

export function hasAnyContact(contact: VocationItem["contact"]): boolean {
  return Boolean(
    contact.name ||
      contact.role ||
      contact.whatsapp ||
      contact.phone ||
      contact.email ||
      contact.address ||
      contact.website
  );
}
