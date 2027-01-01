import Link from "next/link";
import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { ArrowRight, BookOpen } from "lucide-react";
import { db } from "@/lib/db";
import { contents } from "@/lib/db/schema";
import {
  VOCATION_BANNER_PATH,
  VOCATION_HEADER,
  VOCATION_TYPE,
  parseVocationRow,
  sortVocationItems,
} from "@/lib/panggilan-utils";
import { VocationGridClient } from "@/components/panggilan/VocationGridClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portal Panggilan | Katedral Santo Yosef Pontianak",
  description: VOCATION_HEADER.subtitle,
  openGraph: {
    title: "Portal Panggilan | Katedral Santo Yosef Pontianak",
    description: VOCATION_HEADER.subtitle,
    url: "https://www.katedralpontianak.com/panggilan",
    siteName: "Katedral Santo Yosef Pontianak",
    type: "website",
  },
};

export default async function PortalPanggilanPage() {
  const rows = await db
    .select({
      id: contents.id,
      type: contents.type,
      title: contents.title,
      slug: contents.slug,
      body: contents.body,
      imageUrl: contents.imageUrl,
      imageCaption: contents.imageCaption,
      author: contents.author,
      location: contents.location,
      isPublished: contents.isPublished,
      createdAt: contents.createdAt,
      updatedAt: contents.updatedAt,
    })
    .from(contents)
    .where(and(eq(contents.type, VOCATION_TYPE), eq(contents.isPublished, true)));

  const items = sortVocationItems(
    rows
      .map((row) => parseVocationRow(row))
      .filter((x): x is NonNullable<typeof x> => x !== null)
  );

  return (
    <div className="min-h-screen bg-[#FAF7F2] pt-[72px]">
      {/* ── Hero Banner Kontras Terkontrol (dikunci di kode) ── */}
      <section className="relative overflow-hidden bg-[#2C1F14]">
        {/* Ilustrasi Banner Katolik */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={VOCATION_BANNER_PATH}
          alt="Ilustrasi Portal Panggilan Katedral Santo Yosef"
          className="absolute inset-0 h-full w-full object-cover object-right md:object-center opacity-90"
        />

        {/* Scrim gradien kiri → kanan agar teks sangat kontras & simbol kanan tetap bersinar */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(28,19,12,0.95) 0%, rgba(44,31,20,0.86) 46%, rgba(44,31,20,0.38) 78%, rgba(44,31,20,0.22) 100%)",
          }}
        />
        <div className="pointer-events-none absolute inset-0 bg-[#1F150D]/45 md:bg-transparent" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-3">
              <span className="h-px w-8 bg-[#D4AF37]" />
              <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#E6C86E]">
                {VOCATION_HEADER.eyebrow}
              </span>
            </div>

            <h1
              className="text-4xl font-bold leading-[1.08] text-[#FAF7F2] sm:text-5xl lg:text-[58px]"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              {VOCATION_HEADER.title}
            </h1>

            <p className="mt-5 text-[15px] leading-[1.8] text-[#EFE5D5] sm:text-[16px]">
              {VOCATION_HEADER.subtitle}
            </p>

            {/* Kutipan Ayat Injil */}
            <blockquote className="mt-7 rounded-r-xl border-l-2 border-[#D4AF37] bg-[#1D140D]/55 px-5 py-4 backdrop-blur-[2px]">
              <p
                className="text-[19px] italic leading-relaxed text-[#FAF3E2] sm:text-[21px]"
                style={{ fontFamily: "var(--font-cormorant)" }}
              >
                &ldquo;{VOCATION_HEADER.scriptureQuote}&rdquo;
              </p>
              <footer className="mt-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#E6C86E]">
                <BookOpen size={13} />
                <span>{VOCATION_HEADER.scriptureRef}</span>
              </footer>
            </blockquote>
          </div>
        </div>

        {/* Garis emas halus pemisah ke bagian krem */}
        <div className="relative z-10 h-px w-full bg-gradient-to-r from-transparent via-[#B8960C]/80 to-transparent" />
      </section>

      {/* ── Daftar Ordo & Biara ── */}
      <main className="mx-auto max-w-7xl px-4 py-14 sm:px-6 md:py-16 lg:px-8">
        <VocationGridClient items={items} />
      </main>

      {/* ── Ajakan Pendampingan (Kontras Gelap Penutup) ── */}
      <section className="border-t border-[#B8960C]/25 bg-[#2C1F14]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center lg:px-8">
          <div className="max-w-xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#E6C86E]">
              Pendampingan Panggilan
            </p>
            <h2
              className="mt-1.5 text-2xl font-bold text-[#FAF7F2] sm:text-3xl"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              Ingin berdiskusi atau mencari arah panggilan?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#D8CBB8]">
              Jangan ragu menghubungi sekretariat Paroki Katedral Santo Yosef Pontianak untuk informasi awal maupun jadwal perjumpaan dengan pastor paroki.
            </p>
          </div>

          <Link
            prefetch={false}
            href="/kontak"
            className="inline-flex flex-shrink-0 items-center gap-2 rounded-lg border border-[#D4AF37] bg-[#B8960C] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#9A7A00]"
          >
            Hubungi Sekretariat
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
