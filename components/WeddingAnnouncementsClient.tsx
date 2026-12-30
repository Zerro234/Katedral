"use client";

import { useState, useMemo } from "react";
import {
  Search,
  CalendarDays,
  MapPin,
  Share2,
  Clock,
  Church,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_WEDDING_LOCATION,
  extractWeddingDateKey,
  formatWeddingDateIndo,
  formatWeddingParishes,
  formatWeddingParishesPlain,
  formatWeddingTimeIndo,
  getDateKeyInPontianak,
  getWeddingStage,
  type WeddingStage,
} from "@/lib/wedding-utils";

type Wedding = {
  id?: string;
  groomName: string | null;
  brideName: string | null;
  groomParish?: string | null;
  brideParish?: string | null;
  weddingDate: string | null;
  preferredWeddingTime?: string | null;
  couplePhoto?: string | null;
  location?: string | null;
  source?: "auto" | "manual";
};

interface WeddingAnnouncementsClientProps {
  weddings: Wedding[];
}

type ActiveStage = "FIRST" | "SECOND" | "THIRD" | "WEDDING_DAY";

const GROUP_CONFIG: {
  stage: ActiveStage;
  label: string;
  textColor: string;
  accentColor: string;
}[] = [
  {
    stage: "FIRST",
    label: "Pengumuman Pertama",
    textColor: "#3D2B1F",
    accentColor: "#B8960C",
  },
  {
    stage: "SECOND",
    label: "Pengumuman Kedua",
    textColor: "#3D2B1F",
    accentColor: "#9A7A00",
  },
  {
    stage: "THIRD",
    label: "Pengumuman Ketiga",
    textColor: "#8B3A3A",
    accentColor: "#8B3A3A",
  },
  {
    stage: "WEDDING_DAY",
    label: "Hari Pemberkatan",
    textColor: "#7C6206",
    accentColor: "#B8960C",
  },
];

const STAGE_ORDER: Record<ActiveStage, number> = {
  FIRST: 1,
  SECOND: 2,
  THIRD: 3,
  WEDDING_DAY: 4,
};

function getSearchStageLabel(stage: WeddingStage): {
  text: string;
  className: string;
} | null {
  switch (stage) {
    case "FIRST":
      return {
        text: "Pengumuman Pertama",
        className: "text-[#7C6206] bg-[#FAF4E0] border-[#E5D399]",
      };
    case "SECOND":
      return {
        text: "Pengumuman Kedua",
        className: "text-[#6E5400] bg-[#FDF3D0] border-[#DFC066]",
      };
    case "THIRD":
      return {
        text: "Pengumuman Ketiga",
        className: "text-[#8B3A3A] bg-[#FAEDED] border-[#E5C1C1]",
      };
    case "WEDDING_DAY":
      return {
        text: "Hari Pemberkatan",
        className: "text-[#FAF7F2] bg-[#2C1F14] border-[#2C1F14]",
      };
    case "PAST":
      return {
        text: "Telah Berlangsung",
        className: "text-[#9C8B7A] bg-[#F5F0E8] border-[#E8E0D0]",
      };
    default:
      return null;
  }
}

export function WeddingAnnouncementsClient({
  weddings,
}: WeddingAnnouncementsClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(6);

  const isSearching = searchQuery.trim() !== "";
  const todayKey = useMemo(() => getDateKeyInPontianak(), []);

  const displayList = useMemo(() => {
    const enriched = weddings
      .map((w, idx) => {
        const dateKey = extractWeddingDateKey(w.weddingDate);
        const stage = getWeddingStage(w.weddingDate, todayKey);
        return {
          ...w,
          itemKey:
            w.id ||
            `${w.groomName ?? ""}-${w.brideName ?? ""}-${dateKey ?? idx}`,
          dateKey: dateKey ?? "",
          stage,
        };
      })
      .filter(
        (w) => w.stage !== "UNKNOWN" && w.stage !== "UPCOMING_HIDDEN"
      );

    if (!isSearching) {
      return enriched
        .filter(
          (w): w is typeof w & { stage: ActiveStage } =>
            w.stage === "FIRST" ||
            w.stage === "SECOND" ||
            w.stage === "THIRD" ||
            w.stage === "WEDDING_DAY"
        )
        .sort((a, b) => {
          const stageDiff = STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage];
          if (stageDiff !== 0) return stageDiff;
          const dateDiff = a.dateKey.localeCompare(b.dateKey);
          if (dateDiff !== 0) return dateDiff;
          return (a.groomName ?? "").localeCompare(b.groomName ?? "", "id");
        });
    }

    const q = searchQuery.trim().toLowerCase();
    return enriched
      .filter((w) => {
        const combined = `${w.groomName ?? ""} & ${w.brideName ?? ""}`.toLowerCase();
        return (
          (w.groomName ?? "").toLowerCase().includes(q) ||
          (w.brideName ?? "").toLowerCase().includes(q) ||
          combined.includes(q)
        );
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [weddings, searchQuery, isSearching, todayKey]);

  const visibleItems = displayList.slice(0, visibleCount);
  const hasMore = visibleCount < displayList.length;

  const groupedVisible = useMemo(() => {
    if (isSearching) return [];
    return GROUP_CONFIG.map((cfg) => ({
      ...cfg,
      items: visibleItems.filter((item) => item.stage === cfg.stage),
    })).filter((g) => g.items.length > 0);
  }, [isSearching, visibleItems]);

  const handleLoadMore = () => {
    setVisibleCount((prev) => prev + 6);
  };

  const handleShare = async (item: Wedding) => {
    const dateStr = formatWeddingDateIndo(item.weddingDate);
    const timeStr = formatWeddingTimeIndo(
      item.preferredWeddingTime,
      item.weddingDate
    );
    const locStr = item.location || DEFAULT_WEDDING_LOCATION;
    const parishText = formatWeddingParishesPlain(
      item.groomParish,
      item.brideParish
    );
    const coupleLabel = parishText
      ? `${item.groomName || "N/A"} & ${item.brideName || "N/A"} (${parishText})`
      : `${item.groomName || "N/A"} & ${item.brideName || "N/A"}`;
    const text = `Pengumuman Perkawinan Katedral Santo Yosef: ${coupleLabel} — ${dateStr}, ${timeStr}, ${locStr}. Mohon doa restunya!`;
    const url = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "Pengumuman Perkawinan",
          text,
          url,
        });
        return;
      } catch {
        // User cancelled share or fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast.success("Tautan pengumuman berhasil disalin.");
    } catch {
      toast.error("Gagal menyalin tautan.");
    }
  };

  const renderCard = (
    item: (typeof visibleItems)[number],
    showSearchLabel: boolean
  ) => {
    const dateStr = formatWeddingDateIndo(item.weddingDate);
    const timeStr = formatWeddingTimeIndo(
      item.preferredWeddingTime,
      item.weddingDate
    );
    const locStr = item.location || DEFAULT_WEDDING_LOCATION;
    const parishInfo = formatWeddingParishes(
      item.groomParish,
      item.brideParish
    );
    const searchLabel = showSearchLabel
      ? getSearchStageLabel(item.stage)
      : null;

    return (
      <li
        key={item.itemKey}
        className="border-b border-[#EDE8DF] pb-5 last:border-0 last:pb-0 relative group"
      >
        <div className="flex justify-between items-start gap-3">
          <div className="min-w-0 flex-1">
            {searchLabel && (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 mb-2 rounded-full text-[10px] font-bold border uppercase tracking-wider ${searchLabel.className}`}
              >
                {searchLabel.text}
              </span>
            )}
            <h3
              className="text-xl md:text-2xl text-[#3D2B1F] font-bold leading-snug"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              {item.groomName || "N/A"} &amp; {item.brideName || "N/A"}
            </h3>

            {parishInfo && (
              <div className="flex items-start gap-2 mt-1.5 text-[13px] text-[#6B5744] leading-snug">
                <Church className="h-3.5 w-3.5 text-[#B8960C] shrink-0 mt-0.5" />
                {parishInfo.mode === "same" && <span>{parishInfo.text}</span>}
                {parishInfo.mode === "both" && (
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-0.5 sm:gap-x-2">
                    <span>Pria: {parishInfo.groom}</span>
                    <span className="hidden sm:inline text-[#C8BEB0]">
                      &bull;
                    </span>
                    <span>Wanita: {parishInfo.bride}</span>
                  </div>
                )}
                {parishInfo.mode === "groom" && (
                  <span>Pria: {parishInfo.groom}</span>
                )}
                {parishInfo.mode === "bride" && (
                  <span>Wanita: {parishInfo.bride}</span>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleShare(item)}
            className="text-[#9C8B7A] hover:text-[#B8960C] transition-colors p-1.5 rounded-full hover:bg-[#FAF7F2] shrink-0 cursor-pointer"
            title="Bagikan Pengumuman"
            aria-label="Bagikan Pengumuman"
          >
            <Share2 className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-x-6 sm:gap-y-2 text-sm text-[#6B6560] mt-3">
          <div className="flex items-center">
            <CalendarDays className="h-4 w-4 mr-2 text-[#B8960C] shrink-0" />
            <span>{dateStr}</span>
          </div>
          <div className="flex items-center">
            <Clock className="h-4 w-4 mr-2 text-[#B8960C] shrink-0" />
            <span>{timeStr}</span>
          </div>
          <div className="flex items-start">
            <MapPin className="h-4 w-4 mr-2 text-[#B8960C] shrink-0 mt-0.5" />
            <span>{locStr}</span>
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="flex flex-col w-full">
      {/* Search Bar */}
      <div className="relative group bg-white rounded-full shadow-sm border border-[#EDE8DF] transition-all duration-300 focus-within:shadow-[0_8px_30px_rgb(184,150,12,0.15)] focus-within:border-[#B8960C] mb-8">
        <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-[#9C8B7A] h-5 w-5 group-focus-within:text-[#B8960C] transition-colors" />
        <input
          type="text"
          placeholder="Cari nama mempelai (termasuk yang sudah lewat)..."
          className="w-full pl-12 pr-6 py-3 bg-transparent border-none outline-none text-[#3D2B1F] placeholder:text-[#9C8B7A] placeholder:font-light font-sans text-sm rounded-full"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setVisibleCount(6);
          }}
        />
      </div>

      {/* List View */}
      <div className="flex flex-col min-h-0">
        {visibleItems.length > 0 ? (
          <>
            <div
              className="overflow-y-auto pr-1 pb-2 max-h-[620px]"
              style={{
                scrollbarWidth: "thin",
                scrollbarColor: "#B8960C transparent",
              }}
            >
              {!isSearching ? (
                <div className="space-y-9">
                  {groupedVisible.map((group) => (
                    <div key={group.stage}>
                      <div className="mb-5">
                        <h3
                          className="font-sans text-[11px] sm:text-xs font-bold uppercase tracking-[0.22em] mb-2.5"
                          style={{ color: group.textColor }}
                        >
                          {group.label}
                        </h3>
                        <div className="relative h-px w-full bg-[#E8E0D0]">
                          <div
                            className="absolute left-0 top-0 h-[2px] w-10 -translate-y-[0.5px]"
                            style={{ backgroundColor: group.accentColor }}
                          />
                        </div>
                      </div>
                      <ul className="space-y-5">
                        {group.items.map((item) => renderCard(item, false))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <ul className="space-y-5">
                  {visibleItems.map((item) => renderCard(item, true))}
                </ul>
              )}
            </div>

            {hasMore && (
              <div className="mt-6 flex justify-center flex-shrink-0 pt-3 border-t border-[#EDE8DF]">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  className="flex items-center gap-2 text-sm font-semibold text-[#B8960C] hover:text-[#9A7A00] transition-colors cursor-pointer"
                >
                  Tampilkan Lebih Banyak <ChevronDown className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center bg-white rounded-2xl border border-[#EDE8DF] shadow-sm min-h-[280px]">
            <div className="w-16 h-16 bg-[#FAF7F2] rounded-full flex items-center justify-center mb-4 border border-[#E8E0D0]">
              <Search className="text-[#B8960C] h-6 w-6 opacity-50" />
            </div>
            <h3
              className="text-xl font-bold text-[#3D2B1F] mb-2"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              Tidak Ditemukan
            </h3>
            <p className="text-[#6B5744] text-sm max-w-sm font-light">
              {isSearching
                ? "Kami tidak dapat menemukan nama pasangan yang cocok dengan pencarian Anda."
                : "Belum ada pengumuman perkawinan dalam waktu dekat."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
