import { decideBrowReview } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: string; approved?: boolean } | null
  if (!body?.id) return Response.json({ error: "חסר מזהה." }, { status: 400 })
  try {
    const result = await decideBrowReview(body.id, body.approved !== false)
    return Response.json(result)
  } catch (error) {
    console.error("[clinic:review]", error)
    return Response.json({ error: "מסד הנתונים לא זמין." }, { status: 500 })
  }
}
