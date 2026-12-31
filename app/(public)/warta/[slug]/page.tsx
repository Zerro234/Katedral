import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { ArrowLeft, BookOpen } from "lucide-react";
import { WartaFlipbook } from "@/components/WartaFlipbook";
import {
  WARTA_TYPE,
  formatWartaDateIndo,
  parseWartaRow,
  type RawContentRow,
  type WartaItem,
} from "@/lib/warta-utils";

export const dynamic = "force-dynamic";

async function getBuletinBySlug(slug: string): Promise<WartaItem | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("contents")
    .select("id, type, title, slug, body, imageUrl, eventDate, isPublished, createdAt, updatedAt")
    .eq("type", WARTA_TYPE)
    .eq("slug", slug)
    .eq("isPublished", true)
    .maybeSingle();

  if (error || !data) return null;
  return parseWartaRow(data as RawContentRow);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = await getBuletinBySlug(slug);
  if (!item) {
    return { title: "Buletin Tidak Ditemukan" };
  }
  return {
    title: item.title,
    description:
      item.summary ||
      `${item.title} (${formatWartaDateIndo(item.publishedDate)}) — Buletin dan warta mingguan Paroki Katedral Santo Yosef Pontianak.`,
  };
}

export default async function WartaDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = await getBuletinBySlug(slug);
  if (!item) {
    notFound();
  }

  if (item.pages.length === 0) {
    return (
      <div className="min-h-[calc(100vh-72px)] bg-[#1E150F] text-[#FAF7F2] flex items-center justify-center p-6">
        <div className="max-w-lg w-full p-8 rounded-2xl bg-[#2C1F14] border border-[#E2C25E]/30 text-center">
          <BookOpen className="h-9 w-9 text-[#E2C25E] mx-auto mb-3" />
          <h1
            className="text-2xl font-bold mb-2"
            style={{ fontFamily: "var(--font-cormorant)" }}
          >
            Edisi Sedang Diperbarui
          </h1>
          <p className="text-sm text-[#FAF7F2]/75 leading-relaxed mb-6">
            Edisi buletin ini masih menggunakan format lama dan sedang dikonversi ke format halaman baru. Silakan kembali beberapa saat lagi.
          </p>
          <Link
            href="/warta"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#1A110B] text-sm font-bold hover:bg-[#E2C25E] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali ke Daftar Buletin
          </Link>
        </div>
      </div>
    );
  }

  return (
    <WartaFlipbook
      key={item.id}
      title={item.title}
      dateLabel={formatWartaDateIndo(item.publishedDate, { uppercase: true })}
      pages={item.pages}
      aspectRatio={item.aspectRatio}
      summary={item.summary}
    />
  );
}
