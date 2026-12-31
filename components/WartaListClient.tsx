"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, FileText, Search } from "lucide-react";
import {
  formatFileSize,
  formatWartaDateIndo,
  type WartaItem,
} from "@/lib/warta-utils";

interface WartaListClientProps {
  items: WartaItem[];
}

export function WartaListClient({ items }: WartaListClientProps) {
  const [search, setSearch] = useState("");
  const [selectedYear, setSelectedYear] = useState("ALL");
  const [visibleCount, setVisibleCount] = useState(12);

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const y = item.publishedDate.slice(0, 4);
      if (/^\d{4}$/.test(y)) set.add(y);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [items]);

  const newestId = items[0]?.id ?? null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedYear !== "ALL" && !item.publishedDate.startsWith(selectedYear)) {
        return false;
      }
      if (!q) return true;
      const dateText = formatWartaDateIndo(item.publishedDate).toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        (item.editionNumber ?? "").toLowerCase().includes(q) ||
        (item.summary ?? "").toLowerCase().includes(q) ||
        dateText.includes(q)
      );
    });
  }, [items, search, selectedYear]);

  const visibleItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  return (
    <div className="w-full">
      {/* Toolbar Cari & Filter Tahun */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9C8B7A]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleCount(12);
            }}
            placeholder="Cari nomor edisi, judul buletin, atau tanggal..."
            className="w-full pl-11 pr-4 py-3 rounded-full bg-white border border-[#E8E0D0] text-sm text-[#2C1F14] placeholder:text-[#9C8B7A] focus:outline-none focus:border-[#B8960C] focus:ring-2 focus:ring-[#B8960C]/15 transition-all"
          />
        </div>

        {years.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedYear("ALL");
                setVisibleCount(12);
              }}
              className={`px-4 py-2 rounded-full text-xs font-semibold tracking-wider uppercase border transition-colors cursor-pointer ${
                selectedYear === "ALL"
                  ? "bg-[#2C1F14] text-[#FAF7F2] border-[#2C1F14]"
                  : "bg-white text-[#6B5744] border-[#E8E0D0] hover:border-[#B8960C] hover:text-[#2C1F14]"
              }`}
            >
              Semua
            </button>
            {years.map((year) => (
              <button
                key={year}
                type="button"
                onClick={() => {
                  setSelectedYear(year);
                  setVisibleCount(12);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold tracking-wider uppercase border transition-colors cursor-pointer ${
                  selectedYear === year
                    ? "bg-[#2C1F14] text-[#FAF7F2] border-[#2C1F14]"
                    : "bg-white text-[#6B5744] border-[#E8E0D0] hover:border-[#B8960C] hover:text-[#2C1F14]"
                }`}
              >
                {year}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Daftar Edisi Editorial */}
      {visibleItems.length > 0 ? (
        <>
          <div className="border-t border-[#E8E0D0]">
            {visibleItems.map((item) => {
              const isNewest =
                item.id === newestId && selectedYear === "ALL" && !search.trim();
              const sizeLabel = formatFileSize(item.fileSize);
              const metaParts: string[] = [];
              if (item.pageCount) metaParts.push(`${item.pageCount} halaman`);
              if (sizeLabel) metaParts.push(sizeLabel);

              return (
                <Link
                  key={item.id}
                  href={`/warta/${item.slug}`}
                  className="group grid grid-cols-1 md:grid-cols-[220px_1fr_auto] items-start md:items-center gap-3 md:gap-8 py-6 md:py-7 px-3 sm:px-5 border-b border-[#E8E0D0] hover:bg-[#FAF7F2] transition-colors duration-200"
                >
                  {/* Tanggal Kiri */}
                  <div className="flex flex-wrap items-center gap-2.5 md:flex-col md:items-start md:gap-1.5">
                    <time
                      dateTime={item.publishedDate}
                      className="font-sans text-[12px] font-bold uppercase tracking-[0.14em] text-[#8A6D07]"
                    >
                      {formatWartaDateIndo(item.publishedDate, { uppercase: true })}
                    </time>
                    {isNewest && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.16em] bg-[#2C1F14] text-[#E2C25E]">
                        Terbaru
                      </span>
                    )}
                  </div>

                  {/* Judul & Info Tengah */}
                  <div className="min-w-0">
                    <h2
                      className="text-[24px] sm:text-[28px] md:text-[32px] font-bold leading-[1.18] text-[#2C1F14] group-hover:text-[#8A6D07] transition-colors lining-nums"
                      style={{ fontFamily: "var(--font-cormorant)" }}
                    >
                      {item.title}
                    </h2>
                    {item.summary && (
                      <p className="text-sm text-[#6B5744] mt-1.5 line-clamp-2 leading-relaxed">
                        {item.summary}
                      </p>
                    )}
                    {metaParts.length > 0 && (
                      <p className="mt-2 text-xs text-[#9C8B7A] flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-[#B8960C]" />
                        <span>{metaParts.join(" · ")}</span>
                      </p>
                    )}
                  </div>

                  {/* Panah Kanan */}
                  <div className="flex items-center justify-between md:justify-end pt-1 md:pt-0">
                    <span className="md:hidden text-xs font-semibold uppercase tracking-[0.14em] text-[#8A6D07]">
                      Baca Buletin
                    </span>
                    <ArrowRight className="h-5 w-5 text-[#9C8B7A] group-hover:text-[#8A6D07] group-hover:translate-x-1.5 transition-all duration-200 shrink-0" />
                  </div>
                </Link>
              );
            })}
          </div>

          {hasMore && (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 12)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full border border-[#E8E0D0] bg-white text-sm font-semibold text-[#8A6D07] hover:bg-[#FAF7F2] hover:border-[#B8960C] transition-colors cursor-pointer"
              >
                Tampilkan Lebih Banyak <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="py-20 text-center bg-[#FAF7F2] rounded-2xl border border-[#E8E0D0] px-6">
          <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-white border border-[#E8E0D0] flex items-center justify-center">
            <FileText className="h-7 w-7 text-[#B8960C]/70" />
          </div>
          <h3
            className="text-2xl font-bold text-[#2C1F14] mb-2"
            style={{ fontFamily: "var(--font-cormorant)" }}
          >
            {items.length === 0 ? "Belum Ada Buletin" : "Buletin Tidak Ditemukan"}
          </h3>
          <p className="text-sm text-[#6B5744] max-w-md mx-auto leading-relaxed">
            {items.length === 0
              ? "Edisi warta dan buletin mingguan Paroki Katedral Santo Yosef akan segera dipublikasikan di halaman ini."
              : "Tidak ada edisi yang cocok dengan kata kunci atau filter tahun yang dipilih."}
          </p>
        </div>
      )}
    </div>
  );
}
