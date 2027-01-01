"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ChevronDown, Newspaper, BookOpen } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";

const KABAR_ITEMS = [
  {
    name: "Berita",
    href: "/berita",
    description: "Liputan & pengumuman paroki",
    icon: Newspaper,
  },
  {
    name: "Buletin Katedral",
    href: "/warta",
    description: "Warta mingguan edisi flipbook",
    icon: BookOpen,
  },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const { data: session } = authClient.useSession();
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const [dropdownPath, setDropdownPath] = useState<string | null>(null);
  const [mobileKabarState, setMobileKabarState] = useState<{
    path: string;
    open: boolean;
  } | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const isLandingPage = pathname === "/";
  const mobileMenuOpen = mobileMenuPath === pathname;
  const kabarOpen = dropdownPath === pathname;

  const isActivePath = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  const isKabarActive = KABAR_ITEMS.some((item) => isActivePath(item.href));
  const mobileKabarOpen =
    mobileKabarState?.path === pathname ? mobileKabarState.open : isKabarActive;

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 60);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Tutup dropdown saat klik di luar atau tekan Escape
  useEffect(() => {
    if (!kabarOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownPath(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDropdownPath(null);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [kabarOpen]);

  const isTransparent = isLandingPage && !scrolled && !mobileMenuOpen;

  const roleHref =
    (session?.user as { role?: string } | undefined)?.role === "ADMIN"
      ? "/admin/ringkasan"
      : "/dasbor";

  const linkClass = (active: boolean) =>
    cn(
      "relative px-3 py-2 text-[13px] font-medium tracking-wide rounded-md transition-all duration-200 whitespace-nowrap",
      isTransparent
        ? active
          ? "text-white bg-white/15"
          : "text-white/85 hover:text-white hover:bg-white/10"
        : active
          ? "text-[#B8960C] bg-[#FDF3D0]"
          : "text-[#6B5744] hover:text-[#2C1F14] hover:bg-[#F5F0E8]"
    );

  return (
    <nav
      className={cn(
        "fixed top-0 z-50 w-full transition-all duration-500",
        isTransparent
          ? "bg-transparent border-b border-transparent"
          : "bg-[#FAF7F2]/95 backdrop-blur-md border-b border-[#E8E0D0]",
        !isTransparent && "shadow-[0_1px_8px_rgba(44,31,20,0.07)]"
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-[72px]">
          {/* ── Logo ── */}
          <Link
            prefetch={false}
            href="/"
            className="flex items-center gap-3 group flex-shrink-0"
          >
            <div
              className="w-14 h-14 md:w-16 md:h-16 flex items-center justify-center transition-colors duration-500 flex-shrink-0"
              style={{
                backgroundColor: isTransparent ? "#FFFFFF" : "#B8960C",
                WebkitMaskImage: "url('/logo-katedral.png')",
                WebkitMaskSize: "contain",
                WebkitMaskRepeat: "no-repeat",
                WebkitMaskPosition: "center",
                maskImage: "url('/logo-katedral.png')",
                maskSize: "contain",
                maskRepeat: "no-repeat",
                maskPosition: "center",
              }}
            />
            <div>
              <span
                className={cn(
                  "font-bold text-[19px] leading-none block transition-colors duration-500",
                  isTransparent ? "text-white" : "text-[#2C1F14]"
                )}
                style={{ fontFamily: "var(--font-cormorant)" }}
              >
                Katedral Santo Yosef
              </span>
              <span
                className={cn(
                  "text-[9px] uppercase tracking-[0.25em] font-bold block mt-0.5 transition-colors duration-500",
                  isTransparent ? "text-white/70" : "text-[#B8960C]"
                )}
              >
                Pontianak
              </span>
            </div>
          </Link>

          {/* ── Desktop Nav ── */}
          <div className="hidden lg:flex items-center gap-1">
            <Link
              prefetch={false}
              href="/"
              className={linkClass(isActivePath("/"))}
            >
              Beranda
              {isActivePath("/") && !isTransparent && (
                <span className="absolute bottom-1 left-3 right-3 h-0.5 bg-[#B8960C] rounded-full" />
              )}
            </Link>

            <Link
              prefetch={false}
              href="/jadwal-misa"
              className={linkClass(isActivePath("/jadwal-misa"))}
            >
              Jadwal Misa
              {isActivePath("/jadwal-misa") && !isTransparent && (
                <span className="absolute bottom-1 left-3 right-3 h-0.5 bg-[#B8960C] rounded-full" />
              )}
            </Link>

            {/* Dropdown: Kabar Katedral */}
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                onClick={() =>
                  setDropdownPath((prev) =>
                    prev === pathname ? null : pathname
                  )
                }
                aria-expanded={kabarOpen}
                aria-haspopup="menu"
                className={cn(
                  linkClass(isKabarActive),
                  "inline-flex items-center gap-1.5 cursor-pointer",
                  kabarOpen &&
                    !isKabarActive &&
                    (isTransparent
                      ? "text-white bg-white/15"
                      : "text-[#2C1F14] bg-[#F5F0E8]")
                )}
              >
                <span>Kabar Katedral</span>
                <ChevronDown
                  size={14}
                  className={cn(
                    "transition-transform duration-200",
                    kabarOpen && "rotate-180"
                  )}
                />
                {isKabarActive && !isTransparent && (
                  <span className="absolute bottom-1 left-3 right-3 h-0.5 bg-[#B8960C] rounded-full" />
                )}
              </button>

              {kabarOpen && (
                <div
                  role="menu"
                  aria-label="Kabar Katedral"
                  className="absolute left-0 top-full mt-2 w-72 rounded-xl bg-[#FAF7F2] border border-[#E8E0D0] shadow-[0_14px_34px_rgba(44,31,20,0.14)] p-2 z-50"
                >
                  {KABAR_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = isActivePath(item.href);
                    return (
                      <Link
                        key={item.href}
                        prefetch={false}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setDropdownPath(null)}
                        className={cn(
                          "flex items-start gap-3 px-3 py-2.5 rounded-lg transition-colors",
                          active
                            ? "bg-[#FDF3D0] text-[#B8960C]"
                            : "text-[#2C1F14] hover:bg-[#F5F0E8]"
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg flex-shrink-0",
                            active
                              ? "bg-[#B8960C] text-white"
                              : "bg-[#F0E8D8] text-[#B8960C]"
                          )}
                        >
                          <Icon size={16} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-semibold leading-snug">
                            {item.name}
                          </span>
                          <span
                            className={cn(
                              "block text-[11.5px] leading-snug mt-0.5",
                              active ? "text-[#8A6D08]" : "text-[#6B5744]"
                            )}
                          >
                            {item.description}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <Link
              prefetch={false}
              href="/sakramen-perkawinan"
              className={linkClass(isActivePath("/sakramen-perkawinan"))}
            >
              Perkawinan
              {isActivePath("/sakramen-perkawinan") && !isTransparent && (
                <span className="absolute bottom-1 left-3 right-3 h-0.5 bg-[#B8960C] rounded-full" />
              )}
            </Link>

            <Link
              prefetch={false}
              href="/panggilan"
              className={linkClass(isActivePath("/panggilan"))}
            >
              Panggilan
              {isActivePath("/panggilan") && !isTransparent && (
                <span className="absolute bottom-1 left-3 right-3 h-0.5 bg-[#B8960C] rounded-full" />
              )}
            </Link>
            <Link
              prefetch={false}
              href="/kontak"
              className={linkClass(isActivePath("/kontak"))}
            >
              Kontak
              {isActivePath("/kontak") && !isTransparent && (
                <span className="absolute bottom-1 left-3 right-3 h-0.5 bg-[#B8960C] rounded-full" />
              )}
            </Link>

            {/* Divider */}
            <div
              className={cn(
                "w-px h-5 mx-2",
                isTransparent ? "bg-white/20" : "bg-[#E8E0D0]"
              )}
            />

            {/* CTA Masuk */}
            {session?.user ? (
              <Link
                prefetch={false}
                href={roleHref}
                title={`Halo, ${session.user.name}`}
                className={cn(
                  "px-4 py-2 text-[13px] font-semibold rounded-lg transition-all duration-200 border max-w-[180px] truncate whitespace-nowrap",
                  isTransparent
                    ? "border-white/50 text-white hover:bg-white hover:text-[#2C1F14]"
                    : "border-[#B8960C] text-[#B8960C] hover:bg-[#B8960C] hover:text-white"
                )}
              >
                Halo, {session.user.name}
              </Link>
            ) : (
              <Link
                prefetch={false}
                href="/masuk"
                className={cn(
                  "px-5 py-2 text-[13px] font-semibold rounded-lg transition-all duration-200 border whitespace-nowrap",
                  isTransparent
                    ? "border-white/50 text-white hover:bg-white hover:text-[#2C1F14]"
                    : "border-[#B8960C] text-[#B8960C] hover:bg-[#B8960C] hover:text-white"
                )}
              >
                Masuk
              </Link>
            )}
          </div>

          {/* ── Mobile / Tablet Toggle ── */}
          <button
            type="button"
            className="lg:hidden p-2 rounded-lg transition-colors cursor-pointer"
            onClick={() =>
              setMobileMenuPath((prev) => (prev === pathname ? null : pathname))
            }
            aria-label={mobileMenuOpen ? "Tutup menu" : "Buka menu"}
            aria-expanded={mobileMenuOpen}
            style={{ color: isTransparent ? "#FFFFFF" : "#2C1F14" }}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* ── Mobile / Tablet Menu ── */}
      <div
        className={cn(
          "lg:hidden overflow-hidden transition-all duration-300 ease-in-out",
          "bg-[#FAF7F2] border-t border-[#E8E0D0]",
          mobileMenuOpen
            ? "max-h-[640px] opacity-100 overflow-y-auto"
            : "max-h-0 opacity-0 pointer-events-none"
        )}
      >
        <div className="px-4 py-4 flex flex-col gap-1">
          <Link
            prefetch={false}
            href="/"
            onClick={() => setMobileMenuPath(null)}
            className={cn(
              "block px-4 py-3 rounded-lg text-[14px] font-medium transition-colors",
              isActivePath("/")
                ? "bg-[#FDF3D0] text-[#B8960C]"
                : "text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14]"
            )}
          >
            Beranda
          </Link>

          <Link
            prefetch={false}
            href="/jadwal-misa"
            onClick={() => setMobileMenuPath(null)}
            className={cn(
              "block px-4 py-3 rounded-lg text-[14px] font-medium transition-colors",
              isActivePath("/jadwal-misa")
                ? "bg-[#FDF3D0] text-[#B8960C]"
                : "text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14]"
            )}
          >
            Jadwal Misa
          </Link>

          {/* Accordion: Kabar Katedral */}
          <div className="rounded-lg">
            <button
              type="button"
              onClick={() =>
                setMobileKabarState({
                  path: pathname,
                  open: !mobileKabarOpen,
                })
              }
              aria-expanded={mobileKabarOpen}
              className={cn(
                "w-full flex items-center justify-between px-4 py-3 rounded-lg text-[14px] font-medium transition-colors cursor-pointer",
                isKabarActive
                  ? "bg-[#FDF3D0]/70 text-[#B8960C]"
                  : "text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14]"
              )}
            >
              <span>Kabar Katedral</span>
              <ChevronDown
                size={16}
                className={cn(
                  "transition-transform duration-200",
                  mobileKabarOpen && "rotate-180"
                )}
              />
            </button>

            {mobileKabarOpen && (
              <div className="mt-1 ml-3 pl-3 border-l-2 border-[#E8E0D0] flex flex-col gap-1">
                {KABAR_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = isActivePath(item.href);
                  return (
                    <Link
                      key={item.href}
                      prefetch={false}
                      href={item.href}
                      onClick={() => setMobileMenuPath(null)}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors",
                        active
                          ? "bg-[#FDF3D0] text-[#B8960C]"
                          : "text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14]"
                      )}
                    >
                      <Icon size={16} className="flex-shrink-0 text-[#B8960C]" />
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-medium leading-tight">
                          {item.name}
                        </span>
                        <span className="block text-[11px] opacity-75 leading-tight mt-0.5">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <Link
            prefetch={false}
            href="/sakramen-perkawinan"
            onClick={() => setMobileMenuPath(null)}
            className={cn(
              "block px-4 py-3 rounded-lg text-[14px] font-medium transition-colors",
              isActivePath("/sakramen-perkawinan")
                ? "bg-[#FDF3D0] text-[#B8960C]"
                : "text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14]"
            )}
          >
            Perkawinan
          </Link>

          <Link
            prefetch={false}
            href="/panggilan"
            onClick={() => setMobileMenuPath(null)}
            className={cn(
              "block px-4 py-3 rounded-lg text-[14px] font-medium transition-colors",
              isActivePath("/panggilan")
                ? "bg-[#FDF3D0] text-[#B8960C]"
                : "text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14]"
            )}
          >
            Panggilan
          </Link>
          <Link
            prefetch={false}
            href="/kontak"
            onClick={() => setMobileMenuPath(null)}
            className={cn(
              "block px-4 py-3 rounded-lg text-[14px] font-medium transition-colors",
              isActivePath("/kontak")
                ? "bg-[#FDF3D0] text-[#B8960C]"
                : "text-[#6B5744] hover:bg-[#F5F0E8] hover:text-[#2C1F14]"
            )}
          >
            Kontak
          </Link>

          {session?.user ? (
            <>
              <div className="h-px bg-[#E8E0D0] my-2" />
              <Link
                prefetch={false}
                href={roleHref}
                onClick={() => setMobileMenuPath(null)}
                className="block px-4 py-3 rounded-lg text-[14px] font-semibold text-center bg-[#B8960C] text-white hover:bg-[#9A7A0A] transition-colors truncate"
              >
                Dasbor ({session.user.name})
              </Link>
            </>
          ) : (
            <>
              <div className="h-px bg-[#E8E0D0] my-2" />
              <Link
                prefetch={false}
                href="/masuk"
                onClick={() => setMobileMenuPath(null)}
                className="block px-4 py-3 rounded-lg text-[14px] font-semibold text-center border border-[#B8960C] text-[#B8960C] hover:bg-[#FDF3D0] transition-colors"
              >
                Masuk
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
