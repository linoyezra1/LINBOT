import { portfolioImageRecord } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Params = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params
  try {
    const image = await portfolioImageRecord(id)
    if (!image) return new Response("התמונה לא נמצאה", { status: 404 })
    if (image.imageUrl && !image.dataBase64) return Response.redirect(image.imageUrl)
    if (!image.dataBase64) return new Response("התמונה לא נמצאה", { status: 404 })
    const bytes = Buffer.from(image.dataBase64, "base64")
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": image.contentType || "image/jpeg",
        "Cache-Control": "public, max-age=86400",
      },
    })
  } catch (error) {
    console.error("[portfolio:media]", error)
    return new Response("התמונה לא זמינה", { status: 500 })
  }
}
