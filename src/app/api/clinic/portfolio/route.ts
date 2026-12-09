import { savePortfolio } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string
    studioName?: string
    portfolioUrl?: string
    images?: { id: string; title: string; src: string }[]
  } | null
  if (!body) return Response.json({ error: "חסר גוף בקשה." }, { status: 400 })
  try {
    await savePortfolio({
      tenantId: body.tenantId || "clinic-lin",
      studioName: body.studioName || "סטודיו לין",
      portfolioUrl: body.portfolioUrl || "",
      images: body.images || [],
    })
    return Response.json({ ok: true })
  } catch (error) {
    console.error("[clinic:portfolio]", error)
    return Response.json({ error: "מסד הנתונים לא זמין." }, { status: 500 })
  }
}
