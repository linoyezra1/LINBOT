import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function bitHref(value: string) {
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

function page(title: string, body: string, status = 200) {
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

export async function GET() {
  try {
    const clinic =
      (await prisma.clinicProfile.findUnique({ where: { tenantId: "clinic-lin" } })) ||
      (await prisma.clinicProfile.findFirst({ orderBy: { createdAt: "asc" } }))
    const href = bitHref(clinic?.bitUrl || "")
    if (!href) {
      return page("קישור הביט עדיין לא הוגדר", "הקליניקה עדיין לא שמרה קישור לתשלום בביט. אפשר לפנות אליה ישירות.")
    }
    return Response.redirect(href, 302)
  } catch (error) {
    console.error("[bit:redirect]", error)
    return page("התשלום לא זמין כרגע", "נסי שוב בעוד כמה דקות, או פני לקליניקה.", 500)
  }
}
