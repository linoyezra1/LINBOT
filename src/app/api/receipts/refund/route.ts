import { issueClinicRefund } from "@/lib/smartbee/issue"
import { SmartBeeError, type ReceiptPayment } from "@/lib/smartbee/service"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 120

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string
    appointmentId?: string
    originalReceiptIndex?: number
    customerName?: string
    customerPhone?: string
    email?: string
    description?: string
    amount?: number
    payment?: ReceiptPayment
  } | null
  if (!body?.customerName || !body.description || !(Number(body.originalReceiptIndex) > 0) || !(Number(body.amount) > 0)) {
    return Response.json({ error: "חסרים פרטי הזיכוי." }, { status: 400 })
  }
  try {
    const receipt = await issueClinicRefund({
      tenantId: body.tenantId,
      appointmentId: body.appointmentId,
      originalReceiptIndex: Number(body.originalReceiptIndex),
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      email: body.email,
      description: body.description,
      amount: Number(body.amount),
      payment: body.payment,
    })
    return Response.json(receipt)
  } catch (error) {
    const status = error instanceof SmartBeeError ? error.status : 500
    console.error("[smartbee:refund]", error)
    return Response.json({ error: error instanceof Error ? error.message : "הפקת קבלת הזיכוי נכשלה." }, { status })
  }
}
