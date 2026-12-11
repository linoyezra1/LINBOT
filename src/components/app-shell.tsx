"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import {
  CalendarDays,
  Contact,
  Images,
  LayoutGrid,
  MessageCircle,
  Receipt,
  Settings,
  Sparkles,
} from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"

const NAV = [
  { href: "/calendar", label: "יומן", icon: CalendarDays },
  { href: "/clients", label: "לקוחות", icon: Contact },
  { href: "/bot", label: "בוט", icon: MessageCircle },
]

const MORE = [
  { href: "/gallery", label: "גלריה", icon: Images },
  { href: "/treatments", label: "טיפולים", icon: Sparkles },
  { href: "/revenue", label: "הכנסות", icon: Receipt },
  { href: "/settings", label: "הגדרות", icon: Settings },
]

const DESKTOP = [...NAV, ...MORE]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { data } = useApp()
  const [moreOpen, setMoreOpen] = useState(false)
  const isSite = pathname === "/p" || pathname.startsWith("/p/")
  const isPublic = pathname.startsWith("/declare") || pathname.startsWith("/pay")
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href))

  if (isSite) {
    return <div className="min-h-dvh bg-[#eef0f3]">{children}</div>
  }

  if (isPublic) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background md:max-w-lg md:py-6">
        <main className="flex-1 md:rounded-2xl md:border md:border-border md:bg-card md:shadow-sm">{children}</main>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-background md:flex md:overflow-x-hidden">
      <aside className="sticky top-0 z-40 hidden h-dvh w-64 flex-shrink-0 flex-col border-e border-border bg-card md:flex">
        <div className="border-b border-border px-4 py-4">
          <p className="text-xs font-medium text-muted-foreground">מערכת ניהול</p>
          <p className="text-base font-bold text-foreground">{data.settings.businessName}</p>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
          {DESKTOP.map((item) => {
            const active = isActive(item.href)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                <Icon className="size-5 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </Link>
            )
          })}
        </nav>
      </aside>

      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-x-hidden md:mx-0 md:max-w-none md:min-w-0 md:flex-1">
        <main className="min-w-0 flex-1 overflow-x-hidden pb-24 md:pb-0">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-border bg-card/95 backdrop-blur-md md:hidden">
        <div className="flex items-stretch justify-around px-1 pb-[env(safe-area-inset-bottom)]">
          {NAV.map((item) => {
            const active = isActive(item.href)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("size-6", active && "fill-primary/10")} strokeWidth={active ? 2.4 : 1.8} />
                {item.label}
              </Link>
            )
          })}
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger
              className={cn(
                "flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors",
                MORE.some((item) => isActive(item.href)) ? "text-primary" : "text-muted-foreground",
              )}
            >
              <LayoutGrid className="size-6" strokeWidth={1.8} />
              עוד
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-3xl md:hidden">
              <SheetHeader className="text-right">
                <SheetTitle>תפריט נוסף</SheetTitle>
              </SheetHeader>
              <div className="grid grid-cols-2 gap-3 p-4 pt-0">
                {MORE.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-secondary/40 p-4 text-center text-xs font-medium text-foreground transition-transform active:scale-95"
                    >
                      <Icon className="size-7 text-primary" strokeWidth={1.8} />
                      <span className="leading-tight">{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  action,
  back,
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
  back?: React.ReactNode
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 px-4 py-3 backdrop-blur-md md:px-6 md:py-4">
      <div className="flex items-center gap-3">
        {back}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold text-foreground text-balance md:text-xl">{title}</h1>
          {subtitle ? <p className="truncate text-xs text-muted-foreground md:text-sm">{subtitle}</p> : null}
        </div>
        {action}
      </div>
    </header>
  )
}

export function PageBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("space-y-4 px-4 py-4 md:px-6 md:py-6", className)}>{children}</div>
}
