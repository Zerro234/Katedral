import {
  extractWeddingDateKey,
  formatWeddingDateIndo,
  getDateKeyInPontianak,
} from "./wedding-utils";

export const STAGE_NAMES = [
  "Profil",
  "KPP",
  "Penyerahan Dokumen",
  "Kanonik",
  "Pengumuman Pernikahan",
  "Pemberkatan",
  "Pengambilan Surat Nikah",
] as const;

export const MAX_STAGE = STAGE_NAMES.length; // 7

export const STAGE_STATUS = {
  PENDING_REREGISTRATION: 98,
  CANCELED: 99,
} as const;

export const STAGE_DESC: Record<number, string> = {
  1: "Profil tersimpan. Tunggu informasi jadwal KPP dari sekretariat.",
  2: "Anda berada di tahap KPP. Hadiri kursus sesuai jadwal dari sekretariat.",
  3: "Kumpulkan dokumen fisik wajib ke Sekretariat Paroki.",
  4: "Penyelidikan Kanonik sedang dijadwalkan atau berlangsung bersama Romo.",
  5: "Pembayaran administrasi dan Pengumuman Pernikahan (3 minggu) berlangsung.",
  6: "Semua persiapan selesai. Bersiap menuju hari pemberkatan nikah.",
  7: "Pemberkatan telah dilaksanakan. Silakan ambil Surat Nikah di Sekretariat Paroki.",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  BELUM_DITAGIH: "Belum Ditagih",
  MENUNGGU_PEMBAYARAN: "Menunggu Pembayaran",
  LUNAS: "Lunas",
};

export function getStageLabel(stage: number | null | undefined): string {
  const s = stage ?? 1;
  if (s === STAGE_STATUS.CANCELED) return "Dibatalkan";
  if (s === STAGE_STATUS.PENDING_REREGISTRATION) return "Menunggu Daftar Ulang";
  const name = STAGE_NAMES[s - 1];
  return name ? `Tahap ${s}: ${name}` : `Tahap ${s}`;
}

export function normalizeText(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeBool(val: unknown): boolean | null {
  if (typeof val === "boolean") return val;
  if (val === "true") return true;
  if (val === "false") return false;
  return null;
}

export function isCatholicReligion(religion: string | null | undefined): boolean {
  return /katolik/i.test((religion ?? "").trim());
}

export function needsPreviousMarriageDoc(status: string | null | undefined): boolean {
  const s = (status ?? "").trim().toLowerCase();
  if (!s) return false;
  if (s.includes("belum")) return false;
  return /(janda|duda|cerai|kematian|pernah menikah)/.test(s);
}

export function calculateAgeYears(
  birthdate: string | null | undefined,
  refDate: Date = new Date()
): number | null {
  const birthKey = extractWeddingDateKey(birthdate);
  if (!birthKey) return null;
  const todayKey = getDateKeyInPontianak(refDate);
  const [by, bm, bd] = birthKey.split("-").map(Number);
  const [ty, tm, td] = todayKey.split("-").map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function formatWeddingDateIndoWithWeekday(
  rawWeddingDate: string | null | undefined
): string {
  const dateKey = extractWeddingDateKey(rawWeddingDate);
  if (!dateKey) return formatWeddingDateIndo(rawWeddingDate);
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export type RequiredDocSpec = {
  documentName: string;
  isOptional: boolean;
  docGroup: string;
};

export type DocProfileInput = {
  groomReligion?: string | null;
  brideReligion?: string | null;
  groomBirthdate?: string | null;
  brideBirthdate?: string | null;
  groomIsKatedralParishioner?: boolean | null;
  brideIsKatedralParishioner?: boolean | null;
  groomMaritalStatus?: string | null;
  brideMaritalStatus?: string | null;
  groomSpecialStatus?: string | null;
  brideSpecialStatus?: string | null;
};

export function buildRequiredDocuments(opts: DocProfileInput = {}): RequiredDocSpec[] {
  const docs: RequiredDocSpec[] = [
    { documentName: "Fotokopi KTP Calon Suami & Isteri", isOptional: false, docGroup: "UMUM" },
    { documentName: "Fotokopi Kartu Keluarga (KK) Sipil", isOptional: false, docGroup: "UMUM" },
    { documentName: "Fotokopi Akta Kelahiran Calon Suami & Isteri", isOptional: false, docGroup: "UMUM" },
    { documentName: "Pas Foto Berdampingan 6x4 cm (4 lembar)", isOptional: false, docGroup: "UMUM" },
    { documentName: "Surat Keterangan Belum Menikah (Kelurahan / Catatan Sipil)", isOptional: false, docGroup: "SIPIL" },
    { documentName: "Sertifikat Kursus Persiapan Perkawinan (KPP)", isOptional: false, docGroup: "GEREJA" },
  ];

  const groomCatholic = isCatholicReligion(opts.groomReligion);
  const brideCatholic = isCatholicReligion(opts.brideReligion);

  if (groomCatholic) {
    docs.push({ documentName: "Surat Baptis Terbaru Calon Suami", isOptional: false, docGroup: "GEREJA" });
    if (opts.groomIsKatedralParishioner === false) {
      docs.push({
        documentName: "Surat Pelimpahan / Izin Menikah dari Paroki Asal (Calon Suami)",
        isOptional: false,
        docGroup: "GEREJA",
      });
    }
    docs.push({ documentName: "KK Gereja / Biduk (Calon Suami)", isOptional: true, docGroup: "OPSIONAL" });
  }

  if (brideCatholic) {
    docs.push({ documentName: "Surat Baptis Terbaru Calon Isteri", isOptional: false, docGroup: "GEREJA" });
    if (opts.brideIsKatedralParishioner === false) {
      docs.push({
        documentName: "Surat Pelimpahan / Izin Menikah dari Paroki Asal (Calon Isteri)",
        isOptional: false,
        docGroup: "GEREJA",
      });
    }
    docs.push({ documentName: "KK Gereja / Biduk (Calon Isteri)", isOptional: true, docGroup: "OPSIONAL" });
  }

  const groomAge = calculateAgeYears(opts.groomBirthdate);
  if (groomAge !== null && groomAge < 21) {
    docs.push({
      documentName: "Surat Izin Orang Tua (Calon Suami, < 21 tahun)",
      isOptional: false,
      docGroup: "KONDISIONAL",
    });
  } else if (groomAge === null) {
    docs.push({
      documentName: "Surat Izin Orang Tua (Calon Suami, jika < 21 tahun)",
      isOptional: true,
      docGroup: "OPSIONAL",
    });
  }

  const brideAge = calculateAgeYears(opts.brideBirthdate);
  if (brideAge !== null && brideAge < 21) {
    docs.push({
      documentName: "Surat Izin Orang Tua (Calon Isteri, < 21 tahun)",
      isOptional: false,
      docGroup: "KONDISIONAL",
    });
  } else if (brideAge === null) {
    docs.push({
      documentName: "Surat Izin Orang Tua (Calon Isteri, jika < 21 tahun)",
      isOptional: true,
      docGroup: "OPSIONAL",
    });
  }

  if (needsPreviousMarriageDoc(opts.groomMaritalStatus)) {
    docs.push({
      documentName: "Surat Keterangan Kematian / Cerai (Calon Suami)",
      isOptional: false,
      docGroup: "KONDISIONAL",
    });
  }
  if (needsPreviousMarriageDoc(opts.brideMaritalStatus)) {
    docs.push({
      documentName: "Surat Keterangan Kematian / Cerai (Calon Isteri)",
      isOptional: false,
      docGroup: "KONDISIONAL",
    });
  }

  if (normalizeText(opts.groomSpecialStatus)) {
    docs.push({
      documentName: "Dokumen Pendukung Status Khusus (Calon Suami)",
      isOptional: true,
      docGroup: "OPSIONAL",
    });
  }
  if (normalizeText(opts.brideSpecialStatus)) {
    docs.push({
      documentName: "Dokumen Pendukung Status Khusus (Calon Isteri)",
      isOptional: true,
      docGroup: "OPSIONAL",
    });
  }

  return docs;
}

export function countDocs(
  docs: Array<{ isReceived?: boolean | null; isOptional?: boolean | null }>
) {
  const required = docs.filter((d) => !d.isOptional);
  const optional = docs.filter((d) => Boolean(d.isOptional));
  const receivedRequired = required.filter((d) => Boolean(d.isReceived)).length;
  const receivedOptional = optional.filter((d) => Boolean(d.isReceived)).length;
  return {
    totalRequired: required.length,
    receivedRequired,
    totalOptional: optional.length,
    receivedOptional,
    totalAll: docs.length,
    receivedAll: receivedRequired + receivedOptional,
  };
}

export function isRequiredDocComplete(
  docs: Array<{ isReceived?: boolean | null; isOptional?: boolean | null }>
): boolean {
  const required = docs.filter((d) => !d.isOptional);
  return required.length > 0 && required.every((d) => Boolean(d.isReceived));
}