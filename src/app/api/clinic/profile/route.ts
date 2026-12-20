import { saveClinicProfile } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string
    businessNumber?: string
    name?: string
    address?: string
    bitUrl?: string
    phone?: string
    managerPhone?: string
    instagramUrl?: string
    tiktokUrl?: string
    coverUrl?: string
    logoUrl?: string
    siteSlug?: string
  } | null
  if (!body) return Response.json({ error: "חסר גוף בקשה." }, { status: 400 })
  try {
    const saved = await saveClinicProfile({
      tenantId: body.tenantId || "clinic-lin",
      businessNumber: body.businessNumber || "",
      name: body.name || "",
      address: body.address || "",
      bitUrl: body.bitUrl || "",
      phone: body.phone || "",
      managerPhone: body.managerPhone || "",
      instagramUrl: body.instagramUrl || "",
      tiktokUrl: body.tiktokUrl || "",
      coverUrl: body.coverUrl || "",
      logoUrl: body.logoUrl || "",
      siteSlug: body.siteSlug || "",
    })
    return Response.json({ ok: true, ...saved })
  } catch (error) {
    const status = (error as { status?: number }).status || 500
    console.error("[clinic:profile]", error)
    return Response.json({ error: error instanceof Error ? error.message : "מסד הנתונים לא זמין." }, { status })
  }
}
