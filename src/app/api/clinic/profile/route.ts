import { saveBusinessNumber } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { tenantId?: string; businessNumber?: string } | null
  if (!body) return Response.json({ error: "חסר גוף בקשה." }, { status: 400 })
  try {
    const businessNumber = await saveBusinessNumber({
      tenantId: body.tenantId || "clinic-lin",
      businessNumber: body.businessNumber || "",
    })
    return Response.json({ ok: true, businessNumber })
  } catch (error) {
    console.error("[clinic:profile]", error)
    return Response.json({ error: "מסד הנתונים לא זמין." }, { status: 500 })
  }
}
