import { getSupabaseAdmin } from "./supabase-admin";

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
  groomName: string | null;
  brideName: string | null;
  weddingDate: string | null;
  couplePhoto: string | null;
  preferredWeddingTime: string | null;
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
let inflightPromise: Promise<HomePageData> | null = null;

export function invalidateHomeCache() {
  cacheVersion += 1;
  cachedData = null;
  cacheExpiresAt = 0;
  inflightPromise = null;
}

async function fetchStage5Weddings(
  supabase: ReturnType<typeof getSupabaseAdmin>
): Promise<Stage5WeddingRow[]> {
  const { data: apps, error: appsError } = await supabase
    .from("marriage_applications")
    .select("coupleProfileId, weddingDate")
    .eq("currentStage", 5);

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
    .select("id, groomName, brideName, couplePhoto, preferredWeddingTime")
    .in("id", profileIds);

  if (profilesError) throw profilesError;

  const profileMap = new Map<
    string,
    {
      groomName: string | null;
      brideName: string | null;
      couplePhoto: string | null;
      preferredWeddingTime: string | null;
    }
  >();

  for (const p of profiles ?? []) {
    const row = p as {
      id: string;
      groomName?: string | null;
      brideName?: string | null;
      couplePhoto?: string | null;
      preferredWeddingTime?: string | null;
    };
    profileMap.set(row.id, {
      groomName: row.groomName ?? null,
      brideName: row.brideName ?? null,
      couplePhoto: row.couplePhoto ?? null,
      preferredWeddingTime: row.preferredWeddingTime ?? null,
    });
  }

  const result: Stage5WeddingRow[] = [];
  for (const a of apps) {
    const appRow = a as {
      coupleProfileId: string;
      weddingDate?: string | null;
    };
    const profile = profileMap.get(appRow.coupleProfileId);
    if (!profile) continue; // setara innerJoin
    result.push({
      groomName: profile.groomName,
      brideName: profile.brideName,
      weddingDate: appRow.weddingDate ?? null,
      couplePhoto: profile.couplePhoto,
      preferredWeddingTime: profile.preferredWeddingTime,
    });
  }

  return result;
}

async function fetchFreshHomeData(): Promise<HomePageData> {
  const supabase = getSupabaseAdmin();

  const [newsRes, agendasRes, massesRes, allStage5Weddings] = await Promise.all([
    supabase
      .from("contents")
      .select("id, title, slug, imageUrl, category, createdAt")
      .eq("type", "NEWS")
      .order("createdAt", { ascending: false })
      .limit(3),
    supabase
      .from("contents")
      .select("id, title, slug, eventDate, createdAt, location")
      .eq("category", "Pengumuman")
      .order("createdAt", { ascending: false })
      .limit(3),
    supabase
      .from("contents")
      .select("category, title, eventDate")
      .eq("type", "MASS_SCHEDULE"),
    fetchStage5Weddings(supabase),
  ]);

  if (newsRes.error) throw newsRes.error;
  if (agendasRes.error) throw agendasRes.error;
  if (massesRes.error) throw massesRes.error;

  return {
    latestNews: (newsRes.data ?? []) as HomeNewsRow[],
    upcomingAgendas: (agendasRes.data ?? []) as HomeAgendaRow[],
    allMasses: (massesRes.data ?? []) as HomeMassRow[],
    allStage5Weddings,
  };
}

export async function getHomePageData(): Promise<HomePageData> {
  const now = Date.now();
  if (cachedData && now < cacheExpiresAt) {
    return cachedData;
  }

  if (inflightPromise) {
    return inflightPromise;
  }

  const versionAtStart = cacheVersion;
  const promise = fetchFreshHomeData()
    .then((data) => {
      if (versionAtStart === cacheVersion) {
        cachedData = data;
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
      }
      return data;
    })
    .catch((err) => {
      console.error("getHomePageData error:", err);
      if (cachedData) {
        return cachedData;
      }
      throw err;
    })
    .finally(() => {
      if (inflightPromise === promise) {
        inflightPromise = null;
      }
    });

  inflightPromise = promise;
  return promise;
}
