import type { Metadata } from "next";
import { db } from "@/lib/db";
import { contents } from "@/lib/db/schema";
import { inArray, desc } from "drizzle-orm";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import BeritaListClient from "./BeritaListClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Berita & Pengumuman",
  description:
    "Informasi terbaru seputar kegiatan, agenda paroki, dan pengumuman sakramen Paroki Katedral Santo Yosef Pontianak.",
};

function createExcerpt(rawBody: string | null, maxLength = 220): string {
  if (!rawBody) return "";
  let html = rawBody;

  if (rawBody.trimStart().startsWith("{")) {
    try {
      const parsed = JSON.parse(rawBody);
      if (parsed && typeof parsed === "object" && "html" in parsed) {
        html = String(parsed.html || "");
      }
    } catch {
      html = rawBody;
    }
  }

  const cleaned = html
    .replace(/<img\b[^>]*>/gi, " ")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trimEnd()}…`;
}

function formatDateWib(date: Date | string | null): string {
  if (!date) return "-";
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Pontianak",
  });
}

export default async function BeritaPage() {
  const rows = await db
    .select({
      id: contents.id,
      title: contents.title,
      slug: contents.slug,
      body: contents.body,
      imageUrl: contents.imageUrl,
      createdAt: contents.createdAt,
      category: contents.category,
    })
    .from(contents)
    .where(inArray(contents.type, ["NEWS", "ANNOUNCEMENT"]))
    .orderBy(desc(contents.createdAt));

  const allNews = rows.map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: createExcerpt(row.body),
    imageUrl: row.imageUrl,
    formattedDate: formatDateWib(row.createdAt),
    category: row.category,
  }));

  return (
    <div className="min-h-screen" style={{ background: "#FAF7F2" }}>
      {/* Header */}
      <div className="py-16" style={{ background: "#F5F0E8", borderBottom: "1px solid #E8E0D0" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <ScrollReveal direction="none">
            <p className="section-label mb-3">Paroki Katedral Santo Yosef</p>
            <h1
              className="text-5xl md:text-6xl font-bold mb-4"
              style={{ fontFamily: "var(--font-cormorant)", color: "#2C1F14" }}
            >
              Berita &amp; Pengumuman
            </h1>
            <p className="text-[16px] max-w-xl mx-auto" style={{ color: "#6B5744" }}>
              Informasi terbaru seputar kegiatan, agenda paroki, dan pengumuman sakramen.
            </p>
          </ScrollReveal>
        </div>
      </div>

      <ScrollReveal delay={100}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <BeritaListClient allNews={allNews} />
        </div>
      </ScrollReveal>
    </div>
  );
}
