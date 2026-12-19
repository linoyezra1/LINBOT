"use client"

import { Banknote, Check, CreditCard, Smartphone, Wallet } from "lucide-react"
import { useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatMoney } from "@/lib/format"
import { PAYMENT_METHODS, receiptPayment } from "@/lib/payments"
import { balanceDue, clientOf, treatmentOf } from "@/lib/rules"
import { requestReceipt } from "@/lib/smartbee/browser"
import { useApp } from "@/lib/store"
import type { PaymentMethod } from "@/lib/types"
import { cn } from "@/lib/utils"

const METHOD_ORDER: PaymentMethod[] = ["bit", "paybox", "cash", "wire", "credit"]
const METHOD_META: Record<PaymentMethod, { sub: string; Icon: typeof Banknote }> = {
  bit: { sub: "Bit", Icon: Smartphone },
  paybox: { sub: "PayBox", Icon: Wallet },
  cash: { sub: "מזומן", Icon: Banknote },
  wire: { sub: "העברה", Icon: Banknote },
  credit: { sub: "אשראי", Icon: CreditCard },
}

export function PayView() {
  const params = useParams<{ appointmentId: string }>()
  const search = useSearchParams()
  const kind = search.get("kind") === "balance" ? "balance" : "deposit"
  const { data, recordPayment } = useApp()
  const [busy, setBusy] = useState(false)
  const [method, setMethod] = useState<PaymentMethod>("bit")
  const [issue, setIssue] = useState(false)
  const [issuedPopup, setIssuedPopup] = useState<{ amount: number; link: string; sent: boolean; already: boolean } | null>(null)
  const appointment = data.appointments.find((item) => item.id === params.appointmentId)
  if (!appointment) return <p className="p-6 text-sm">קישור התשלום לא פעיל.</p>
  const client = clientOf(data, appointment.clientId)
  const treatment = treatmentOf(data, appointment.treatmentId)
  const paid = kind === "deposit" ? appointment.depositPaid : appointment.balancePaid
  const amount = kind === "deposit" ? appointment.depositDue : balanceDue(appointment)

  return (
    <div dir="rtl" className="mx-auto max-w-lg space-y-4 p-4 md:p-6">
      <div className="flex items-center gap-2 text-sm font-medium text-primary">
        <span className="h-px w-6 bg-primary/40" /> כספים וקבלות
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">{kind === "deposit" ? "מקדמה" : "יתרת טיפול"}</h1>
      <p className="text-sm text-muted-foreground">
        {data.settings.businessName} · {client?.name} · {treatment?.name}
      </p>
      <p className="text-3xl font-semibold tabular-nums tracking-tight">{formatMoney(amount)}</p>
      <p className="text-sm leading-relaxed text-muted-foreground">
        אפשר לסמן את התשלום כהתקבל. קבלה לעוסק פטור תופק רק אם מסמנים זאת במפורש.
      </p>
      {kind === "deposit" ? (
        <p className="rounded-xl border border-border bg-[#faf7fa] px-3 py-2 text-xs">גם בלי תשלום מיידי, התור נשאר שוריין ביומן.</p>
      ) : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {METHOD_ORDER.map((id) => {
          const item = PAYMENT_METHODS.find((entry) => entry.id === id)
          if (!item) return null
          const Icon = METHOD_META[id].Icon
          const selected = method === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => setMethod(id)}
              className={cn(
                "flex items-center gap-2 rounded-xl border p-3 text-right",
                selected ? "border-primary bg-[#faf7fa] text-primary ring-1 ring-primary/20" : "border-border bg-background hover:bg-secondary/60",
              )}
            >
              <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", selected ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground")}>
                <Icon size={16} />
              </span>
              <span>
                <span className="block text-xs font-semibold">{item.label}</span>
                <span className="mt-0.5 block text-[10px] text-muted-foreground">{METHOD_META[id].sub}</span>
              </span>
              {selected ? <Check size={14} className="mr-auto" /> : null}
            </button>
          )
        })}
      </div>
      {paid ? (
        <p className="text-sm font-medium text-primary">התשלום סומן כהתקבל.</p>
      ) : (
        <div className="space-y-3">
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-background p-3.5">
            <span>
              <span className="block text-sm font-medium">הפק קבלה אוטומטית ב-SmartBee</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">אפשר לסמן את התור כשולם גם בלי קבלה</span>
            </span>
            <Checkbox checked={issue} onCheckedChange={(value) => setIssue(value === true)} />
          </label>
          <Button
            type="button"
            className="w-full"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              const save = (receipt?: { documentIndex: number | null; linkToOriginal: string }) => {
                recordPayment({
                  appointmentId: appointment.id,
                  kind,
                  method,
                  amount,
                  receipt: receipt
                    ? { kind, amount, method, documentIndex: receipt.documentIndex, linkToOriginal: receipt.linkToOriginal }
                    : undefined,
                })
              }
              if (!issue) {
                save()
                toast.success("התשלום סומן כהתקבל.")
                setBusy(false)
                return
              }
              void requestReceipt({
                tenantId: data.settings.tenantId,
                appointmentId: appointment.id,
                clientId: appointment.clientId,
                kind,
                customerName: client?.name || "לקוחה",
                customerPhone: client?.phone,
                description: `${treatment?.name || "טיפול"} · ${kind === "deposit" ? "מקדמה" : "יתרה"}`,
                amount,
                payment: receiptPayment(method, amount),
                paymentMethod: method,
              })
                .then((receipt) => {
                  save(receipt)
                  if (receipt.linkToOriginal) {
                    setIssuedPopup({ amount, link: receipt.linkToOriginal, sent: receipt.whatsappSent === true, already: receipt.alreadyIssued })
                  }
                })
                .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "הפקת הקבלה נכשלה."))
                .finally(() => setBusy(false))
            }}
          >
            {busy ? "שומרים..." : issue ? "שמירת תשלום וקבלה" : "סימון כשולם"}
          </Button>
        </div>
      )}
      <Dialog open={!!issuedPopup} onOpenChange={(open) => !open && setIssuedPopup(null)}>
        <DialogContent className="max-w-sm rounded-3xl p-6 text-center" dir="rtl">
          <DialogHeader className="items-center pe-0 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#edf3ed] text-[#58745c]">
              <Check size={22} />
            </span>
            <DialogTitle className="text-lg">קבלה הופקה בהצלחה</DialogTitle>
          </DialogHeader>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {issuedPopup
              ? issuedPopup.already
                ? `כבר קיימת קבלה על סך ${formatMoney(issuedPopup.amount)}.`
                : issuedPopup.sent
                  ? `יצאה קבלה על סך ${formatMoney(issuedPopup.amount)} ונשלחה ללקוחה בוואטסאפ.`
                  : `יצאה קבלה על סך ${formatMoney(issuedPopup.amount)}. ההודעה בוואטסאפ לא נשלחה.`
              : null}
          </p>
          {issuedPopup?.link ? (
            <a
              href={issuedPopup.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              צפייה בקבלה
            </a>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
