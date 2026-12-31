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
  Download,
  Share2,
  Loader2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import type { PageFlip } from "page-flip";

interface WartaFlipbookProps {
  title: string;
  dateLabel: string;
  pdfUrl: string;
  summary?: string | null;
}

interface MinimalPdfViewport {
  width: number;
  height: number;
}

interface MinimalPdfPage {
  getViewport(params: { scale: number }): MinimalPdfViewport;
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    canvas: HTMLCanvasElement;
    viewport: MinimalPdfViewport;
  }): { promise: Promise<void> };
  cleanup?(): void;
}

interface MinimalPdfDoc {
  numPages: number;
  getPage(num: number): Promise<MinimalPdfPage>;
  destroy?(): void;
}

const PDF_WORKER_URL = "/pdf.worker.min.mjs";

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
  pdfUrl,
  summary,
}: WartaFlipbookProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bookMountRef = useRef<HTMLDivElement | null>(null);
  const pageFlipRef = useRef<PageFlip | null>(null);
  const pageImgElsRef = useRef(new Map<number, HTMLImageElement>());
  const pageSpinnerElsRef = useRef(new Map<number, HTMLDivElement>());
  const renderedUrlsRef = useRef(new Map<number, string>());
  const pdfDocRef = useRef<MinimalPdfDoc | null>(null);
  const totalPagesRef = useRef(0);
  const sessionIdRef = useRef(0);
  const pendingQueueRef = useRef<number[]>([]);
  const isPumpingRef = useRef(false);
  const currentPageRef = useRef(0);
  const isMobileRef = useRef(false);

  const [mode, setMode] = useState<ViewMode>("flip");
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);
  const [pageRatio, setPageRatio] = useState(0.707); // A4 default (w / h)
  const [isMobile, setIsMobile] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 960, height: 640 });
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [scrollUrls, setScrollUrls] = useState<Array<{ pageNum: number; url: string | null }>>([]);

  // Render 1 halaman PDF ke JPEG Blob URL (resolusi adaptif mobile/desktop)
  const renderSinglePage = useCallback(async (pageNum: number, sessionId: number): Promise<string | null> => {
    if (sessionId !== sessionIdRef.current) return null;
    const cached = renderedUrlsRef.current.get(pageNum);
    if (cached) return cached;

    const pdfDoc = pdfDocRef.current;
    if (!pdfDoc || pageNum < 1 || pageNum > pdfDoc.numPages) return null;

    const page = await pdfDoc.getPage(pageNum);
    if (sessionId !== sessionIdRef.current) {
      page.cleanup?.();
      return null;
    }

    const baseVp = page.getViewport({ scale: 1 });
    const mobileNow = isMobileRef.current;
    const targetWidth = mobileNow
      ? Math.min(920, Math.max(720, Math.round(baseVp.width * 1.6)))
      : Math.min(1320, Math.max(960, Math.round(baseVp.width * 2)));
    const jpegQuality = mobileNow ? 0.82 : 0.88;
    const scale = targetWidth / baseVp.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      page.cleanup?.();
      return null;
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      canvas,
      viewport,
    }).promise;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", jpegQuality)
    );
    page.cleanup?.();
    canvas.width = 0;
    canvas.height = 0;

    if (!blob || sessionId !== sessionIdRef.current) return null;

    const objUrl = URL.createObjectURL(blob);
    renderedUrlsRef.current.set(pageNum, objUrl);

    const imgEl = pageImgElsRef.current.get(pageNum);
    if (imgEl) {
      imgEl.src = objUrl;
      imgEl.style.opacity = "1";
    }
    const spinnerEl = pageSpinnerElsRef.current.get(pageNum);
    if (spinnerEl) {
      spinnerEl.style.display = "none";
    }

    setScrollUrls((prev) =>
      prev.map((entry) =>
        entry.pageNum === pageNum ? { ...entry, url: objUrl } : entry
      )
    );

    return objUrl;
  }, []);

  // Antrean render berurutan dengan prioritas halaman terbaru (lazy / windowed)
  const enqueuePages = useCallback(
    (pageNums: number[]) => {
      const sessionId = sessionIdRef.current;
      const toFront: number[] = [];
      for (const n of pageNums) {
        if (
          n >= 1 &&
          n <= totalPagesRef.current &&
          !renderedUrlsRef.current.has(n) &&
          !toFront.includes(n)
        ) {
          toFront.push(n);
        }
      }
      if (toFront.length === 0) return;

      const rest = pendingQueueRef.current.filter(
        (n) => !toFront.includes(n) && !renderedUrlsRef.current.has(n)
      );
      pendingQueueRef.current = [...toFront, ...rest];

      if (isPumpingRef.current) return;
      isPumpingRef.current = true;

      const pump = async () => {
        try {
          while (pendingQueueRef.current.length > 0) {
            if (sessionId !== sessionIdRef.current) break;
            const nextPage = pendingQueueRef.current.shift();
            if (!nextPage || renderedUrlsRef.current.has(nextPage)) continue;
            try {
              await renderSinglePage(nextPage, sessionId);
            } catch (err) {
              console.warn(`Gagal merender halaman ${nextPage}:`, err);
            }
            await new Promise((r) => setTimeout(r, 12));
          }
        } finally {
          if (sessionId === sessionIdRef.current) {
            isPumpingRef.current = false;
          }
        }
      };

      void pump();
    },
    [renderSinglePage]
  );

  // Pantau ukuran layar & stage (debounce agar flipbook tidak berkedip saat resize)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const measure = () => {
      const mobile = window.innerWidth < 768;
      isMobileRef.current = mobile;
      setIsMobile(mobile);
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

  // Muat PDF & render halaman sampul saja terlebih dahulu (sisanya on-demand)
  useEffect(() => {
    const sessionId = ++sessionIdRef.current;
    const urlMap = renderedUrlsRef.current;
    pendingQueueRef.current = [];
    isPumpingRef.current = false;

    async function loadPdf() {
      try {
        const pdfjs = await import("pdfjs-dist");
        if (sessionId !== sessionIdRef.current) return;
        pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;

        const loadingTask = pdfjs.getDocument({
          url: pdfUrl,
          withCredentials: false,
        });
        const rawDoc = await loadingTask.promise;
        const pdfDoc = rawDoc as unknown as MinimalPdfDoc;

        if (sessionId !== sessionIdRef.current) {
          pdfDoc.destroy?.();
          return;
        }

        pdfDocRef.current = pdfDoc;
        totalPagesRef.current = pdfDoc.numPages;

        const firstPage = await pdfDoc.getPage(1);
        const vp1 = firstPage.getViewport({ scale: 1 });
        if (sessionId !== sessionIdRef.current) return;

        setTotalPages(pdfDoc.numPages);
        setPageRatio(vp1.width / vp1.height);

        // Render sampul (halaman 1) agar begitu buku tampil langsung tajam
        const coverUrl = await renderSinglePage(1, sessionId);
        if (sessionId !== sessionIdRef.current) return;

        setScrollUrls(
          Array.from({ length: pdfDoc.numPages }, (_, idx) => ({
            pageNum: idx + 1,
            url: idx === 0 ? coverUrl : null,
          }))
        );
        setStatus("ready");

        // Pre-render halaman awal saja (windowed lazy loading)
        enqueuePages(getFlipWindow(0, pdfDoc.numPages));
      } catch (err) {
        if (sessionId === sessionIdRef.current) {
          console.error("Gagal memuat PDF buletin:", err);
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Dokumen PDF tidak dapat dirender di browser ini."
          );
          setStatus("error");
        }
      }
    }

    void loadPdf();

    return () => {
      if (sessionIdRef.current === sessionId) {
        sessionIdRef.current++;
      }
      pendingQueueRef.current = [];
      isPumpingRef.current = false;
      pdfDocRef.current?.destroy?.();
      pdfDocRef.current = null;
      totalPagesRef.current = 0;
      for (const url of urlMap.values()) {
        URL.revokeObjectURL(url);
      }
      urlMap.clear();
    };
  }, [pdfUrl, renderSinglePage, enqueuePages]);

  // Mode gulir: render halaman hanya ketika mendekati viewport (hemat RAM ponsel)
  useEffect(() => {
    if (mode !== "scroll" || status !== "ready" || totalPages === 0) return;

    enqueuePages([1, 2, 3]);

    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>("[data-scroll-page]")
    );
    if (nodes.length === 0 || typeof IntersectionObserver === "undefined") {
      enqueuePages(Array.from({ length: Math.min(totalPages, 8) }, (_, i) => i + 1));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible: number[] = [];
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const num = Number((entry.target as HTMLElement).dataset.scrollPage);
            if (Number.isFinite(num) && num >= 1) {
              visible.push(num);
              if (num + 1 <= totalPages) visible.push(num + 1);
            }
          }
        }
        if (visible.length > 0) {
          visible.sort((a, b) => a - b);
          enqueuePages(visible);
        }
      },
      { root: null, rootMargin: "800px 0px", threshold: 0.01 }
    );

    for (const el of nodes) observer.observe(el);
    return () => observer.disconnect();
  }, [mode, status, totalPages, enqueuePages]);

  // Pasang St.PageFlip secara imperatif (terisolasi dari rekonsiliasi React)
  useEffect(() => {
    if (mode !== "flip" || status !== "ready" || totalPages === 0) return;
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

      const availW = Math.max(260, stageSize.width - (isMobile ? 24 : 72));
      const availH = Math.max(340, stageSize.height - (isMobile ? 28 : 36));

      let pageW: number;
      let pageH: number;
      if (isMobile) {
        pageW = availW;
        pageH = pageW / pageRatio;
        if (pageH > availH) {
          pageH = availH;
          pageW = pageH * pageRatio;
        }
      } else {
        const maxPageW = availW / 2;
        pageH = availH;
        pageW = pageH * pageRatio;
        if (pageW > maxPageW) {
          pageW = maxPageW;
          pageH = pageW / pageRatio;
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

        const spinner = document.createElement("div");
        spinner.className =
          "absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#9C8B7A] bg-[#FAF7F2]";
        spinner.innerHTML = `<span style="font-size:12px;font-weight:600;letter-spacing:0.08em;">HAL. ${pageNum}</span>`;

        const img = document.createElement("img");
        img.alt = `${title} - Halaman ${pageNum}`;
        img.draggable = false;
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "contain";
        img.style.display = "block";
        img.style.background = "#FFFFFF";
        img.style.transition = "opacity 0.25s ease";

        const existingUrl = renderedUrlsRef.current.get(pageNum);
        if (existingUrl) {
          img.src = existingUrl;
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
          enqueuePages(getFlipWindow(idx, totalPages));
        }
      });

      enqueuePages(getFlipWindow(startPage, totalPages));
      pageFlipRef.current = instance;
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
    status,
    totalPages,
    isMobile,
    stageSize.width,
    stageSize.height,
    pageRatio,
    title,
    enqueuePages,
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
    enqueuePages(getFlipWindow(0, totalPages));
  }, [enqueuePages, totalPages]);

  const handleLast = useCallback(() => {
    const lastIdx = Math.max(0, totalPages - 1);
    pageFlipRef.current?.turnToPage(lastIdx);
    currentPageRef.current = lastIdx;
    setCurrentPage(lastIdx);
    enqueuePages(getFlipWindow(lastIdx, totalPages));
  }, [enqueuePages, totalPages]);

  // Navigasi panah keyboard
  useEffect(() => {
    if (mode !== "flip" || status !== "ready") return;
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
  }, [mode, status, handlePrev, handleNext]);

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

  return (
    <div
      ref={rootRef}
      className="flex flex-col bg-[#1E150F] text-[#FAF7F2] min-h-[calc(100vh-72px)]"
    >
      {/* Top Reader Bar */}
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
              {totalPages > 0 && <span className="ml-2 text-[#E2C25E]">· {totalPages} hal.</span>}
            </p>
          </div>
        </div>

        {/* Actions */}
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
            className="p-2 rounded-lg border border-[#FAF7F2]/15 text-[#FAF7F2]/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Bagikan Buletin"
            aria-label="Bagikan Buletin"
          >
            <Share2 className="h-4 w-4" />
          </button>

          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            download
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#D4AF37] text-[#1A110B] text-xs font-bold hover:bg-[#E2C25E] transition-colors"
            title="Unduh PDF"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Unduh PDF</span>
          </a>
        </div>
      </div>

      {/* Main Stage */}
      <div
        ref={stageRef}
        className={`relative flex-1 w-full ${
          mode === "flip"
            ? "overflow-auto flex items-center justify-center min-h-[520px] sm:min-h-[600px]"
            : "overflow-y-auto px-3 sm:px-6 py-6"
        }`}
      >
        {status === "loading" && (
          <div className="flex flex-col items-center justify-center gap-3 py-24 text-center px-6">
            <Loader2 className="h-8 w-8 animate-spin text-[#E2C25E]" />
            <p className="text-sm text-[#FAF7F2]/85">Menyiapkan lembaran buletin...</p>
          </div>
        )}

        {status === "error" && (
          <div className="max-w-lg mx-auto my-16 p-7 rounded-2xl bg-[#2C1F14] border border-[#E2C25E]/30 text-center">
            <AlertCircle className="h-9 w-9 text-[#E2C25E] mx-auto mb-3" />
            <h2
              className="text-2xl font-bold text-[#FAF7F2] mb-2"
              style={{ fontFamily: "var(--font-cormorant)" }}
            >
              Flipbook Tidak Dapat Dimuat
            </h2>
            <p className="text-sm text-[#FAF7F2]/75 leading-relaxed mb-6">
              {errorMsg || "Terjadi kendala saat menampilkan dokumen PDF secara interaktif."}
              {" "}Anda tetap dapat membuka atau mengunduh file PDF aslinya secara langsung.
            </p>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#1A110B] text-sm font-bold hover:bg-[#E2C25E] transition-colors"
            >
              <ExternalLink className="h-4 w-4" /> Buka PDF Langsung
            </a>
          </div>
        )}

        {status === "ready" && mode === "flip" && (
          <div className="relative w-full h-full flex items-center justify-center p-2 sm:p-4">
            {!isMobile && (
              <>
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={isFirst}
                  className="hidden md:flex absolute left-4 z-20 w-10 h-10 rounded-full items-center justify-center bg-[#2C1F14]/90 border border-[#E2C25E]/40 text-[#FAF7F2] hover:bg-[#D4AF37] hover:text-[#1A110B] disabled:opacity-25 disabled:pointer-events-none transition-colors shadow-lg cursor-pointer"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={isLast}
                  className="hidden md:flex absolute right-4 z-20 w-10 h-10 rounded-full items-center justify-center bg-[#2C1F14]/90 border border-[#E2C25E]/40 text-[#FAF7F2] hover:bg-[#D4AF37] hover:text-[#1A110B] disabled:opacity-25 disabled:pointer-events-none transition-colors shadow-lg cursor-pointer"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            <div
              className="transition-transform duration-200 ease-out"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: zoom > 1 ? "center top" : "center center",
              }}
            >
              <div
                ref={bookMountRef}
                className="mx-auto drop-shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
              />
            </div>
          </div>
        )}

        {status === "ready" && mode === "scroll" && (
          <div
            className="mx-auto space-y-5"
            style={{ maxWidth: `${Math.round(780 * zoom)}px` }}
          >
            {summary && (
              <p className="text-sm text-[#FAF7F2]/80 text-center max-w-2xl mx-auto leading-relaxed pb-2">
                {summary}
              </p>
            )}
            {scrollUrls.map(({ pageNum, url }) => (
              <div
                key={pageNum}
                data-scroll-page={pageNum}
                className="bg-white rounded-md overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.35)]"
              >
                {url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={url}
                    alt={`${title} - Halaman ${pageNum}`}
                    className="w-full h-auto block"
                    loading="lazy"
                  />
                ) : (
                  <div
                    className="w-full flex items-center justify-center bg-[#FAF7F2] text-[#9C8B7A]"
                    style={{ aspectRatio: `${pageRatio}` }}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-5 w-5 animate-spin text-[#B8960C]" />
                      <span className="text-xs font-semibold tracking-wider">
                        Memuat halaman {pageNum}...
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Reader Controls */}
      {status === "ready" && (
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
              ? "Tarik sudut halaman atau gunakan tombol panah keyboard untuk membalik."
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
      )}
    </div>
  );
}
