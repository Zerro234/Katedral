export const DEFAULT_WEDDING_LOCATION = "Katedral Santo Yosef";

export type WeddingStage =
  | "UPCOMING_HIDDEN"
  | "FIRST"
  | "SECOND"
  | "THIRD"
  | "WEDDING_DAY"
  | "PAST"
  | "UNKNOWN";

export type ManualWeddingBody = {
  groomName: string;
  brideName: string;
  groomParish?: string | null;
  brideParish?: string | null;
  preferredWeddingTime?: string | null;
  linkedRegistrationNumber?: string | null;
  isPublished: boolean;
};

export type ManualWeddingAnnouncement = {
  id: string;
  groomName: string;
  brideName: string;
  groomParish: string | null;
  brideParish: string | null;
  weddingDate: string; // YYYY-MM-DD
  preferredWeddingTime: string | null; // HH:mm
  location: string;
  linkedRegistrationNumber: string | null;
  isPublished: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type Stage5Reference = {
  regNum: string | null;
  groom: string | null;
  bride: string | null;
  dateKey: string | null;
};

export type ParishDisplay =
  | { mode: "same"; text: string }
  | { mode: "both"; groom: string; bride: string }
  | { mode: "groom"; groom: string }
  | { mode: "bride"; bride: string };

export function getDateKeyInPontianak(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Pontianak",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

export function isValidDateKey(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

export function extractWeddingDateKey(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isValidDateKey(trimmed) ? trimmed : null;
  }
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
    const key = trimmed.slice(0, 10);
    return isValidDateKey(key) ? key : null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return getDateKeyInPontianak(parsed);
}

export function dateKeyToEpochDay(dateKey: string): number | null {
  if (!isValidDateKey(dateKey)) return null;
  const [y, m, d] = dateKey.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function epochDayToDateKey(epochDay: number): string {
  const d = new Date(epochDay * 86_400_000);
  const y = String(d.getUTCFullYear()).padStart(4, "0");
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getWeddingDiffDays(
  rawWeddingDate: string | null | undefined,
  todayKey?: string
): number | null {
  const wedKey = extractWeddingDateKey(rawWeddingDate);
  if (!wedKey) return null;
  const wedDay = dateKeyToEpochDay(wedKey);
  const refDay = dateKeyToEpochDay(todayKey ?? getDateKeyInPontianak());
  if (wedDay === null || refDay === null) return null;
  return wedDay - refDay;
}

export function getWeddingStage(
  rawWeddingDate: string | null | undefined,
  todayKey?: string
): WeddingStage {
  const diffDays = getWeddingDiffDays(rawWeddingDate, todayKey);
  if (diffDays === null) return "UNKNOWN";
  if (diffDays > 21) return "UPCOMING_HIDDEN";
  if (diffDays >= 15) return "FIRST";
  if (diffDays >= 8) return "SECOND";
  if (diffDays >= 1) return "THIRD";
  if (diffDays === 0) return "WEDDING_DAY";
  return "PAST";
}

export function getRevealDateKey(
  rawWeddingDate: string | null | undefined
): string | null {
  const wedKey = extractWeddingDateKey(rawWeddingDate);
  if (!wedKey) return null;
  const wedDay = dateKeyToEpochDay(wedKey);
  if (wedDay === null) return null;
  return epochDayToDateKey(wedDay - 21);
}

export function formatWeddingDateIndo(
  rawWeddingDate: string | null | undefined,
  monthFormat: "long" | "short" = "long"
): string {
  const dateKey = extractWeddingDateKey(rawWeddingDate);
  if (!dateKey) return "Belum ditentukan";
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("id-ID", {
    day: "numeric",
    month: monthFormat,
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatWeddingTimeIndo(
  preferredTime?: string | null,
  rawWeddingDate?: string | null
): string {
  if (preferredTime && preferredTime.trim()) {
    const cleaned = preferredTime.trim();
    if (/wib/i.test(cleaned)) return cleaned;
    const hm = /^(\d{1,2})[:.](\d{2})$/.exec(cleaned);
    if (hm) {
      return `${hm[1].padStart(2, "0")}:${hm[2]} WIB`;
    }
    return cleaned;
  }

  if (rawWeddingDate) {
    const m = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/.exec(
      rawWeddingDate.trim()
    );
    if (m) return `${m[1]} WIB`;
  }

  return "10:00 WIB";
}

export function formatWeddingParishes(
  groomParish?: string | null,
  brideParish?: string | null
): ParishDisplay | null {
  const g = (groomParish ?? "").trim().replace(/\s+/g, " ");
  const b = (brideParish ?? "").trim().replace(/\s+/g, " ");
  if (!g && !b) return null;
  if (g && b) {
    if (g.toLowerCase() === b.toLowerCase()) {
      return { mode: "same", text: g };
    }
    return { mode: "both", groom: g, bride: b };
  }
  if (g) return { mode: "groom", groom: g };
  return { mode: "bride", bride: b };
}

export function formatWeddingParishesPlain(
  groomParish?: string | null,
  brideParish?: string | null
): string | null {
  const info = formatWeddingParishes(groomParish, brideParish);
  if (!info) return null;
  if (info.mode === "same") return info.text;
  if (info.mode === "both") return `Pria: ${info.groom} / Wanita: ${info.bride}`;
  if (info.mode === "groom") return `Pria: ${info.groom}`;
  return `Wanita: ${info.bride}`;
}

export function normalizeCoupleName(name?: string | null): string {
  return (name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeRegNum(regNum?: string | null): string {
  return (regNum ?? "").trim().toUpperCase();
}

export function buildNameDateKeys(
  groomName?: string | null,
  brideName?: string | null,
  rawWeddingDate?: string | null
): string[] {
  const g = normalizeCoupleName(groomName);
  const b = normalizeCoupleName(brideName);
  const dateKey = extractWeddingDateKey(rawWeddingDate);
  if (!g || !b || !dateKey) return [];
  const k1 = `${g}|${b}|${dateKey}`;
  const k2 = `${b}|${g}|${dateKey}`;
  return k1 === k2 ? [k1] : [k1, k2];
}

export function parseManualWeddingRow(row: {
  id: string;
  title?: string | null;
  eventDate?: string | null;
  location?: string | null;
  body?: string | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}): ManualWeddingAnnouncement | null {
  let parsed: Partial<ManualWeddingBody> = {};
  if (row.body && row.body.trim().startsWith("{")) {
    try {
      parsed = JSON.parse(row.body) as Partial<ManualWeddingBody>;
    } catch {
      parsed = {};
    }
  }

  let groomName =
    typeof parsed.groomName === "string" ? parsed.groomName.trim() : "";
  let brideName =
    typeof parsed.brideName === "string" ? parsed.brideName.trim() : "";

  if ((!groomName || !brideName) && row.title && row.title.includes("&")) {
    const [left, ...rest] = row.title.split("&");
    groomName = groomName || left.trim();
    brideName = brideName || rest.join("&").trim();
  }

  const weddingDate = extractWeddingDateKey(row.eventDate) ?? "";
  if (!groomName || !brideName || !weddingDate) {
    return null;
  }

  const groomParish =
    typeof parsed.groomParish === "string" ? parsed.groomParish.trim() : "";
  const brideParish =
    typeof parsed.brideParish === "string" ? parsed.brideParish.trim() : "";
  const rawTime =
    typeof parsed.preferredWeddingTime === "string"
      ? parsed.preferredWeddingTime.trim()
      : "";
  const rawReg =
    typeof parsed.linkedRegistrationNumber === "string"
      ? parsed.linkedRegistrationNumber.trim().toUpperCase()
      : "";
  const rawLocation =
    typeof row.location === "string" && row.location.trim()
      ? row.location.trim()
      : DEFAULT_WEDDING_LOCATION;

  const toIso = (v?: string | Date | null): string | null => {
    if (!v) return null;
    return v instanceof Date ? v.toISOString() : String(v);
  };

  return {
    id: row.id,
    groomName,
    brideName,
    groomParish: groomParish || null,
    brideParish: brideParish || null,
    weddingDate,
    preferredWeddingTime: rawTime || null,
    location: rawLocation,
    linkedRegistrationNumber: rawReg || null,
    isPublished: parsed.isPublished !== false,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}
