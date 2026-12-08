import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

function isWhatsapp(pathname: string) {
  return pathname === "/api/whatsapp" || pathname.startsWith("/api/whatsapp/")
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isWhatsapp(pathname)) {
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
