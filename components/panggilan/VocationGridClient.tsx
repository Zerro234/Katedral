"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import type { VocationItem } from "@/lib/panggilan-utils";

export function VocationGridClient({ items }: { items: VocationItem[] }) {
  const [selectedCategory, setSelectedCategory] = useState<string>("SEMUA");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === "SEMUA") return items;
    return items.filter((item) => item.category === selectedCategory);
  }, [items, selectedCategory]);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E8E0D0] bg-white px-6 py-16 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#2C1F14] text-[#D4AF37]">
          <Compass size={26} />
        </div>
        <h2
          className="text-2xl font-bold text-[#2C1F14]"
          style={{ fontFamily: "var(--font-cormorant)" }}
        >
          Daftar Ordo &amp; Biara Sedang Dipersiapkan
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#6B5744]">
          Informasi komunitas, kongregasi, dan rumah bina panggilan akan segera ditampilkan di sini. Silakan hubungi sekretariat paroki untuk pendampingan awal.
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Header jumlah & filter kategori */}
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#B8960C]">
            Direktori Panggilan
          </p>
          <h2
            className="mt-1 text-3xl md:text-4xl font-bold text-[#2C1F14]"
            style={{ fontFamily: "var(--font-cormorant)" }}
          >
            Ordo, Biara &amp; Komunitas
          </h2>
        </div>

        <p className="text-xs font-medium text-[#7A6855]">
          Menampilkan <strong className="text-[#2C1F14]">{filteredItems.length}</strong> profil panggilan
        </p>
      </div>

      {categories.length >= 2 && (
        <div className="mb-8 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("SEMUA")}
            className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
              selectedCategory === "SEMUA"
                ? "border-[#2C1F14] bg-[#2C1F14] text-[#FAF7F2]"
                : "border-[#DDD5C7] bg-white text-[#6B5744] hover:border-[#B8960C] hover:text-[#2C1F14]"
            }`}
          >
            Semua ({items.length})
          </button>
          {categories.map((cat) => {
            const count = items.filter((it) => it.category === cat).length;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "border-[#2C1F14] bg-[#2C1F14] text-[#FAF7F2]"
                    : "border-[#DDD5C7] bg-white text-[#6B5744] hover:border-[#B8960C] hover:text-[#2C1F14]"
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Grid kartu kontras terkontrol */}
      <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
        {filteredItems.map((item) => (
          <Link
            key={item.id}
            prefetch={false}
            href={`/panggilan/${item.slug}`}
            className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8E0D0] bg-white shadow-[0_2px_12px_rgba(44,31,20,0.05)] transition-all duration-300 hover:-translate-y-1 hover:border-[#B8960C]/60 hover:shadow-[0_14px_30px_rgba(44,31,20,0.12)]"
          >
            {/* Wadah foto sampul rasio 4:3 */}
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#2C1F14]">
              {item.imageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#3A291C] to-[#21160E] text-[#D4AF37]">
                  <Compass size={34} strokeWidth={1.5} />
                  <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#FAF7F2]/60">
                    Portal Panggilan
                  </span>
                </div>
              )}

              {/* Subtle bottom scrim */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#2C1F14]/55 to-transparent" />

              {item.category && (
                <span className="absolute left-3.5 top-3.5 rounded-full border border-[#D4AF37]/40 bg-[#2C1F14]/85 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F4E3A5] backdrop-blur-sm">
                  {item.category}
                </span>
              )}
            </div>

            {/* Body kartu */}
            <div className="flex flex-1 flex-col p-6">
              <h3
                className="text-[24px] font-bold leading-snug text-[#2C1F14] transition-colors group-hover:text-[#9A7A00]"
                style={{ fontFamily: "var(--font-cormorant)" }}
              >
                {item.title}
              </h3>

              {item.summary && (
                <p className="mt-2.5 line-clamp-2 text-[13.5px] leading-relaxed text-[#6B5744]">
                  {item.summary}
                </p>
              )}

              <div className="mt-auto flex items-center justify-between border-t border-[#EFE8DC] pt-4 mt-6">
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8A6D08]">
                  Lihat Profil
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E0D0] bg-[#FAF7F2] text-[#B8960C] transition-all duration-300 group-hover:border-[#2C1F14] group-hover:bg-[#2C1F14] group-hover:text-[#D4AF37]">
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
