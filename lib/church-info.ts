import { getSupabaseAdmin } from "./supabase-admin";

const SETTINGS_SLUG = "church-settings-v1";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 menit per isolate Worker

export interface ChurchInfo {
  name: string;
  address: string;
  phone: string;
  email: string;
  [key: string]: unknown;
}

export const DEFAULT_CHURCH_INFO: ChurchInfo = {
  name: "Katedral Santo Yosef Pontianak",
  address:
    "Jl. Pattimura Indah No. 195, Darat Sekip, Kec. Pontianak Kota, Kota Pontianak, Kalimantan Barat 78011",
  phone: "+62 851-7544-7819",
  email: "skrt.kat.ptk@gmail.com",
};

let cachedSettings: Record<string, unknown> | null | undefined = undefined;
let cacheExpiresAt = 0;

export function invalidateChurchInfoCache() {
  cachedSettings = undefined;
  cacheExpiresAt = 0;
}

export async function getChurchSettings(): Promise<Record<string, unknown> | null> {
  const now = Date.now();
  if (cachedSettings !== undefined && now < cacheExpiresAt) {
    return cachedSettings;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("contents")
      .select("body")
      .eq("slug", SETTINGS_SLUG)
      .limit(1);

    if (error) {
      console.error("getChurchSettings error:", error);
      return cachedSettings ?? null;
    }

    if (!data || data.length === 0) {
      cachedSettings = null;
      cacheExpiresAt = now + CACHE_TTL_MS;
      return null;
    }

    const parsed = JSON.parse(
      (data[0] as { body?: string | null }).body ?? "{}"
    ) as Record<string, unknown>;
    cachedSettings = parsed;
    cacheExpiresAt = now + CACHE_TTL_MS;
    return parsed;
  } catch (err) {
    console.error("getChurchSettings exception:", err);
    return cachedSettings ?? null;
  }
}

export async function getChurchInfo(): Promise<ChurchInfo> {
  const settings = await getChurchSettings();
  if (!settings) return DEFAULT_CHURCH_INFO;

  return {
    ...DEFAULT_CHURCH_INFO,
    ...settings,
    name:
      typeof settings.name === "string" && settings.name
        ? settings.name
        : DEFAULT_CHURCH_INFO.name,
    address:
      typeof settings.address === "string" && settings.address
        ? settings.address
        : DEFAULT_CHURCH_INFO.address,
    phone:
      typeof settings.phone === "string" && settings.phone
        ? settings.phone
        : DEFAULT_CHURCH_INFO.phone,
    email:
      typeof settings.email === "string" && settings.email
        ? settings.email
        : DEFAULT_CHURCH_INFO.email,
  };
}
