import type { ReceiptPayment } from "@/lib/smartbee/service"

export type ReceiptResult = {
  ok: true
  alreadyIssued: boolean
  status: string
  providerMsgId: string
  documentId: string
  documentIndex: number | null
  linkToOriginal: string
  linkToCopy: string
  resultCodeId: number | null
  whatsappSent?: boolean
}

export async function requestReceipt(input: {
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
}) {
  const response = await fetch("/api/receipts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  })
  const body = (await response.json().catch(() => null)) as { error?: string } & Partial<ReceiptResult>
  if (!response.ok || !body.ok) throw new Error(body.error || "הפקת הקבלה נכשלה.")
  return body as ReceiptResult
}

export function receiptLabel(receipt: { documentIndex: number | null }) {
  return receipt.documentIndex ? `קבלה ${receipt.documentIndex}` : "קבלה"
}
