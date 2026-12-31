"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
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
  Menu,
  RotateCcw,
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

type FullscreenElement = HTMLDivElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

const ZOOM_STEPS = [0.8, 1, 1.25, 1.5, 1.75, 2] as const;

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

function getFullscreenElement(): Element | null {
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export function WartaFlipbook({
  title,
  dateLabel,
  pages,
  aspectRatio,
  summary,
}: WartaFlipbookProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageShellRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bookMountRef = useRef<HTMLDivElement | null>(null);
  const pageFlipRef = useRef<PageFlip | null>(null);

  const pageImgElsRef = useRef(new Map<number, HTMLImageElement>());
  const pageSpinnerElsRef = useRef(new Map<number, HTMLDivElement>());
  const loadedPagesRef = useRef(new Set<number>());
  const currentPageRef = useRef(0);
  const isMobileRef = useRef(false);

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const edgeRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoveringBarRef = useRef(false);

  const prevZoomRef = useRef(1);
  const scrollRatioRef = useRef<{ x: number; y: number } | null>(null);
  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
  } | null>(null);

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
  const [isPanning, setIsPanning] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const [barsVisible, setBarsVisible] = useState(true);
  const [showFsHint, setShowFsHint] = useState(false);
  const [flipReady, setFlipReady] = useState(false);

  const isFullscreen = isNativeFullscreen || isPseudoFullscreen;

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const clearAllUiTimers = useCallback(() => {
    clearHideTimer();
    if (edgeRevealTimerRef.current) {
      clearTimeout(edgeRevealTimerRef.current);
      edgeRevealTimerRef.current = null;
    }
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, [clearHideTimer]);

  const scheduleHide = useCallback((delayMs = 2800) => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (!isHoveringBarRef.current) {
        setBarsVisible(false);
      }
    }, delayMs);
  }, []);

  const revealBarsTemporarily = useCallback(
    (delayMs = 3400) => {
      setBarsVisible(true);
      scheduleHide(delayMs);
    },
    [scheduleHide]
  );

  const applyZoom = useCallback((nextZoom: number) => {
    const el = stageRef.current;
    if (el && nextZoom > 1 && el.scrollWidth > el.clientWidth) {
      scrollRatioRef.current = {
        x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
        y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight,
      };
    } else {
      scrollRatioRef.current = null;
    }
    setZoom(nextZoom);
  }, []);

  const stepZoom = useCallback(
    (dir: -1 | 1) => {
      let bestIdx = 0;
      let bestDiff = Infinity;
      ZOOM_STEPS.forEach((step, idx) => {
        const diff = Math.abs(step - zoom);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = idx;
        }
      });
      const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, bestIdx + dir));
      applyZoom(ZOOM_STEPS[nextIdx]);
    },
    [zoom, applyZoom]
  );

  const enterFsUi = useCallback(() => {
    clearAllUiTimers();
    isHoveringBarRef.current = false;
    scrollRatioRef.current = null;
    setZoom(1);
    setBarsVisible(true);
    setShowFsHint(true);
    scheduleHide(2600);
    hintTimerRef.current = setTimeout(() => {
      setShowFsHint(false);
    }, 3800);
  }, [clearAllUiTimers, scheduleHide]);

  const exitFsUi = useCallback(() => {
    clearAllUiTimers();
    isHoveringBarRef.current = false;
    scrollRatioRef.current = null;
    setZoom(1);
    setBarsVisible(true);
    setShowFsHint(false);
  }, [clearAllUiTimers]);

  useEffect(() => {
    isMobileRef.current = isMobile;
  }, [isMobile]);

  useEffect(() => {
    return () => {
      clearAllUiTimers();
    };
  }, [clearAllUiTimers]);

  // Kunci scroll halaman belakang saat pseudo-fullscreen aktif (mis. iOS Safari)
  useEffect(() => {
    if (!isPseudoFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isPseudoFullscreen]);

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

  // Pantau ukuran pembungkus luar (stageShellRef) agar scrollbar saat zoom tidak memicu rebuild flipbook
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const measure = () => {
      setIsMobile(window.innerWidth < 768);
      const shell = stageShellRef.current;
      if (shell && shell.clientWidth > 0 && shell.clientHeight > 0) {
        setStageSize((prev) => {
          const w = Math.round(shell.clientWidth);
          const h = Math.round(shell.clientHeight);
          if (prev.width === w && prev.height === h) return prev;
          return { width: w, height: h };
        });
      }
    };
    const scheduleMeasure = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(measure, 100);
    };

    const rafId = window.requestAnimationFrame(measure);
    window.addEventListener("resize", scheduleMeasure);

    const observer =
      typeof ResizeObserver !== "undefined" && stageShellRef.current
        ? new ResizeObserver(scheduleMeasure)
        : null;
    if (observer && stageShellRef.current) {
      observer.observe(stageShellRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", scheduleMeasure);
      observer?.disconnect();
    };
  }, [isFullscreen, mode]);

  // Sinkronisasi native fullscreen (termasuk keluar via tombol Esc browser)
  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(getFullscreenElement());
      setIsNativeFullscreen(active);
      if (active) {
        enterFsUi();
      } else {
        exitFsUi();
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, [enterFsUi, exitFsUi]);

  // Hitung dimensi halaman buku sekali pakai bersama oleh St.PageFlip & spacer zoom
  const bookMetrics = useMemo(() => {
    const padX = isFullscreen ? (isMobile ? 16 : 64) : isMobile ? 24 : 88;
    const padY = isFullscreen ? 20 : isMobile ? 28 : 36;
    const availW = Math.max(240, stageSize.width - padX);
    const availH = Math.max(300, stageSize.height - padY);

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

    pageW = Math.max(210, Math.round(pageW));
    pageH = Math.max(280, Math.round(pageH));

    return {
      pageW,
      pageH,
      spreadW: isMobile ? pageW : pageW * 2,
    };
  }, [stageSize.width, stageSize.height, isMobile, safeRatio, isFullscreen]);

  // Pasang St.PageFlip secara imperatif (terisolasi dari rekonsiliasi React)
  useEffect(() => {
    if (mode !== "flip" || totalPages === 0) return;
    const mount = bookMountRef.current;
    if (!mount) return;

    let cancelled = false;
    let instance: PageFlip | null = null;
    const imgMap = pageImgElsRef.current;
    const spinnerMap = pageSpinnerElsRef.current;
    const { pageW, pageH } = bookMetrics;

    async function initFlipbook() {
      const { PageFlip: PageFlipClass } = await import("page-flip");
      if (cancelled || !mount) return;

      mount.innerHTML = "";
      imgMap.clear();
      spinnerMap.clear();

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
        minWidth: 210,
        maxWidth: 1100,
        minHeight: 280,
        maxHeight: 1500,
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
    bookMetrics.pageW,
    bookMetrics.pageH,
    title,
    loadFlipWindow,
  ]);

  // Pertahankan pusat tampilan saat zoom berubah (atau geser rapi ke area sampul)
  useEffect(() => {
    if (mode !== "flip") {
      prevZoomRef.current = zoom;
      return;
    }
    const prevZoom = prevZoomRef.current;
    prevZoomRef.current = zoom;
    if (prevZoom === zoom) return;

    const rafId = window.requestAnimationFrame(() => {
      const el = stageRef.current;
      if (!el) return;
      if (zoom <= 1) {
        el.scrollTo({ left: 0, top: 0 });
        return;
      }
      const maxX = Math.max(0, el.scrollWidth - el.clientWidth);
      const maxY = Math.max(0, el.scrollHeight - el.clientHeight);
      const saved = scrollRatioRef.current;
      const targetXRatio =
        saved?.x ?? (currentPageRef.current === 0 && !isMobileRef.current ? 0.72 : 0.5);
      const targetYRatio = saved?.y ?? 0.3;
      el.scrollLeft = Math.max(
        0,
        Math.min(maxX, targetXRatio * el.scrollWidth - el.clientWidth / 2)
      );
      el.scrollTop = Math.max(
        0,
        Math.min(maxY, targetYRatio * el.scrollHeight - el.clientHeight / 2)
      );
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [zoom, mode]);

  const resetTopScrollIfZoomed = useCallback(() => {
    if (zoom > 1 && stageRef.current) {
      stageRef.current.scrollTop = 0;
    }
  }, [zoom]);

  const handlePrev = useCallback(() => {
    pageFlipRef.current?.flipPrev();
    resetTopScrollIfZoomed();
  }, [resetTopScrollIfZoomed]);

  const handleNext = useCallback(() => {
    pageFlipRef.current?.flipNext();
    resetTopScrollIfZoomed();
  }, [resetTopScrollIfZoomed]);

  const handleFirst = useCallback(() => {
    pageFlipRef.current?.turnToPage(0);
    currentPageRef.current = 0;
    setCurrentPage(0);
    loadFlipWindow(0);
    resetTopScrollIfZoomed();
  }, [loadFlipWindow, resetTopScrollIfZoomed]);

  const handleLast = useCallback(() => {
    const lastIdx = Math.max(0, totalPages - 1);
    pageFlipRef.current?.turnToPage(lastIdx);
    currentPageRef.current = lastIdx;
    setCurrentPage(lastIdx);
    loadFlipWindow(lastIdx);
    resetTopScrollIfZoomed();
  }, [loadFlipWindow, totalPages, resetTopScrollIfZoomed]);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as FullscreenDocument;
    if (isPseudoFullscreen) {
      setIsPseudoFullscreen(false);
      exitFsUi();
      return;
    }
    if (getFullscreenElement()) {
      try {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } catch {
        exitFsUi();
      }
      return;
    }

    const el = rootRef.current as FullscreenElement | null;
    if (!el) return;
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        return;
      }
      if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        return;
      }
    } catch {
      // Lanjut ke fallback pseudo-fullscreen (umum di iOS Safari)
    }
    setIsPseudoFullscreen(true);
    enterFsUi();
  }, [isPseudoFullscreen, enterFsUi, exitFsUi]);

  // Shortcut keyboard (panah balik halaman, Esc pseudo-fullscreen, + / - / 0 zoom)
  useEffect(() => {
    if (totalPages === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        return;
      }
      if (e.key === "Escape" && isPseudoFullscreen) {
        setIsPseudoFullscreen(false);
        exitFsUi();
        return;
      }
      if (mode === "flip") {
        if (e.key === "ArrowLeft") handlePrev();
        if (e.key === "ArrowRight") handleNext();
      }
      if (e.key === "+" || e.key === "=") stepZoom(1);
      if (e.key === "-") stepZoom(-1);
      if (e.key === "0") applyZoom(1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    mode,
    totalPages,
    isPseudoFullscreen,
    exitFsUi,
    handlePrev,
    handleNext,
    stepZoom,
    applyZoom,
  ]);

  // Hover tepi atas/bawah khusus PC (mouse) di mode fullscreen
  const handleRootPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isFullscreen || e.pointerType !== "mouse") return;
    if (isHoveringBarRef.current) return;
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;

    const nearEdge = e.clientY - rect.top <= 44 || rect.bottom - e.clientY <= 44;
    if (nearEdge) {
      if (!barsVisible && !edgeRevealTimerRef.current) {
        edgeRevealTimerRef.current = setTimeout(() => {
          edgeRevealTimerRef.current = null;
          revealBarsTemporarily(3200);
        }, 110);
      } else if (barsVisible) {
        scheduleHide(3200);
      }
    } else if (edgeRevealTimerRef.current) {
      clearTimeout(edgeRevealTimerRef.current);
      edgeRevealTimerRef.current = null;
    }
  };

  const handleBarMouseEnter = () => {
    isHoveringBarRef.current = true;
    clearHideTimer();
  };

  const handleBarMouseLeave = () => {
    isHoveringBarRef.current = false;
    if (isFullscreen) scheduleHide(2000);
  };

  const handleBarPointerDown = () => {
    if (isFullscreen) scheduleHide(4500);
  };

  // Handler drag-to-pan saat zoom > 100% di mode Flipbook
  const handlePanStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = stageRef.current;
    if (!el) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // abaikan bila capture gagal
    }
    panStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: el.scrollLeft,
      startScrollTop: el.scrollTop,
    };
    setIsPanning(true);
  };

  const handlePanMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    const el = stageRef.current;
    if (!pan || !el || pan.pointerId !== e.pointerId) return;
    const dx = e.clientX - pan.startX;
    const dy = e.clientY - pan.startY;
    el.scrollLeft = pan.startScrollLeft - dx;
    el.scrollTop = pan.startScrollTop - dy;
  };

  const handlePanEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan || pan.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // abaikan bila sudah dilepas
    }
    panStateRef.current = null;
    setIsPanning(false);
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
  const scaledW = Math.round(bookMetrics.spreadW * zoom);
  const scaledH = Math.round(bookMetrics.pageH * zoom);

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
      onPointerMove={handleRootPointerMove}
      onContextMenu={(e) => e.preventDefault()}
      style={{ WebkitTouchCallout: "none" }}
      className={
        isFullscreen
          ? "fixed inset-0 z-[9999] h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#1E150F] text-[#FAF7F2] select-none"
          : "relative flex flex-col bg-[#1E150F] text-[#FAF7F2] min-h-[calc(100vh-72px)] select-none"
      }
    >
      {/* Top Reader Bar (overlay auto-hide saat fullscreen) */}
      <div
        onMouseEnter={handleBarMouseEnter}
        onMouseLeave={handleBarMouseLeave}
        onPointerDown={handleBarPointerDown}
        className={`border-b border-[#B8960C]/25 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 ${
          isFullscreen
            ? `absolute top-0 inset-x-0 z-40 bg-[#2C1F14]/[0.92] backdrop-blur-md transition-all duration-300 ease-out shadow-xl ${
                barsVisible
                  ? "translate-y-0 opacity-100"
                  : "-translate-y-full opacity-0 pointer-events-none"
              }`
            : "relative z-30 bg-[#2C1F14]"
        }`}
      >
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
                applyZoom(1);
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
                applyZoom(1);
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

          {isFullscreen && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-[#E2C25E]/35 text-[#E2C25E] hover:bg-[#D4AF37] hover:text-[#1A110B] transition-colors cursor-pointer text-xs font-semibold"
              title="Keluar layar penuh"
              aria-label="Keluar layar penuh"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          )}
        </div>
      </div>

      {/* Tombol pill mini transparan di pojok kanan atas (HP & PC saat menu sembunyi) */}
      {isFullscreen && !barsVisible && (
        <div className="absolute top-3 right-3 z-50 inline-flex items-center rounded-full bg-[#1A110B]/60 hover:bg-[#2C1F14]/90 border border-[#FAF7F2]/25 backdrop-blur-md shadow-lg text-[#FAF7F2] transition-colors duration-200 overflow-hidden">
          <button
            type="button"
            onClick={() => revealBarsTemporarily(4500)}
            className="inline-flex items-center gap-1.5 pl-3 pr-2.5 py-1.5 text-[11px] font-semibold tracking-wide cursor-pointer"
            title="Tampilkan menu pembaca"
            aria-label="Tampilkan menu pembaca"
          >
            <Menu className="h-3.5 w-3.5 text-[#E2C25E]" />
            <span>Menu</span>
          </button>
          <div className="h-3.5 w-px bg-[#FAF7F2]/20" />
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="pl-2 pr-2.5 py-1.5 text-[#FAF7F2]/85 hover:text-[#E2C25E] transition-colors cursor-pointer"
            title="Keluar layar penuh"
            aria-label="Keluar layar penuh"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Petunjuk singkat saat baru masuk fullscreen */}
      {isFullscreen && showFsHint && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-50 pointer-events-none px-3.5 py-1.5 rounded-full bg-[#1A110B]/85 text-[#FAF7F2] border border-[#E2C25E]/35 backdrop-blur-md text-[11px] font-medium shadow-lg whitespace-nowrap max-w-[92vw] truncate transition-all duration-300 ${
            barsVisible ? "bottom-16" : "bottom-5"
          }`}
        >
          {isMobile
            ? "Ketuk tombol Menu di pojok atas untuk membuka kontrol"
            : "Arahkan kursor ke tepi atas/bawah untuk menu · Esc untuk keluar"}
        </div>
      )}

      {/* Pill status mode geser saat zoom > 100% di mode Flipbook */}
      {mode === "flip" && zoom > 1 && !(isFullscreen && showFsHint) && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1A110B]/80 border border-[#E2C25E]/30 backdrop-blur-md shadow-lg text-[11px] text-[#FAF7F2]/90 transition-all duration-300 ${
            isFullscreen && barsVisible ? "bottom-16" : isFullscreen ? "bottom-4" : "top-3"
          }`}
        >
          <span className="whitespace-nowrap">
            {isMobile ? "Tarik untuk menggeser" : "Mode geser · 2× klik untuk reset"}
          </span>
          <button
            type="button"
            onClick={() => applyZoom(1)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D4AF37] text-[#1A110B] font-bold hover:bg-[#E2C25E] transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3 w-3" /> 100%
          </button>
        </div>
      )}

      {/* Pembungkus luar non-scroll (menampung tombol panah fixed + ResizeObserver) */}
      <div
        ref={stageShellRef}
        className={
          isFullscreen
            ? "absolute inset-0 overflow-hidden"
            : "relative flex-1 w-full min-h-[520px] sm:min-h-[600px] overflow-hidden"
        }
      >
        {/* Tombol panah kiri/kanan terkunci tetap di sisi viewport */}
        {mode === "flip" && !isMobile && flipReady && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              disabled={isFirst}
              className={`hidden md:flex absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center border border-[#E2C25E]/40 text-[#FAF7F2] hover:bg-[#D4AF37] hover:text-[#1A110B] disabled:opacity-20 disabled:pointer-events-none transition-all shadow-lg cursor-pointer ${
                isFullscreen && !barsVisible
                  ? "bg-[#2C1F14]/55 opacity-60 hover:opacity-100 backdrop-blur-sm"
                  : "bg-[#2C1F14]/90"
              }`}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={isLast}
              className={`hidden md:flex absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center border border-[#E2C25E]/40 text-[#FAF7F2] hover:bg-[#D4AF37] hover:text-[#1A110B] disabled:opacity-20 disabled:pointer-events-none transition-all shadow-lg cursor-pointer ${
                isFullscreen && !barsVisible
                  ? "bg-[#2C1F14]/55 opacity-60 hover:opacity-100 backdrop-blur-sm"
                  : "bg-[#2C1F14]/90"
              }`}
              aria-label="Halaman berikutnya"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {/* Area scroll utama */}
        <div
          ref={stageRef}
          className={`w-full h-full ${
            mode === "flip"
              ? "overflow-auto flex"
              : `overflow-y-auto px-3 sm:px-6 ${isFullscreen ? "py-14" : "py-6"}`
          }`}
        >
          {mode === "flip" && (
            <div className="min-w-full min-h-full flex p-2 sm:p-3 shrink-0">
              {!flipReady && (
                <div className="m-auto flex flex-col items-center justify-center gap-3 py-20 text-center">
                  <Loader2 className="h-7 w-7 animate-spin text-[#E2C25E]" />
                  <p className="text-sm text-[#FAF7F2]/80">Menyiapkan lembaran buletin...</p>
                </div>
              )}

              <div
                className="m-auto relative shrink-0"
                style={{
                  display: flipReady ? "block" : "none",
                  width: `${scaledW}px`,
                  height: `${scaledH}px`,
                }}
              >
                <div
                  style={{
                    width: `${bookMetrics.spreadW}px`,
                    height: `${bookMetrics.pageH}px`,
                    transform: `scale(${zoom})`,
                    transformOrigin: "top left",
                  }}
                >
                  <div
                    ref={bookMountRef}
                    className="drop-shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
                  />
                </div>

                {/* Overlay drag-to-pan hanya aktif saat zoom > 100% agar tidak bentrok dengan St.PageFlip */}
                {zoom > 1 && (
                  <div
                    role="region"
                    aria-label="Geser area halaman yang diperbesar"
                    onPointerDown={handlePanStart}
                    onPointerMove={handlePanMove}
                    onPointerUp={handlePanEnd}
                    onPointerCancel={handlePanEnd}
                    onDoubleClick={() => applyZoom(1)}
                    className={`absolute inset-0 z-10 touch-none ${
                      isPanning ? "cursor-grabbing" : "cursor-grab"
                    }`}
                  />
                )}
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
      </div>

      {/* Bottom Reader Controls (overlay auto-hide saat fullscreen) */}
      <div
        onMouseEnter={handleBarMouseEnter}
        onMouseLeave={handleBarMouseLeave}
        onPointerDown={handleBarPointerDown}
        className={`border-t border-[#B8960C]/25 px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
          isFullscreen
            ? `absolute bottom-0 inset-x-0 z-40 bg-[#2C1F14]/[0.92] backdrop-blur-md transition-all duration-300 ease-out shadow-xl ${
                barsVisible
                  ? "translate-y-0 opacity-100"
                  : "translate-y-full opacity-0 pointer-events-none"
              }`
            : "relative z-30 bg-[#2C1F14]"
        }`}
      >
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
            ? zoom > 1
              ? "Mode geser aktif · Tarik untuk menggeser · Reset 100% untuk balik halaman."
              : "Khusus dibaca di situs resmi · Tarik sudut halaman atau gunakan tombol panah keyboard."
            : "Mode gulir memudahkan membaca dan memperbesar teks di ponsel."}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepZoom(-1)}
            disabled={zoom <= ZOOM_STEPS[0]}
            className="p-1.5 rounded-md hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            title="Perkecil"
            aria-label="Perkecil"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyZoom(1)}
            className="w-12 text-center font-semibold text-[#FAF7F2]/85 hover:text-[#E2C25E] transition-colors tabular-nums cursor-pointer"
            title={zoom !== 1 ? "Klik untuk reset ke 100%" : "Ukuran normal (100%)"}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => stepZoom(1)}
            disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            className="p-1.5 rounded-md hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            title="Perbesar"
            aria-label="Perbesar"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <div className="h-4 w-px bg-[#FAF7F2]/20 mx-1" />
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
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
