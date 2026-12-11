import { publishClinicPost } from "@/lib/zernio/publish"
import { clinicTenantId } from "@/lib/zernio/store"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string
    caption?: string
    mediaUrl?: string
    mediaKind?: "image" | "video"
    platforms?: string[]
  } | null
  try {
    const result = await publishClinicPost({
      tenantId: clinicTenantId(body?.tenantId),
      caption: body?.caption || "",
      mediaUrl: body?.mediaUrl || "",
      mediaKind: body?.mediaKind === "video" ? "video" : "image",
      platforms: body?.platforms || [],
    })
    const failed = result.results.filter((item) => item.status === "failed")
    if (!result.results.some((item) => item.status === "published")) {
      const message = failed.map((item) => item.error).filter(Boolean).join(" ") || "הפוסט לא עלה."
      return Response.json({ error: message, ...result }, { status: 502 })
    }
    return Response.json(result)
  } catch (error) {
    const status = (error as { status?: number }).status || 500
    const message = error instanceof Error ? error.message : "הפוסט לא עלה."
    console.error("[social:publish] failed", { status, message })
    const hebrew = /ZERNIO_API_KEY/.test(message)
      ? "חסר מפתח Zernio בשרת. הפוסט לא עלה."
      : message.includes("לא עלה")
        ? message
        : `הפוסט לא עלה. ${message}`
    return Response.json({ error: hebrew }, { status })
  }
}
