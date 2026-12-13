import { prisma } from "@/lib/prisma"
import {
  createReceipt,
  issueReceiptRefund,
  pollDocument,
  SmartBeeError,
  smartbeeReady,
  type IssuedDocument,
  type ReceiptCustomer,
  type ReceiptPayment,
} from "@/lib/smartbee/service"
import { sendTextMessage } from "@/lib/whatsapp/content"
import { phoneKey } from "@/lib/whatsapp/phone"
import { saveOutbound } from "@/lib/whatsapp/transcript"

export type IssueReceiptInput = {
  tenantId?: string
  appointmentId: string
  clientId?: string
  kind?: string
  customerName: string
  customerPhone?: string
  email?: string
  description: string
  amount: number
  payment?: ReceiptPayment
  paymentMethod?: string
}

function safeId(value: string) {
  return value.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 80)
}

function providerMsgIdFor(input: IssueReceiptInput) {
  return `clinic-${safeId(input.tenantId || "clinic-lin")}-${safeId(input.appointmentId)}-${safeId(input.kind || "receipt")}-receipt`
}

function paymentOf(input: IssueReceiptInput): ReceiptPayment {
  if (!input.payment) {
    throw new SmartBeeError("צריך לבחור אמצעי תשלום.", { status: 400, retrySameId: false })
  }
  if (input.payment.sum !== input.amount) {
    throw new SmartBeeError("סכום אמצעי התשלום לא תואם לסכום הקבלה.", { status: 400, retrySameId: false })
  }
  return input.payment
}

export async function saveAppointmentPaymentMethod(input: { appointmentId: string; kind: "deposit" | "balance"; method: string }) {
  const data = input.kind === "deposit" ? { depositPaymentMethod: input.method } : { balancePaymentMethod: input.method }
  await prisma.clinicAppointment.updateMany({ where: { id: input.appointmentId }, data })
}

function customerOf(input: IssueReceiptInput): ReceiptCustomer {
  return {
    name: input.customerName,
    mainPhone: input.customerPhone,
    email: input.email,
  }
}

function receiptMessage(input: IssueReceiptInput, issued: IssuedDocument) {
  const lines = [`${input.customerName.trim()}, התשלום על ${input.description.trim()} התקבל.`]
  if (issued.documentIndex) lines.push(`קבלה מספר ${issued.documentIndex}.`)
  if (issued.linkToOriginal) lines.push(issued.linkToOriginal)
  return lines.join("\n")
}

async function notifyCustomer(input: IssueReceiptInput, issued: IssuedDocument) {
  if (!input.customerPhone || issued.resultCodeId !== 102 || !issued.linkToOriginal) return false
  const text = receiptMessage(input, issued)
  const sent = await sendTextMessage(input.customerPhone, text)
  if (!sent) console.error("[smartbee] whatsapp was not sent", { appointmentId: input.appointmentId })
  const key = phoneKey(input.customerPhone)
  if (!key) return sent
  const client = await prisma.clinicClient.findFirst({
    where: { phoneKey: key, tenantId: input.tenantId || "clinic-lin" },
  })
  if (client) await saveOutbound(client, text)
  return sent
}

function present(row: {
  providerMsgId: string
  documentId: string
  documentIndex: number | null
  linkToOriginal: string
  linkToCopy: string
  resultCodeId: number | null
  status: string
}, alreadyIssued: boolean) {
  return {
    ok: true as const,
    alreadyIssued,
    status: row.status,
    providerMsgId: row.providerMsgId,
    documentId: row.documentId,
    documentIndex: row.documentIndex,
    linkToOriginal: row.linkToOriginal,
    linkToCopy: row.linkToCopy,
    resultCodeId: row.resultCodeId,
  }
}

async function saveIssued(id: string, issued: IssuedDocument) {
  const status = issued.resultCodeId === 102 ? "created" : issued.resultCodeId === 103 ? "draft" : "failed"
  return prisma.clinicReceipt.update({
    where: { id },
    data: {
      status,
      resultCodeId: issued.resultCodeId,
      apiMessageId: issued.apiMessageId,
      documentId: issued.documentId,
      documentIndex: issued.documentIndex,
      linkToOriginal: issued.linkToOriginal,
      linkToCopy: issued.linkToCopy,
      validationErrors: issued.validationErrors ? JSON.stringify(issued.validationErrors).slice(0, 4000) : "",
    },
  })
}

export async function issueClinicReceipt(input: IssueReceiptInput) {
  if (!smartbeeReady()) throw new SmartBeeError("חסרים פרטי SmartBee בשרת.", { status: 500, retrySameId: false })
  if (!input.appointmentId.trim()) throw new SmartBeeError("חסר מזהה תור לקבלה.", { status: 400, retrySameId: false })
  const kind = input.kind || "receipt"
  const tenantId = input.tenantId || "clinic-lin"
  const existing = await prisma.clinicReceipt.findFirst({
    where: { appointmentId: input.appointmentId, kind, status: "created", linkToOriginal: { not: "" } },
    orderBy: { createdAt: "desc" },
  })
  if (existing) return present(existing, true)

  const baseId = providerMsgIdFor(input)
  const replaced = await prisma.clinicReceipt.findFirst({
    where: { providerMsgId: baseId, status: "validation_error" },
  })
  const providerMsgId = replaced ? `${baseId}-v${Date.now()}` : baseId
  const row = await prisma.clinicReceipt.upsert({
    where: { providerMsgId },
    create: {
      tenantId,
      appointmentId: input.appointmentId,
      clientId: input.clientId || "",
      kind,
      providerMsgId,
      providerMsgReferenceId: input.appointmentId,
      amount: Math.round(input.amount),
      paymentMethod: input.paymentMethod || input.payment?.method || "",
      description: input.description,
      customerName: input.customerName,
      customerPhone: input.customerPhone || "",
    },
    update: {
      amount: Math.round(input.amount),
      paymentMethod: input.paymentMethod || input.payment?.method || "",
      description: input.description,
      customerName: input.customerName,
      customerPhone: input.customerPhone || "",
    },
  })
  if (row.status === "created" && row.linkToOriginal) return present(row, true)

  try {
    const issued = row.apiMessageId && row.status === "pending" ? await pollDocument(row.apiMessageId) : await createReceipt({
      providerMsgId,
      providerMsgReferenceId: input.appointmentId,
      docType: "Receipt",
      customer: customerOf(input),
      description: input.description,
      pricePerUnit: input.amount,
      payment: paymentOf(input),
    })
    const saved = await saveIssued(row.id, issued)
    const method = input.paymentMethod || input.payment?.method || ""
    if (saved.status === "created" && (input.kind === "deposit" || input.kind === "balance") && method) {
      await saveAppointmentPaymentMethod({
        appointmentId: input.appointmentId,
        kind: input.kind,
        method,
      }).catch(() => undefined)
    }
    const notified = saved.status === "created" ? await notifyCustomer(input, issued) : false
    return { ...present(saved, false), whatsappSent: notified }
  } catch (error) {
    if (error instanceof SmartBeeError) {
      await prisma.clinicReceipt.update({
        where: { id: row.id },
        data: {
          status: error.resultCodeId === 96 ? "validation_error" : row.apiMessageId ? "pending" : "failed",
          resultCodeId: error.resultCodeId,
          validationErrors: JSON.stringify(error.validationErrors || error.message).slice(0, 4000),
        },
      }).catch(() => undefined)
    }
    throw error
  }
}

export async function issueClinicRefund(input: {
  tenantId?: string
  appointmentId?: string
  originalReceiptIndex: number
  customerName: string
  customerPhone?: string
  email?: string
  description: string
  amount: number
  payment?: ReceiptPayment
}) {
  if (!smartbeeReady()) throw new SmartBeeError("חסרים פרטי SmartBee בשרת.", { status: 500, retrySameId: false })
  const providerMsgId = `clinic-${safeId(input.tenantId || "clinic-lin")}-refund-${input.originalReceiptIndex}`
  const existing = await prisma.clinicReceipt.findUnique({ where: { providerMsgId } })
  if (existing?.status === "created" && existing.linkToOriginal) return present(existing, true)
  const payment = input.payment || { method: "other" as const, sum: input.amount, description: "החזר כספי" }
  if (payment.sum !== input.amount) {
    throw new SmartBeeError("סכום אמצעי התשלום לא תואם לסכום הזיכוי.", { status: 400, retrySameId: false })
  }
  const row = await prisma.clinicReceipt.upsert({
    where: { providerMsgId },
    create: {
      tenantId: input.tenantId || "clinic-lin",
      appointmentId: input.appointmentId || "",
      kind: "refund",
      providerMsgId,
      providerMsgReferenceId: String(input.originalReceiptIndex),
      amount: Math.round(input.amount),
      description: input.description,
      customerName: input.customerName,
      customerPhone: input.customerPhone || "",
    },
    update: {},
  })
  const issued = await issueReceiptRefund({
    providerMsgId,
    originalReceiptIndex: input.originalReceiptIndex,
    providerMsgReferenceId: input.appointmentId,
    customer: { name: input.customerName, mainPhone: input.customerPhone, email: input.email },
    description: input.description,
    payment,
  })
  const saved = await saveIssued(row.id, issued)
  if (saved.status === "created") {
    await notifyCustomer(
      {
        appointmentId: input.appointmentId || "",
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        description: input.description,
        amount: input.amount,
        tenantId: input.tenantId,
      },
      issued,
    )
  }
  return present(saved, false)
}
