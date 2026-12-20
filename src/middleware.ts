import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

function isPublicApi(pathname: string) {
  return (
    pathname === "/api/whatsapp" ||
    pathname.startsWith("/api/whatsapp/") ||
    pathname === "/api/calendar" ||
    pathname.startsWith("/api/calendar/") ||
    pathname === "/api/bit" ||
    pathname.startsWith("/api/bit/") ||
    pathname === "/api/clinic" ||
    pathname.startsWith("/api/clinic/") ||
    pathname === "/api/portfolio" ||
    pathname.startsWith("/api/portfolio/") ||
    pathname === "/api/receipts" ||
    pathname.startsWith("/api/receipts/")
  )
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isPublicApi(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = pathname.replace(/\/+$/, "")
    if (url.pathname !== pathname) return NextResponse.rewrite(url)
    return NextResponse.next()
  }

  if (pathname.length > 1 && pathname.endsWith("/")) {
    const url = request.nextUrl.clone()
    url.pathname = pathname.replace(/\/+$/, "")
    return NextResponse.redirect(url, 308)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
