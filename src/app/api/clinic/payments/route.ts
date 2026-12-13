import { saveAppointmentPaymentMethod } from "@/lib/smartbee/issue"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    appointmentId?: string
    kind?: string
    method?: string
  } | null
  if (!body?.appointmentId || (body.kind !== "deposit" && body.kind !== "balance") || !body.method) {
    return Response.json({ error: "חסרים פרטי התשלום." }, { status: 400 })
  }
  try {
    await saveAppointmentPaymentMethod({ appointmentId: body.appointmentId, kind: body.kind, method: body.method })
    return Response.json({ ok: true })
  } catch (error) {
    console.error("[clinic:payment]", error)
    return Response.json({ ok: false }, { status: 200 })
  }
}
