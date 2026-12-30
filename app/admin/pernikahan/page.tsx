import { getCachedSession } from "@/lib/session";
import { withScopedDb } from "@/lib/db";
import { coupleProfiles, marriageApplications } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  extractWeddingDateKey,
  getDateKeyInPontianak,
  parseManualWeddingRow,
  type Stage5Reference,
} from "@/lib/wedding-utils";
import PernikahanTableClient from "./PernikahanTableClient";
import PernikahanTabsClient from "./PernikahanTabsClient";

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function AdminPernikahanPage(props: Props) {
  const session = await getCachedSession();
  if (!session || session.user.role !== "ADMIN") return null;

  const searchParams = await props.searchParams;
  const initialTab = searchParams.tab === "manual" ? "manual" : "online";

  const supabase = getSupabaseAdmin();

  const [allApps, manualRes] = await Promise.all([
    withScopedDb((scopedDb) =>
      scopedDb
        .select({
          id: marriageApplications.id,
          currentStage: marriageApplications.currentStage,
          weddingDate: marriageApplications.weddingDate,
          hideFromAnnouncement: marriageApplications.hideFromAnnouncement,
          regNum: coupleProfiles.registrationNumber,
          groom: coupleProfiles.groomName,
          bride: coupleProfiles.brideName,
          createdAt: marriageApplications.createdAt,
          isReregistration: marriageApplications.isReregistration,
        })
        .from(marriageApplications)
        .leftJoin(
          coupleProfiles,
          eq(marriageApplications.coupleProfileId, coupleProfiles.id)
        )
        .orderBy(desc(marriageApplications.createdAt))
    ),
    supabase
      .from("contents")
      .select("id, title, eventDate, location, body, createdAt, updatedAt")
      .eq("type", "WEDDING_ANNOUNCEMENT")
      .order("eventDate", { ascending: false }),
  ]);

  if (manualRes.error) {
    console.error("AdminPernikahanPage manual fetch error:", manualRes.error);
  }

  const serialized = allApps.map((a) => ({
    ...a,
    weddingDate: a.weddingDate ? String(a.weddingDate) : null,
    createdAt: a.createdAt ? a.createdAt.toISOString() : null,
    isReregistration: a.isReregistration ?? false,
  }));

  const stage5Refs: Stage5Reference[] = allApps
    .filter((a) => (a.currentStage === 5 || a.currentStage === 6) && !a.hideFromAnnouncement)
    .map((a) => ({
      regNum: a.regNum,
      groom: a.groom,
      bride: a.bride,
      dateKey: extractWeddingDateKey(a.weddingDate ? String(a.weddingDate) : null),
    }));

  const manualItems = (manualRes.data ?? [])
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

  const todayKey = getDateKeyInPontianak();

  return (
    <div className="space-y-4 max-w-7xl mx-auto page-fade">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between md:items-end gap-4 mb-4">
        <div>
          <p className="section-label mb-2">Panel Admin</p>
          <h1
            className="text-[32px] font-bold leading-tight"
            style={{ fontFamily: "var(--font-cormorant)", color: "#2C1F14" }}
          >
            Data Pernikahan
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "#9C8B7A" }}>
            Kelola pendaftaran calon pengantin dan pengumuman perkawinan manual.
          </p>
        </div>
      </div>

      <PernikahanTabsClient
        onlineCount={serialized.length}
        onlineTable={<PernikahanTableClient apps={serialized} />}
        manualItems={manualItems}
        stage5Refs={stage5Refs}
        todayKey={todayKey}
        initialTab={initialTab}
      />
    </div>
  );
}
