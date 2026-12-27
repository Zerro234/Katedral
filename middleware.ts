import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/lib/auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);

  const isAuthPage =
    pathname.startsWith("/masuk") ||
    pathname.startsWith("/daftar") ||
    pathname.startsWith("/cek-email");

  const isProtectedRoute =
    pathname.startsWith("/dasbor") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/romo");

  // Tanpa cookie: langsung lewati auth.api.getSession() agar hemat CPU
  if (!sessionCookie) {
    if (isProtectedRoute) {
      return NextResponse.redirect(new URL("/masuk", request.url));
    }
    return NextResponse.next();
  }

  // /admin/* & /dasbor/* diverifikasi penuh oleh layout masing-masing via getCachedSession()
  if (pathname.startsWith("/admin") || pathname.startsWith("/dasbor")) {
    return NextResponse.next();
  }

  // Halaman auth (dengan cookie) & /romo/* tetap diverifikasi agar bebas redirect loop
  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  try {
    session = await auth.api.getSession({
      headers: request.headers,
    });
  } catch (err) {
    console.error("Middleware getSession error:", err);
    if (pathname.startsWith("/romo")) {
      return NextResponse.redirect(new URL("/masuk", request.url));
    }
    return NextResponse.next();
  }

  const userRole = session?.user?.role as string | undefined;

  if (isAuthPage) {
    if (session) {
      return redirectToDashboard(request, userRole);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/romo")) {
    if (!session) {
      return NextResponse.redirect(new URL("/masuk", request.url));
    }
    if (userRole !== "PRIEST") {
      return redirectToDashboard(request, userRole);
    }
  }

  return NextResponse.next();
}

function redirectToDashboard(
  request: NextRequest,
  role: string | undefined
): NextResponse {
  switch (role) {
    case "ADMIN":
      return NextResponse.redirect(new URL("/admin/ringkasan", request.url));
    case "PRIEST":
      return NextResponse.redirect(new URL("/romo/jadwal", request.url));
    case "COUPLE":
    default:
      return NextResponse.redirect(new URL("/dasbor/beranda", request.url));
  }
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/dasbor/:path*",
    "/admin/:path*",
    "/romo/:path*",
    "/masuk",
    "/daftar",
    "/cek-email",
  ],
};
