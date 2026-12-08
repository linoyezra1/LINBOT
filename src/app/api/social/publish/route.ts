import { publishClinicPost } from "@/lib/zernio/publish"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string
    caption?: string
    mediaUrl?: string
    mediaKind?: "image" | "video"
    platforms?: string[]
  } | null
  if (!body?.tenantId) return Response.json({ error: "חסרה קליניקה." }, { status: 400 })
  try {
    const result = await publishClinicPost({
      tenantId: body.tenantId,
      caption: body.caption || "",
      mediaUrl: body.mediaUrl || "",
      mediaKind: body.mediaKind === "video" ? "video" : "image",
      platforms: body.platforms || [],
    })
    return Response.json(result)
  } catch (error) {
    const status = (error as { status?: number }).status || 500
    return Response.json({ error: error instanceof Error ? error.message : "הפרסום נכשל" }, { status })
  }
}
