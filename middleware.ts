import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  try {
    session = await auth.api.getSession({
      headers: request.headers,
    });
  } catch (err) {
    console.error("Middleware getSession error:", err);
    if (
      pathname.startsWith("/dasbor") ||
      pathname.startsWith("/admin") ||
      pathname.startsWith("/romo")
    ) {
      return NextResponse.redirect(new URL("/masuk", request.url));
    }
    return NextResponse.next();
  }

  const isLoggedIn = !!session;
  const userRole = session?.user?.role as string | undefined;

  if (
    pathname.startsWith("/masuk") ||
    pathname.startsWith("/daftar") ||
    pathname.startsWith("/cek-email")
  ) {
    if (isLoggedIn) {
      return redirectToDashboard(request, userRole);
    }
    return NextResponse.next();
  }

  const isProtectedRoute =
    pathname.startsWith("/dasbor") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/romo");

  if (isProtectedRoute && !isLoggedIn) {
    return NextResponse.redirect(new URL("/masuk", request.url));
  }

  if (pathname.startsWith("/dasbor") && userRole !== "COUPLE") {
    return redirectToDashboard(request, userRole);
  }

  if (pathname.startsWith("/admin") && userRole !== "ADMIN") {
    return redirectToDashboard(request, userRole);
  }

  if (pathname.startsWith("/romo") && userRole !== "PRIEST") {
    return redirectToDashboard(request, userRole);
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
