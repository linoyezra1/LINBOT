import type { PaymentMethod } from "@/lib/types"
import type { ReceiptPayment } from "@/lib/smartbee/service"

export const PAYMENT_METHODS: { id: PaymentMethod; label: string; paymentType: number }[] = [
  { id: "cash", label: "מזומן", paymentType: 1 },
  { id: "bit", label: "ביט", paymentType: 10 },
  { id: "paybox", label: "פייבוקס", paymentType: 10 },
  { id: "wire", label: "העברה בנקאית", paymentType: 4 },
  { id: "credit", label: "אשראי", paymentType: 3 },
]

export function paymentMethodLabel(method: string | undefined) {
  return PAYMENT_METHODS.find((item) => item.id === method)?.label || ""
}

export function receiptPayment(method: PaymentMethod, sum: number): ReceiptPayment {
  if (method === "cash") return { method: "cash", sum }
  const label = paymentMethodLabel(method) || "תשלום"
  return { method: "other", sum, description: label }
}
