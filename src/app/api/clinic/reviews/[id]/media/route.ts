import { prisma } from "@/lib/prisma"
import { twilioAuth } from "@/lib/whatsapp/content"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Params = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params
  const review = await prisma.clinicReview.findUnique({ where: { id } })
  if (!review?.imageUrl) return new Response("התמונה לא נמצאה", { status: 404 })
  const auth = twilioAuth()
  const headers: HeadersInit = {}
  if (review.imageUrl.startsWith("https://api.twilio.com/") && auth) headers.Authorization = auth.basic
  try {
    const response = await fetch(review.imageUrl, { headers })
    if (!response.ok) {
      console.error("[whatsapp:photo] media fetch failed", { id, status: response.status })
      return new Response("התמונה לא זמינה", { status: 502 })
    }
    const type = response.headers.get("content-type") || "image/jpeg"
    const bytes = await response.arrayBuffer()
    console.log("[whatsapp:photo] media served", { id, type, bytes: bytes.byteLength })
    return new Response(bytes, { status: 200, headers: { "Content-Type": type, "Cache-Control": "private, max-age=300" } })
  } catch (error) {
    console.error("[whatsapp:photo] media fetch error", { id, error })
    return new Response("התמונה לא זמינה", { status: 502 })
  }
}
