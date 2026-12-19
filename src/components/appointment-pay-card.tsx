"use client"

import { Banknote, Check, CreditCard, Download, FileText, Pencil, Plus, Smartphone, Wallet, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { formatMoney, formatWhen } from "@/lib/format"
import { PAYMENT_METHODS, paymentMethodLabel, receiptPayment } from "@/lib/payments"
import { balanceDue } from "@/lib/rules"
import { requestReceipt } from "@/lib/smartbee/browser"
import { useApp } from "@/lib/store"
import type { Appointment, AppointmentReceipt, PaymentMethod } from "@/lib/types"
import { cn } from "@/lib/utils"

const METHOD_ORDER: PaymentMethod[] = ["bit", "paybox", "cash", "wire", "credit"]

const METHOD_META: Record<PaymentMethod, { sub: string; Icon: typeof Banknote }> = {
  bit: { sub: "Bit", Icon: Smartphone },
  paybox: { sub: "PayBox", Icon: Wallet },
  cash: { sub: "מזומן", Icon: Banknote },
  wire: { sub: "העברה", Icon: Banknote },
  credit: { sub: "אשראי", Icon: CreditCard },
}

export function AppointmentPayCard({
  appointment,
  customerName,
  customerPhone,
  treatmentName,
  tenantId,
  showWhen = false,
}: {
  appointment: Appointment
  customerName: string
  customerPhone?: string
  treatmentName: string
  tenantId: string
  showWhen?: boolean
}) {
  const { markPaid, recordPayment, setAppointmentPrice } = useApp()
  const [kind, setKind] = useState<"deposit" | "balance" | null>(null)
  const [method, setMethod] = useState<PaymentMethod>("bit")
  const [amount, setAmount] = useState("")
  const [issue, setIssue] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editingPrice, setEditingPrice] = useState(false)
  const [priceDraft, setPriceDraft] = useState("")
  const [issuedPopup, setIssuedPopup] = useState<{ amount: number; link: string; sent: boolean; already: boolean } | null>(null)
  const balance = balanceDue(appointment)
  const receipts = appointment.receipts ?? []
  const fullyPaid = appointment.depositPaid && (appointment.balancePaid || balance === 0)

  function open(next: "deposit" | "balance") {
    setKind(next)
    setMethod((next === "deposit" ? appointment.depositPaymentMethod : appointment.balancePaymentMethod) || "bit")
    setAmount(String(next === "deposit" ? appointment.depositDue : balance))
    setIssue(false)
  }

  function selectKind(next: "deposit" | "balance") {
    setKind(next)
    setAmount(String(next === "deposit" ? appointment.depositDue : balance))
  }

  function savePrice() {
    const value = Number(priceDraft)
    if (!Number.isFinite(value) || value < 0) {
      toast.error("צריך מחיר תקין.")
      return
    }
    setAppointmentPrice(appointment.id, value)
    setEditingPrice(false)
  }

  async function confirm() {
    if (!kind) return
    const sum = Number(amount)
    if (!Number.isFinite(sum) || sum <= 0) {
      toast.error("צריך סכום לתשלום.")
      return
    }
    setBusy(true)
    try {
      let receipt: AppointmentReceipt | undefined
      let sent = false
      let already = false
      if (issue) {
        const issued = await requestReceipt({
          tenantId,
          appointmentId: appointment.id,
          clientId: appointment.clientId,
          kind,
          customerName,
          customerPhone,
          description: `${treatmentName} · ${kind === "deposit" ? "מקדמה" : "יתרה"}`,
          amount: sum,
          payment: receiptPayment(method, sum),
          paymentMethod: method,
        })
        sent = issued.whatsappSent === true
        already = issued.alreadyIssued
        receipt = {
          kind,
          amount: sum,
          method,
          documentIndex: issued.documentIndex,
          linkToOriginal: issued.linkToOriginal,
        }
      }
      recordPayment({ appointmentId: appointment.id, kind, method, amount: sum, receipt })
      void fetch("/api/clinic/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: appointment.id, kind, method }),
      }).catch(() => undefined)
      setKind(null)
      if (receipt?.linkToOriginal) setIssuedPopup({ amount: sum, link: receipt.linkToOriginal, sent, already })
      else toast.success(`התשלום תועד · ${paymentMethodLabel(method)}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "הפקת הקבלה נכשלה.")
    } finally {
      setBusy(false)
    }
  }

  const missingReceipt =
    (appointment.depositPaid && !receipts.some((item) => item.kind === "deposit")) ||
    (appointment.balancePaid && balance > 0 && !receipts.some((item) => item.kind === "balance"))

  return (
    <div dir="rtl" className="space-y-3">
      {showWhen ? <p className="text-xs text-muted-foreground">{formatWhen(appointment.start)}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">סה״כ לתור</span>
        {editingPrice ? (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              savePrice()
            }}
          >
            <span className="text-sm font-semibold">₪</span>
            <Input
              autoFocus
              type="number"
              min={0}
              value={priceDraft}
              onChange={(event) => setPriceDraft(event.target.value)}
              aria-label="עדכון מחיר התור"
              className="h-9 w-28 tabular-nums"
            />
            <button type="submit" aria-label="שמירת מחיר" className="rounded-md bg-primary p-1.5 text-primary-foreground">
              <Check size={14} />
            </button>
            <button type="button" aria-label="ביטול עריכת מחיר" onClick={() => setEditingPrice(false)} className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary">
              <X size={14} />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setEditingPrice(true)
              setPriceDraft(String(appointment.price))
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-secondary/75 px-2.5 py-1.5 text-sm font-semibold tabular-nums"
          >
            <span>{formatMoney(appointment.price)}</span>
            <Pencil size={12} className="text-muted-foreground" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-xs">
          <span className="text-muted-foreground">מקדמה</span>
          <b className="tabular-nums">{formatMoney(appointment.depositDue)}</b>
          <span className={cn("rounded-full px-2 py-1 text-[10px] font-medium", appointment.depositPaid ? "bg-[#edf3ed] text-[#58745c]" : "bg-secondary text-muted-foreground")}>
            {appointment.depositPaid ? `שולמה${appointment.depositPaymentMethod ? ` • ${paymentMethodLabel(appointment.depositPaymentMethod)}` : ""}` : "לא שולמה"}
          </span>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-xs">
          <span className="text-muted-foreground">יתרה</span>
          <b className="tabular-nums">{formatMoney(balance)}</b>
          <span className={cn("rounded-full px-2 py-1 text-[10px] font-medium", appointment.balancePaid || balance === 0 ? "bg-[#edf3ed] text-[#58745c]" : "bg-[#fbf2e2] text-[#9a7134]")}>
            {appointment.balancePaid || balance === 0
              ? `שולמה${appointment.balancePaymentMethod ? ` • ${paymentMethodLabel(appointment.balancePaymentMethod)}` : ""}`
              : "ממתינה לתשלום"}
          </span>
        </div>
      </div>
      {receipts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {receipts.map((receipt) => {
            const text = `${receipt.documentIndex ? `קבלה #${receipt.documentIndex}` : "קבלה"} (${receipt.kind === "deposit" ? "מקדמה" : "יתרה"} • ${formatMoney(receipt.amount)}${paymentMethodLabel(receipt.method) ? ` • ${paymentMethodLabel(receipt.method)}` : ""})`
            const className = "inline-flex items-center gap-1 rounded-full border border-[#e4dce4] bg-[#faf7fa] px-2.5 py-1.5 text-[11px] font-medium text-primary"
            return receipt.linkToOriginal ? (
              <a key={`${receipt.kind}-${receipt.documentIndex}-${receipt.linkToOriginal}`} href={receipt.linkToOriginal} target="_blank" rel="noreferrer" className={className}>
                <Download size={12} />
                {text}
              </a>
            ) : (
              <span key={`${receipt.kind}-${receipt.documentIndex}`} className={className}>
                <FileText size={12} />
                {text}
              </span>
            )
          })}
        </div>
      ) : appointment.invoiceNumber ? (
        <p className="text-xs text-muted-foreground">{appointment.invoiceNumber}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {!appointment.depositPaid ? (
          <button type="button" onClick={() => open("deposit")} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
            <Plus size={14} /> סימון מקדמה + קבלה
          </button>
        ) : null}
        {appointment.depositPaid && !appointment.balancePaid && balance > 0 ? (
          <button type="button" onClick={() => open("balance")} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
            <Plus size={14} /> גביית יתרה והפקת קבלה
          </button>
        ) : null}
        {missingReceipt ? (
          <button
            type="button"
            onClick={() => open(appointment.depositPaid && !receipts.some((item) => item.kind === "deposit") ? "deposit" : "balance")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 px-3 py-2.5 text-xs font-semibold text-primary hover:bg-[#faf7fa]"
          >
            <FileText size={14} /> הפקת קבלה ב-SmartBee
          </button>
        ) : null}
        {appointment.depositPaid ? (
          <button type="button" onClick={() => open("deposit")} className="rounded-lg border border-border px-3 py-2.5 text-xs font-medium text-muted-foreground hover:bg-secondary">
            מקדמה שולמה
          </button>
        ) : null}
        {appointment.balancePaid ? (
          <button type="button" onClick={() => open("balance")} className="rounded-lg border border-border px-3 py-2.5 text-xs font-medium text-muted-foreground hover:bg-secondary">
            יתרה שולמה
          </button>
        ) : null}
        {fullyPaid ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#edf3ed] px-3 py-2.5 text-xs font-medium text-[#58745c]">
            <Check size={14} /> התור שולם במלואו
          </span>
        ) : null}
      </div>

      <Dialog open={!!kind} onOpenChange={(open) => !open && !busy && setKind(null)}>
        <DialogContent className="max-h-[94vh] overflow-y-auto rounded-3xl p-5 sm:max-w-[520px] sm:p-7" dir="rtl">
          <DialogHeader>
            <p className="text-xs font-medium text-primary">תיעוד תשלום</p>
            <DialogTitle>תיעוד תשלום והפקת קבלה — {customerName}</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {treatmentName}
              {showWhen ? ` · ${formatWhen(appointment.start)}` : ""}
            </p>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary/70 p-1.5">
            <button
              type="button"
              onClick={() => selectKind("deposit")}
              className={cn("rounded-lg px-2 py-2.5 text-xs font-medium", kind === "deposit" ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}
            >
              מקדמה ({formatMoney(appointment.depositDue)})
            </button>
            <button
              type="button"
              onClick={() => selectKind("balance")}
              className={cn("rounded-lg px-2 py-2.5 text-xs font-medium", kind === "balance" ? "bg-card text-primary shadow-sm" : "text-muted-foreground")}
            >
              יתרת תשלום ({formatMoney(balance)})
            </button>
          </div>
          <label className="block text-sm font-medium">
            סכום לתשלום
            <span className="relative mt-2 block">
              <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-muted-foreground">₪</span>
              <Input dir="ltr" type="number" min={1} value={amount} onChange={(event) => setAmount(event.target.value)} className="h-12 pr-10 text-left text-lg font-semibold tabular-nums" />
            </span>
          </label>
          <fieldset>
            <legend className="mb-2.5 text-sm font-semibold">אמצעי תשלום</legend>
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
          </fieldset>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-background p-3.5">
            <span>
              <span className="block text-sm font-medium">הפק קבלה אוטומטית ב-SmartBee</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">אפשר לסמן את התור כשולם גם בלי קבלה</span>
            </span>
            <Checkbox checked={issue} onCheckedChange={(value) => setIssue(value === true)} />
          </label>
          <div className="flex gap-2">
            <Button type="button" className="h-11 flex-1" disabled={busy || !Number(amount) || Number(amount) <= 0} onClick={() => void confirm()}>
              <Check size={16} />
              {busy ? "שומרים..." : issue ? "שמירת תשלום וקבלה" : "שמירת תשלום"}
            </Button>
            <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => setKind(null)}>
              ביטול
            </Button>
          </div>
          {kind && (kind === "deposit" ? appointment.depositPaid : appointment.balancePaid) ? (
            <button
              type="button"
              className="w-full text-center text-xs text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => {
                markPaid(appointment.id, kind, false)
                setKind(null)
              }}
            >
              ביטול הסימון
            </button>
          ) : null}
        </DialogContent>
      </Dialog>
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
