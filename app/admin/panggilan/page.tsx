import Link from "next/link";
import { eq } from "drizzle-orm";
import { Compass, ExternalLink, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { contents } from "@/lib/db/schema";
import {
  VOCATION_TYPE,
  parseVocationRow,
  sortVocationItems,
} from "@/lib/panggilan-utils";
import { VocationAdminTableClient } from "@/components/admin/VocationAdminTableClient";

export const dynamic = "force-dynamic";

export default async function AdminPortalPanggilanPage() {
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
    .where(eq(contents.type, VOCATION_TYPE));

  const items = sortVocationItems(
    rows
      .map((row) => parseVocationRow(row))
      .filter((x): x is NonNullable<typeof x> => x !== null)
  );

  const publishedCount = items.filter((i) => i.isPublished).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[#B8960C]">
            <Compass size={18} />
            <span className="text-[11px] font-bold uppercase tracking-[0.2em]">
              Kelola Halaman Publik
            </span>
          </div>
          <h1
            className="mt-1 text-3xl font-bold text-[#2C1F14]"
            style={{ fontFamily: "var(--font-cormorant)" }}
          >
            Portal Panggilan
          </h1>
          <p className="mt-1 text-xs text-[#7A6855]">
            Total {items.length} entri · {publishedCount} tayang ·{" "}
            {items.length - publishedCount} draf. Banner utama dan ayat Injil dikunci rapi di kode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            prefetch={false}
            href="/panggilan"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD8D0] bg-white px-4 py-2.5 text-xs font-bold text-[#6B5744] hover:border-[#B8960C] hover:text-[#2C1F14]"
          >
            <ExternalLink size={14} />
            Lihat Halaman Publik
          </Link>
          <Link
            prefetch={false}
            href="/admin/panggilan/tambah"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#B8960C] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#9A7A00]"
          >
            <Plus size={15} />
            Tambah Ordo / Biara
          </Link>
        </div>
      </div>

      <VocationAdminTableClient initialItems={items} />
    </div>
  );
}
