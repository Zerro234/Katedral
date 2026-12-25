"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App error boundary:", error);
  }, [error]);

  const handleRetry = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
      return;
    }
    reset();
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-[#FAF7F2] px-4 py-16">
      <div className="w-full max-w-md bg-white border border-[#DDD8D0] rounded-2xl shadow-sm p-8 text-center">
        <div className="w-14 h-14 mx-auto mb-5 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-[#B8960C]">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          </svg>
        </div>

        <h1 className="text-2xl font-bold text-[#3D2B1F] mb-2">
          Terjadi Gangguan Sementara
        </h1>
        <p className="text-sm text-[#6B6560] leading-relaxed mb-6">
          Halaman ini gagal dimuat. Silakan coba muat ulang beberapa saat lagi.
        </p>

        {error.digest && (
          <p className="text-xs text-[#A89880] mb-6 font-mono">
            Kode Referensi: {error.digest}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={handleRetry}
            className="px-5 py-2.5 rounded-lg bg-[#B8960C] hover:bg-[#9A7A00] text-white text-sm font-bold transition-colors cursor-pointer"
          >
            Coba Lagi
          </button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            className="px-5 py-2.5 rounded-lg border border-[#DDD8D0] hover:bg-[#FAF7F2] text-[#6B6560] text-sm font-bold transition-colors"
          >
            Kembali ke Beranda
          </a>
        </div>
      </div>
    </div>
  );
}
