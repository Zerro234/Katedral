import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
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

  return (
    <WartaFlipbook
      key={item.id}
      title={item.title}
      dateLabel={formatWartaDateIndo(item.publishedDate, { uppercase: true })}
      pdfUrl={item.pdfUrl}
      summary={item.summary}
    />
  );
}
