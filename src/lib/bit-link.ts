import { prisma } from "@/lib/prisma"

export function bitTemplateSuffix(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (/^[A-Za-z0-9-]+$/.test(trimmed)) return trimmed
  const href = bitHref(trimmed)
  if (!href) return ""
  try {
    const url = new URL(href)
    const host = url.hostname.replace(/^www\./i, "").toLowerCase()
    if (host !== "bitpay.co.il") return ""
    const match = url.pathname.match(/\/app\/me\/([^/]+)\/?$/i)
    return match?.[1] || ""
  } catch {
    return ""
  }
}

export function bitHref(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ""
  const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(href)
    if (url.protocol !== "http:" && url.protocol !== "https:") return ""
    return url.toString()
  } catch {
    return ""
  }
}

export function bitPage(title: string, body: string, status = 200) {
  const escapeHtml = (value: string) =>
    value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
  const html = `<!doctype html>
<html lang="he" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="font-family: Assistant, Arial, sans-serif; background:#f7f4fb; color:#2d2438; margin:0; padding:24px;">
    <main style="max-width:28rem; margin:0 auto; background:#fff; border-radius:16px; padding:20px; box-shadow:0 0 0 1px #eadff3;">
      <h1 style="font-size:1.25rem; margin:0 0 12px;">${escapeHtml(title)}</h1>
      <p style="margin:0; line-height:1.6;">${body}</p>
    </main>
  </body>
</html>`
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } })
}

export async function clinicBitRedirect(clinicKey: string) {
  const key = decodeURIComponent(clinicKey || "").trim()
  if (!key) {
    return bitPage("חסר מזהה קליניקה", "לא ניתן לפתוח את קישור הביט בלי לזהות את הקליניקה.")
  }
  const clinic = await prisma.clinicProfile.findFirst({
    where: { OR: [{ tenantId: key }, { siteSlug: key }] },
  })
  if (!clinic) {
    return bitPage("הקליניקה לא נמצאה", "לא מצאנו את הקליניקה של קישור התשלום.")
  }
  const href = bitHref(clinic.bitUrl)
  if (!href) {
    return bitPage("קישור הביט עדיין לא הוגדר", "הקליניקה עדיין לא שמרה קישור לתשלום בביט. אפשר לפנות אליה ישירות.")
  }
  return Response.redirect(href, 302)
}
