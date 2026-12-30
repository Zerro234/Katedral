import { getSupabaseAdmin } from "./supabase-admin";
import {
  DEFAULT_WEDDING_LOCATION,
  buildNameDateKeys,
  normalizeRegNum,
  parseManualWeddingRow,
} from "./wedding-utils";

const CACHE_TTL_MS = 60 * 1000; // 60 detik per isolate Worker

export type HomeNewsRow = {
  id: string;
  title: string;
  slug: string | null;
  imageUrl: string | null;
  category: string | null;
  createdAt: Date | string | null;
};

export type HomeAgendaRow = {
  id: string;
  title: string;
  slug: string | null;
  eventDate: string | null;
  createdAt: Date | string | null;
  location: string | null;
};

export type HomeMassRow = {
  category: string | null;
  title: string;
  eventDate: string | null;
};

export type Stage5WeddingRow = {
  id?: string;
  groomName: string | null;
  brideName: string | null;
  groomParish?: string | null;
  brideParish?: string | null;
  weddingDate: string | null;
  couplePhoto: string | null;
  preferredWeddingTime: string | null;
  location?: string | null;
  source?: "auto" | "manual";
};

export type HomePageData = {
  latestNews: HomeNewsRow[];
  upcomingAgendas: HomeAgendaRow[];
  allMasses: HomeMassRow[];
  allStage5Weddings: Stage5WeddingRow[];
};

let cachedData: HomePageData | null = null;
let cacheExpiresAt = 0;
let cacheVersion = 0;

export function invalidateHomeCache() {
  cacheVersion += 1;
  cachedData = null;
  cacheExpiresAt = 0;
}

type AutoWeddingInternal = Stage5WeddingRow & {
  registrationNumber: string | null;
};

async function fetchStage5Weddings(
  supabase: ReturnType<typeof getSupabaseAdmin>
): Promise<AutoWeddingInternal[]> {
  const { data: apps, error: appsError } = await supabase
    .from("marriage_applications")
    .select("id, coupleProfileId, weddingDate, weddingLocation, hideFromAnnouncement")
    .in("currentStage", [5, 6])
    .eq("hideFromAnnouncement", false);

  if (appsError) throw appsError;
  if (!apps || apps.length === 0) return [];

  const profileIds = Array.from(
    new Set(
      apps
        .map((a) => (a as { coupleProfileId?: string | null }).coupleProfileId)
        .filter((id): id is string => Boolean(id))
    )
  );

  if (profileIds.length === 0) return [];

  const { data: profiles, error: profilesError } = await supabase
    .from("couple_profiles")
    .select(
      "id, registrationNumber, groomName, brideName, groomParish, brideParish, couplePhoto, preferredWeddingTime"
    )
    .in("id", profileIds);

  if (profilesError) throw profilesError;

  const profileMap = new Map<
    string,
    {
      registrationNumber: string | null;
      groomName: string | null;
      brideName: string | null;
      groomParish: string | null;
      brideParish: string | null;
      couplePhoto: string | null;
      preferredWeddingTime: string | null;
    }
  >();

  for (const p of profiles ?? []) {
    const row = p as {
      id: string;
      registrationNumber?: string | null;
      groomName?: string | null;
      brideName?: string | null;
      groomParish?: string | null;
      brideParish?: string | null;
      couplePhoto?: string | null;
      preferredWeddingTime?: string | null;
    };
    profileMap.set(row.id, {
      registrationNumber: row.registrationNumber ?? null,
      groomName: row.groomName ?? null,
      brideName: row.brideName ?? null,
      groomParish: row.groomParish ?? null,
      brideParish: row.brideParish ?? null,
      couplePhoto: row.couplePhoto ?? null,
      preferredWeddingTime: row.preferredWeddingTime ?? null,
    });
  }

  const result: AutoWeddingInternal[] = [];
  for (const a of apps) {
    const appRow = a as {
      id: string;
      coupleProfileId: string;
      weddingDate?: string | null;
      weddingLocation?: string | null;
    };
    const profile = profileMap.get(appRow.coupleProfileId);
    if (!profile) continue;
    result.push({
      id: `auto-${appRow.id}`,
      registrationNumber: profile.registrationNumber,
      groomName: profile.groomName,
      brideName: profile.brideName,
      groomParish: profile.groomParish,
      brideParish: profile.brideParish,
      weddingDate: appRow.weddingDate ?? null,
      couplePhoto: profile.couplePhoto,
      preferredWeddingTime: profile.preferredWeddingTime,
      location: appRow.weddingLocation?.trim() || DEFAULT_WEDDING_LOCATION,
      source: "auto",
    });
  }

  return result;
}

async function fetchManualWeddingAnnouncements(
  supabase: ReturnType<typeof getSupabaseAdmin>
) {
  const { data, error } = await supabase
    .from("contents")
    .select("id, title, eventDate, location, body, createdAt, updatedAt")
    .eq("type", "WEDDING_ANNOUNCEMENT");

  if (error) {
    console.error("fetchManualWeddingAnnouncements error:", error);
    return [];
  }

  return (data ?? [])
    .map((row) =>
      parseManualWeddingRow(
        row as {
          id: string;
          title?: string | null;
          eventDate?: string | null;
          location?: string | null;
          body?: string | null;
          createdAt?: string | null;
          updatedAt?: string | null;
        }
      )
    )
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
}

function mergeWeddingAnnouncements(
  autoItems: AutoWeddingInternal[],
  manualItems: Awaited<ReturnType<typeof fetchManualWeddingAnnouncements>>
): Stage5WeddingRow[] {
  const autoRegNums = new Set<string>();
  const autoNameDateKeys = new Set<string>();

  const merged: Stage5WeddingRow[] = autoItems.map((item) => {
    const reg = normalizeRegNum(item.registrationNumber);
    if (reg) autoRegNums.add(reg);
    for (const key of buildNameDateKeys(
      item.groomName,
      item.brideName,
      item.weddingDate
    )) {
      autoNameDateKeys.add(key);
    }

    return {
      id: item.id,
      groomName: item.groomName,
      brideName: item.brideName,
      groomParish: item.groomParish ?? null,
      brideParish: item.brideParish ?? null,
      weddingDate: item.weddingDate,
      couplePhoto: item.couplePhoto,
      preferredWeddingTime: item.preferredWeddingTime,
      location: item.location ?? DEFAULT_WEDDING_LOCATION,
      source: "auto",
    };
  });

  for (const m of manualItems) {
    if (!m.isPublished) continue;

    const linkedReg = normalizeRegNum(m.linkedRegistrationNumber);
    if (linkedReg && autoRegNums.has(linkedReg)) continue;

    const keys = buildNameDateKeys(m.groomName, m.brideName, m.weddingDate);
    if (keys.some((k) => autoNameDateKeys.has(k))) continue;

    merged.push({
      id: `manual-${m.id}`,
      groomName: m.groomName,
      brideName: m.brideName,
      groomParish: m.groomParish,
      brideParish: m.brideParish,
      weddingDate: m.weddingDate,
      couplePhoto: null,
      preferredWeddingTime: m.preferredWeddingTime,
      location: m.location || DEFAULT_WEDDING_LOCATION,
      source: "manual",
    });
  }

  return merged;
}

async function fetchFreshHomeData(): Promise<HomePageData> {
  const supabase = getSupabaseAdmin();

  const [newsRes, agendasRes, massesRes, autoWeddings, manualWeddings] =
    await Promise.all([
      supabase
        .from("contents")
        .select("id, title, slug, imageUrl, category, createdAt")
        .eq("type", "NEWS")
        .order("createdAt", { ascending: false })
        .limit(3),
      supabase
        .from("contents")
        .select("id, title, slug, type, eventDate, createdAt, location")
        .eq("category", "Pengumuman")
        .order("createdAt", { ascending: false })
        .limit(3),
      supabase
        .from("contents")
        .select("category, title, eventDate")
        .eq("type", "MASS_SCHEDULE"),
      fetchStage5Weddings(supabase),
      fetchManualWeddingAnnouncements(supabase),
    ]);

  if (newsRes.error) throw newsRes.error;
  if (agendasRes.error) throw agendasRes.error;
  if (massesRes.error) throw massesRes.error;

  const filteredAgendas = (agendasRes.data ?? [])
    .filter(
      (r) => (r as { type?: string | null }).type !== "WEDDING_ANNOUNCEMENT"
    )
    .map((r) => {
      const row = r as HomeAgendaRow;
      return {
        id: row.id,
        title: row.title,
        slug: row.slug,
        eventDate: row.eventDate,
        createdAt: row.createdAt,
        location: row.location,
      };
    });

  return {
    latestNews: (newsRes.data ?? []) as HomeNewsRow[],
    upcomingAgendas: filteredAgendas,
    allMasses: (massesRes.data ?? []) as HomeMassRow[],
    allStage5Weddings: mergeWeddingAnnouncements(autoWeddings, manualWeddings),
  };
}

export async function getHomePageData(): Promise<HomePageData> {
  const now = Date.now();
  if (cachedData && now < cacheExpiresAt) {
    return cachedData;
  }

  const versionAtStart = cacheVersion;
  try {
    const data = await fetchFreshHomeData();
    if (versionAtStart === cacheVersion) {
      cachedData = data;
      cacheExpiresAt = Date.now() + CACHE_TTL_MS;
    }
    return data;
  } catch (err) {
    console.error("getHomePageData error:", err);
    if (cachedData) {
      return cachedData;
    }
    throw err;
  }
}
