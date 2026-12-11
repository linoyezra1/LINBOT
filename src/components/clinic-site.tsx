"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { MapPin, Phone, Share } from "lucide-react"
import { toast } from "sonner"
import { SocialIcon } from "@/components/social-icons"

export type ClinicSite = {
  name: string
  address: string
  phone: string
  instagramUrl: string
  tiktokUrl: string
  coverUrl: string
  logoUrl: string
  slug: string
  images: { id: string; title: string; src: string }[]
}

export function ClinicSiteView({ site }: { site: ClinicSite }) {
  const actions: { href: string; label: string; icon: ReactNode }[] = []
  if (site.address) actions.push({ href: `https://waze.com/ul?q=${encodeURIComponent(site.address)}`, label: "Waze", icon: <WazeIcon /> })
  if (site.tiktokUrl) actions.push({ href: socialHref(site.tiktokUrl, "https://www.tiktok.com/@"), label: "טיקטוק", icon: <SocialIcon platform="tiktok" className="size-5" /> })
  if (site.instagramUrl) actions.push({ href: socialHref(site.instagramUrl, "https://instagram.com/"), label: "אינסטגרם", icon: <SocialIcon platform="instagram" className="size-5" /> })
  if (site.phone) {
    actions.push({ href: `tel:${site.phone.replace(/[^\d+]/g, "")}`, label: "טלפון", icon: <Phone className="size-5" /> })
    actions.push({ href: whatsappHref(site.phone), label: "וואטסאפ", icon: <WhatsAppIcon /> })
  }

  return (
    <div className="min-h-dvh bg-[#eef0f3] px-4 py-8">
      <article className="mx-auto w-full max-w-md overflow-hidden rounded-[28px] bg-white shadow-[0_12px_40px_rgba(15,23,42,0.08)]">
        <div className="flex items-center justify-between px-4 pt-4">
          <Link href="/calendar" className="inline-flex items-center gap-1 rounded-full bg-[#f2f3f5] px-3 py-1.5 text-sm font-medium text-foreground">
            <span aria-hidden>←</span>
            מעבר ליומן
          </Link>
          <button
            type="button"
            aria-label="שיתוף"
            className="flex size-9 items-center justify-center rounded-full bg-[#f2f3f5]"
            onClick={() => {
              const url = `${window.location.origin}/p/${site.slug}`
              void navigator.clipboard.writeText(url).then(() => toast.success("הקישור הועתק"))
            }}
          >
            <Share className="size-4" />
          </button>
        </div>
        <div className="relative mt-3">
          {site.coverUrl ? (
            <img src={site.coverUrl} alt="" className="h-52 w-full object-cover" />
          ) : (
            <div className="h-52 w-full bg-[linear-gradient(180deg,#111_0%,#2a2a2a_55%,#f7f7f7_100%)]" />
          )}
          <div className="absolute inset-x-0 -bottom-12 flex justify-center">
            {site.logoUrl ? (
              <img src={site.logoUrl} alt="" className="size-28 rounded-[28px] border-4 border-white object-cover shadow-md" />
            ) : (
              <div className="flex size-28 items-center justify-center rounded-[28px] border-4 border-white bg-black text-3xl font-semibold text-white shadow-md">
                {site.name.trim().slice(0, 1) || "N"}
              </div>
            )}
          </div>
        </div>
        <div className="px-6 pb-6 pt-16 text-center">
          <h1 className="text-xl font-bold text-foreground">{site.name}</h1>
          {site.address ? (
            <p className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground">
              {site.address}
              <MapPin className="size-4" />
            </p>
          ) : null}
          {actions.length ? (
            <div className="mt-5 flex items-center justify-center gap-3">
              {actions.map((action) => (
                <a
                  key={action.label}
                  href={action.href}
                  target={action.href.startsWith("tel:") ? undefined : "_blank"}
                  rel="noreferrer"
                  aria-label={action.label}
                  className="flex size-11 items-center justify-center rounded-full bg-[#f2f3f5] text-foreground"
                >
                  {action.icon}
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </article>
      {site.images.length ? (
        <div className="mx-auto mt-4 grid w-full max-w-3xl grid-cols-2 gap-2 sm:grid-cols-3">
          {site.images.map((image, index) => (
            <a key={image.id} href={image.src} target="_blank" rel="noreferrer" className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-white">
              <img src={image.src} alt={image.title} className="h-full w-full object-cover" />
              {index === 0 ? (
                <Link href="/settings" className="absolute bottom-2 end-2 rounded-full bg-black/60 px-2.5 py-1 text-[11px] text-white">
                  עריכת גלריה
                </Link>
              ) : null}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function socialHref(value: string, prefix: string) {
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `${prefix}${trimmed.replace(/^@/, "")}`
}

function whatsappHref(phone: string) {
  let digits = phone.replace(/\D/g, "")
  if (!digits) return ""
  if (digits.startsWith("0")) digits = `972${digits.slice(1)}`
  return `https://wa.me/${digits}`
}

function WazeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#33CCFF" d="M12 2a8 8 0 0 0-8 8c0 5.2 7 12 8 12s8-6.8 8-12a8 8 0 0 0-8-8zm-2.2 8.2a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4zm4.4 0a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4zM12 14.2c-1.7 0-2.6-.8-2.8-1.1l1.2-.8c.1.2.7.8 1.6.8s1.5-.6 1.6-.8l1.2.8c-.2.3-1.1 1.1-2.8 1.1z" />
    </svg>
  )
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#25D366" d="M20.5 3.5A11 11 0 0 0 2.1 17.8L1 23l5.4-1.1A11 11 0 0 0 12 23a11 11 0 0 0 8.5-19.5zM12 21a9 9 0 0 1-4.6-1.3l-.3-.2-3.2.7.7-3.1-.2-.3A9 9 0 1 1 12 21zm5-6.7c-.3-.1-1.6-.8-1.8-.9s-.4-.1-.6.1-.7.9-.8 1-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.2-.3a.5.5 0 0 0 0-.5c0-.1-.6-1.4-.8-1.9s-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.5 4 4.2 4.2 0 0 0 2.1.6 2.5 2.5 0 0 0 1.7-.7 2 2 0 0 0 .5-1.4c0-.2 0-.3-.2-.4z" />
    </svg>
  )
}
