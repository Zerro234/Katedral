"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ScrollText,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Share2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import type { PageFlip } from "page-flip";

interface WartaFlipbookProps {
  title: string;
  dateLabel: string;
  pages: string[];
  aspectRatio?: number | null;
  summary?: string | null;
}

type ViewMode = "flip" | "scroll";

function getFlipWindow(pageIdx: number, maxPages: number): number[] {
  const active1 = pageIdx + 1;
  const result: number[] = [];
  const push = (n: number) => {
    if (n >= 1 && n <= maxPages && !result.includes(n)) result.push(n);
  };
  push(active1);
  push(active1 + 1);
  push(active1 + 2);
  push(active1 + 3);
  push(active1 + 4);
  push(active1 - 1);
  push(active1 - 2);
  return result;
}

export function WartaFlipbook({
  title,
  dateLabel,
  pages,
  aspectRatio,
  summary,
}: WartaFlipbookProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bookMountRef = useRef<HTMLDivElement | null>(null);
  const pageFlipRef = useRef<PageFlip | null>(null);
  const pageImgElsRef = useRef(new Map<number, HTMLImageElement>());
  const pageSpinnerElsRef = useRef(new Map<number, HTMLDivElement>());
  const loadedPagesRef = useRef(new Set<number>());
  const currentPageRef = useRef(0);

  const totalPages = pages.length;
  const safeRatio =
    typeof aspectRatio === "number" &&
    Number.isFinite(aspectRatio) &&
    aspectRatio >= 0.3 &&
    aspectRatio <= 2.5
      ? aspectRatio
      : 0.707;

  const [mode, setMode] = useState<ViewMode>("flip");
  const [currentPage, setCurrentPage] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 960, height: 640 });
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flipReady, setFlipReady] = useState(false);

  // Lazy-assign URL gambar hanya untuk jendela halaman yang sedang dibaca
  const loadFlipWindow = useCallback(
    (pageIdx: number) => {
      const targets = getFlipWindow(pageIdx, totalPages);
      for (const pageNum of targets) {
        const url = pages[pageNum - 1];
        const img = pageImgElsRef.current.get(pageNum);
        const spinner = pageSpinnerElsRef.current.get(pageNum);
        if (!url || !img) continue;

        if (!img.getAttribute("src")) {
          img.onload = () => {
            loadedPagesRef.current.add(pageNum);
            img.style.opacity = "1";
            if (spinner) spinner.style.display = "none";
          };
          img.onerror = () => {
            if (spinner) {
              spinner.innerHTML = `<span style="font-size:11px;font-weight:600;color:#8B3A3A;">Gagal memuat hal. ${pageNum}</span>`;
            }
          };
          img.src = url;
          if (img.complete && img.naturalWidth > 0) {
            loadedPagesRef.current.add(pageNum);
            img.style.opacity = "1";
            if (spinner) spinner.style.display = "none";
          }
        }
      }
    },
    [pages, totalPages]
  );

  // Pantau ukuran layar & stage (debounce agar flipbook tidak berkedip saat resize)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const measure = () => {
      setIsMobile(window.innerWidth < 768);
      if (stageRef.current) {
        setStageSize({
          width: stageRef.current.clientWidth,
          height: stageRef.current.clientHeight,
        });
      }
    };
    const rafId = window.requestAnimationFrame(measure);
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(measure, 120);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [isFullscreen, mode]);

  // Pantau status fullscreen
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Pasang St.PageFlip secara imperatif (terisolasi dari rekonsiliasi React)
  useEffect(() => {
    if (mode !== "flip" || totalPages === 0) return;
    const mount = bookMountRef.current;
    if (!mount) return;

    let cancelled = false;
    let instance: PageFlip | null = null;
    const imgMap = pageImgElsRef.current;
    const spinnerMap = pageSpinnerElsRef.current;

    async function initFlipbook() {
      const { PageFlip: PageFlipClass } = await import("page-flip");
      if (cancelled || !mount) return;

      mount.innerHTML = "";
      imgMap.clear();
      spinnerMap.clear();

      const availW = Math.max(260, stageSize.width - (isMobile ? 24 : 88));
      const availH = Math.max(340, stageSize.height - (isMobile ? 28 : 36));

      let pageW: number;
      let pageH: number;
      if (isMobile) {
        pageW = availW;
        pageH = pageW / safeRatio;
        if (pageH > availH) {
          pageH = availH;
          pageW = pageH * safeRatio;
        }
      } else {
        const maxPageW = availW / 2;
        pageH = availH;
        pageW = pageH * safeRatio;
        if (pageW > maxPageW) {
          pageW = maxPageW;
          pageH = pageW / safeRatio;
        }
      }

      pageW = Math.max(220, Math.round(pageW));
      pageH = Math.max(300, Math.round(pageH));

      const host = document.createElement("div");
      mount.appendChild(host);

      const pageElements: HTMLElement[] = [];
      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        const pageDiv = document.createElement("div");
        pageDiv.className = "bg-white overflow-hidden select-none relative shadow-md";
        pageDiv.setAttribute("data-density", "soft");
        pageDiv.style.background = "#FFFFFF";
        pageDiv.style.setProperty("-webkit-touch-callout", "none");

        const spinner = document.createElement("div");
        spinner.className =
          "absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#9C8B7A] bg-[#FAF7F2]";
        spinner.innerHTML = `<span style="font-size:12px;font-weight:600;letter-spacing:0.08em;">HAL. ${pageNum}</span>`;

        const img = document.createElement("img");
        img.alt = `${title} - Halaman ${pageNum}`;
        img.draggable = false;
        img.decoding = "async";
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "contain";
        img.style.display = "block";
        img.style.background = "#FFFFFF";
        img.style.pointerEvents = "none";
        img.style.userSelect = "none";
        img.style.setProperty("-webkit-user-drag", "none");
        img.style.setProperty("-webkit-touch-callout", "none");
        img.style.transition = "opacity 0.25s ease";

        if (loadedPagesRef.current.has(pageNum)) {
          img.src = pages[pageNum - 1];
          img.style.opacity = "1";
          spinner.style.display = "none";
        } else {
          img.style.opacity = "0";
        }

        pageDiv.appendChild(spinner);
        pageDiv.appendChild(img);
        pageElements.push(pageDiv);
        imgMap.set(pageNum, img);
        spinnerMap.set(pageNum, spinner);
      }

      const startPage = Math.min(currentPageRef.current, Math.max(0, totalPages - 1));
      instance = new PageFlipClass(host, {
        width: pageW,
        height: pageH,
        size: "fixed",
        minWidth: 220,
        maxWidth: 900,
        minHeight: 300,
        maxHeight: 1200,
        drawShadow: true,
        flippingTime: 620,
        usePortrait: isMobile,
        showCover: true,
        mobileScrollSupport: false,
        maxShadowOpacity: 0.45,
        startPage,
      });

      instance.loadFromHTML(pageElements);
      instance.on("flip", (e) => {
        const idx = Number(e.data);
        if (!Number.isNaN(idx)) {
          currentPageRef.current = idx;
          setCurrentPage(idx);
          loadFlipWindow(idx);
        }
      });

      loadFlipWindow(startPage);
      pageFlipRef.current = instance;
      if (!cancelled) setFlipReady(true);
    }

    void initFlipbook();

    return () => {
      cancelled = true;
      try {
        instance?.destroy();
      } catch {
        // abaikan galat cleanup
      }
      pageFlipRef.current = null;
      imgMap.clear();
      spinnerMap.clear();
      if (mount) mount.innerHTML = "";
    };
  }, [
    mode,
    pages,
    totalPages,
    isMobile,
    stageSize.width,
    stageSize.height,
    safeRatio,
    title,
    loadFlipWindow,
  ]);

  const handlePrev = useCallback(() => {
    pageFlipRef.current?.flipPrev();
  }, []);

  const handleNext = useCallback(() => {
    pageFlipRef.current?.flipNext();
  }, []);

  const handleFirst = useCallback(() => {
    pageFlipRef.current?.turnToPage(0);
    currentPageRef.current = 0;
    setCurrentPage(0);
    loadFlipWindow(0);
  }, [loadFlipWindow]);

  const handleLast = useCallback(() => {
    const lastIdx = Math.max(0, totalPages - 1);
    pageFlipRef.current?.turnToPage(lastIdx);
    currentPageRef.current = lastIdx;
    setCurrentPage(lastIdx);
    loadFlipWindow(lastIdx);
  }, [loadFlipWindow, totalPages]);

  // Navigasi panah keyboard
  useEffect(() => {
    if (mode !== "flip" || totalPages === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        return;
      }
      if (e.key === "ArrowLeft") handlePrev();
      if (e.key === "ArrowRight") handleNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, totalPages, handlePrev, handleNext]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      toast.error("Mode layar penuh tidak didukung di browser ini.");
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    const text = `${title} (${dateLabel}) — Katedral Santo Yosef Pontianak`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch {
        // pengguna membatalkan dialog share
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast.success("Tautan buletin berhasil disalin.");
    } catch {
      toast.error("Gagal menyalin tautan.");
    }
  };

  const pageLabel = (() => {
    if (totalPages === 0) return "—";
    if (isMobile || mode === "scroll" || currentPage === 0 || currentPage >= totalPages - 1) {
      return `${currentPage + 1} / ${totalPages}`;
    }
    const right = Math.min(totalPages, currentPage + 2);
    return `${currentPage + 1}–${right} / ${totalPages}`;
  })();

  const isFirst = currentPage <= 0;
  const isLast = totalPages > 0 && currentPage >= totalPages - (isMobile ? 1 : 2);

  if (totalPages === 0) {
    return (
      <div className="min-h-[calc(100vh-72px)] bg-[#1E150F] text-[#FAF7F2] flex items-center justify-center p-6">
        <div className="max-w-lg w-full p-8 rounded-2xl bg-[#2C1F14] border border-[#E2C25E]/30 text-center">
          <AlertCircle className="h-9 w-9 text-[#E2C25E] mx-auto mb-3" />
          <h2
            className="text-2xl font-bold mb-2"
            style={{ fontFamily: "var(--font-cormorant)" }}
          >
            Halaman Buletin Belum Tersedia
          </h2>
          <p className="text-sm text-[#FAF7F2]/75 leading-relaxed mb-6">
            Tidak ada halaman gambar yang dapat ditampilkan untuk edisi ini.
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
    <div
      ref={rootRef}
      onContextMenu={(e) => e.preventDefault()}
      style={{ WebkitTouchCallout: "none" }}
      className="flex flex-col bg-[#1E150F] text-[#FAF7F2] min-h-[calc(100vh-72px)] select-none"
    >
      {/* Top Reader Bar (Tanpa Tombol Unduh) */}
      <div className="bg-[#2C1F14] border-b border-[#B8960C]/25 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/warta"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E2C25E] hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Daftar Buletin</span>
          </Link>
          <div className="h-5 w-px bg-[#FAF7F2]/15 hidden sm:block" />
          <div className="min-w-0">
            <h1
              className="text-lg sm:text-xl font-bold leading-tight truncate text-[#FAF7F2] lining-nums"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              {title}
            </h1>
            <p className="text-[11px] text-[#FAF7F2]/65 uppercase tracking-[0.14em] truncate">
              {dateLabel}
              <span className="ml-2 text-[#E2C25E]">· {totalPages} hal.</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="inline-flex rounded-lg bg-[#1A110B] p-0.5 border border-[#FAF7F2]/10">
            <button
              type="button"
              onClick={() => {
                setMode("flip");
                setZoom(1);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === "flip"
                  ? "bg-[#D4AF37] text-[#1A110B]"
                  : "text-[#FAF7F2]/75 hover:text-white"
              }`}
              title="Mode Flipbook"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Flipbook</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("scroll");
                setZoom(1);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mode === "scroll"
                  ? "bg-[#D4AF37] text-[#1A110B]"
                  : "text-[#FAF7F2]/75 hover:text-white"
              }`}
              title="Mode Gulir"
            >
              <ScrollText className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Gulir</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#FAF7F2]/15 text-[#FAF7F2]/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer text-xs font-semibold"
            title="Bagikan Buletin"
            aria-label="Bagikan Buletin"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Bagikan</span>
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div
        ref={stageRef}
        className={`relative flex-1 w-full ${
          mode === "flip"
            ? "overflow-auto flex min-h-[520px] sm:min-h-[600px]"
            : "overflow-y-auto px-3 sm:px-6 py-6"
        }`}
      >
        {mode === "flip" && (
          <div className="relative w-full min-h-full flex p-2 sm:p-4">
            {!flipReady && (
              <div className="m-auto flex flex-col items-center justify-center gap-3 py-20 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#E2C25E]" />
                <p className="text-sm text-[#FAF7F2]/80">Menyiapkan lembaran buletin...</p>
              </div>
            )}

            {!isMobile && flipReady && (
              <>
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={isFirst}
                  className="hidden md:flex fixed-none absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center bg-[#2C1F14]/90 border border-[#E2C25E]/40 text-[#FAF7F2] hover:bg-[#D4AF37] hover:text-[#1A110B] disabled:opacity-25 disabled:pointer-events-none transition-colors shadow-lg cursor-pointer"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={isLast}
                  className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center bg-[#2C1F14]/90 border border-[#E2C25E]/40 text-[#FAF7F2] hover:bg-[#D4AF37] hover:text-[#1A110B] disabled:opacity-25 disabled:pointer-events-none transition-colors shadow-lg cursor-pointer"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            <div
              className="m-auto transition-transform duration-200 ease-out"
              style={{
                display: flipReady ? "block" : "none",
                transform: `scale(${zoom})`,
                transformOrigin: zoom > 1 ? "top left" : "center center",
              }}
            >
              <div
                ref={bookMountRef}
                className="mx-auto drop-shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
              />
            </div>
          </div>
        )}

        {mode === "scroll" && (
          <div
            className="mx-auto space-y-5"
            style={{ maxWidth: `${Math.round(780 * zoom)}px` }}
          >
            {summary && (
              <p className="text-sm text-[#FAF7F2]/80 text-center max-w-2xl mx-auto leading-relaxed pb-2">
                {summary}
              </p>
            )}
            {pages.map((url, idx) => (
              <div
                key={`${url}-${idx}`}
                className="bg-white rounded-md overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.35)] relative"
                style={{ aspectRatio: `${safeRatio}` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`${title} - Halaman ${idx + 1}`}
                  loading={idx < 2 ? "eager" : "lazy"}
                  decoding="async"
                  draggable={false}
                  className="w-full h-full object-contain block pointer-events-none select-none bg-white"
                  style={{ WebkitTouchCallout: "none" }}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Reader Controls */}
      <div className="bg-[#2C1F14] border-t border-[#B8960C]/25 px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          {mode === "flip" && (
            <>
              <button
                type="button"
                onClick={handleFirst}
                disabled={isFirst}
                className="p-1.5 rounded-md hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                aria-label="Halaman pertama"
                title="Halaman pertama"
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handlePrev}
                disabled={isFirst}
                className="p-1.5 rounded-md hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                aria-label="Sebelumnya"
                title="Sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </>
          )}
          <span className="px-2.5 py-1 rounded bg-[#1A110B] text-[#E2C25E] font-semibold tracking-wider tabular-nums">
            {mode === "scroll" ? `${totalPages} Hal.` : pageLabel}
          </span>
          {mode === "flip" && (
            <>
              <button
                type="button"
                onClick={handleNext}
                disabled={isLast}
                className="p-1.5 rounded-md hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                aria-label="Berikutnya"
                title="Berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleLast}
                disabled={isLast}
                className="p-1.5 rounded-md hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                aria-label="Halaman terakhir"
                title="Halaman terakhir"
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <span className="hidden lg:inline text-[#FAF7F2]/55">
          {mode === "flip"
            ? "Khusus dibaca di situs resmi · Tarik sudut halaman atau gunakan tombol panah keyboard."
            : "Mode gulir memudahkan membaca dan memperbesar teks di ponsel."}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 rounded-md hover:bg-white/10 cursor-pointer"
            title="Perkecil"
            aria-label="Perkecil"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="w-11 text-center font-semibold text-[#FAF7F2]/85 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.75, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 rounded-md hover:bg-white/10 cursor-pointer"
            title="Perbesar"
            aria-label="Perbesar"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <div className="h-4 w-px bg-[#FAF7F2]/20 mx-1" />
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-md hover:bg-white/10 cursor-pointer"
            title={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
            aria-label={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
