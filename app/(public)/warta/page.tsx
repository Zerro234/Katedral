import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import { WartaListClient } from "@/components/WartaListClient";
import {
  WARTA_TYPE,
  parseWartaRow,
  sortWartaDesc,
  type RawContentRow,
  type WartaItem,
} from "@/lib/warta-utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Buletin Katedral",
  description:
    "Kumpulan edisi warta dan buletin mingguan Paroki Katedral Santo Yosef Pontianak yang memuat informasi pelayanan, pengumuman umat, jadwal kegiatan, serta renungan iman.",
};

async function getPublishedBuletin(): Promise<WartaItem[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return [];

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("contents")
    .select("id, type, title, slug, body, imageUrl, eventDate, isPublished, createdAt, updatedAt")
    .eq("type", WARTA_TYPE)
    .eq("isPublished", true)
    .order("eventDate", { ascending: false });

  if (error || !data) {
    console.error("Failed loading public buletin:", error);
    return [];
  }

  return sortWartaDesc(
    (data as RawContentRow[])
      .map(parseWartaRow)
      .filter((item): item is WartaItem => item !== null)
  );
}

export default async function WartaPage() {
  const items = await getPublishedBuletin();

  return (
    <div className="min-h-screen bg-white">
      {/* Header selaras gaya Berita & Pengumuman + Jembatan Kata dari menu Warta */}
      <section className="bg-[#FAF7F2] border-b border-[#E8E0D0] py-16 md:py-20 px-4 sm:px-6 lg:px-8 text-center">
        <div className="max-w-3xl mx-auto">
          <span className="font-sans text-xs tracking-[0.25em] text-[#8A6D07] uppercase font-bold block mb-4">
            Warta Paroki &middot; Katedral Santo Yosef
          </span>
          <h1
            className="text-4xl sm:text-5xl md:text-6xl font-bold text-[#2C1F14] mb-5 leading-tight"
            style={{ fontFamily: "var(--font-cormorant)" }}
          >
            Buletin Katedral
          </h1>
          <p className="text-[#6B5744] text-base md:text-lg leading-relaxed max-w-2xl mx-auto">
            Kumpulan edisi warta dan buletin mingguan Paroki Katedral Santo Yosef Pontianak yang memuat informasi pelayanan, pengumuman umat, jadwal kegiatan, serta renungan iman.
          </p>
        </div>
      </section>

      {/* Daftar Edisi */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        <WartaListClient items={items} />
      </section>
    </div>
  );
}
