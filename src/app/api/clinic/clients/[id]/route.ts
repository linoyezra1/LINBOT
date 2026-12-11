import { deleteClinicClient } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const tenantId = new URL(request.url).searchParams.get("tenantId") || "clinic-lin"
  if (!id) return Response.json({ error: "חסר מזהה לקוחה." }, { status: 400 })
  try {
    const result = await deleteClinicClient(tenantId, id)
    return Response.json({ ok: true, ...result })
  } catch (error) {
    console.error("[clinic:client] delete failed", { tenantId, clientId: id, error })
    return Response.json({ error: "לא הצלחתי למחוק את הלקוחה בשרת." }, { status: 500 })
  }
}
