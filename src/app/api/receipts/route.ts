import { issueClinicReceipt } from "@/lib/smartbee/issue"
import { SmartBeeError, type ReceiptPayment } from "@/lib/smartbee/service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 120

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string
    appointmentId?: string
    clientId?: string
    kind?: string
    customerName?: string
    customerPhone?: string
    email?: string
    description?: string
    amount?: number
    payment?: ReceiptPayment
    paymentMethod?: string
  } | null
  if (!body?.appointmentId || !body.customerName || !body.description || !(Number(body.amount) > 0)) {
    return Response.json({ error: "חסרים פרטי תשלום להפקת קבלה." }, { status: 400 })
  }
  try {
    const receipt = await issueClinicReceipt({
      tenantId: body.tenantId,
      appointmentId: body.appointmentId,
      clientId: body.clientId,
      kind: body.kind,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      email: body.email,
      description: body.description,
      amount: Number(body.amount),
      payment: body.payment,
      paymentMethod: body.paymentMethod,
    })
    return Response.json(receipt)
  } catch (error) {
    const status = error instanceof SmartBeeError ? error.status : 500
    console.error("[smartbee:receipt]", error)
    return Response.json({ error: error instanceof Error ? error.message : "הפקת הקבלה נכשלה." }, { status })
  }
}
