"use client"

import { useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { formatMoney } from "@/lib/format"
import { balanceDue, clientOf, treatmentOf } from "@/lib/rules"
import { receiptLabel, requestReceipt } from "@/lib/smartbee/browser"
import { useApp } from "@/lib/store"

export function PayView() {
  const params = useParams<{ appointmentId: string }>()
  const search = useSearchParams()
  const kind = search.get("kind") === "balance" ? "balance" : "deposit"
  const { data, markPaid, issueInvoice } = useApp()
  const [busy, setBusy] = useState(false)
  const appointment = data.appointments.find((item) => item.id === params.appointmentId)
  if (!appointment) return <p className="p-6 text-sm">קישור התשלום לא פעיל.</p>
  const client = clientOf(data, appointment.clientId)
  const treatment = treatmentOf(data, appointment.treatmentId)
  const paid = kind === "deposit" ? appointment.depositPaid : appointment.balancePaid
  const amount = kind === "deposit" ? appointment.depositDue : balanceDue(appointment)

  return (
    <div className="space-y-4 p-4 md:p-6">
      <p className="text-xs font-medium text-primary">{data.settings.businessName}</p>
      <h1 className="text-xl font-bold">{kind === "deposit" ? "מקדמה" : "יתרת טיפול"}</h1>
      <p className="text-sm text-muted-foreground">
        {client?.name} · {treatment?.name}
      </p>
      <p className="text-3xl font-bold">{formatMoney(amount)}</p>
      <p className="text-sm text-muted-foreground">
        סליקה דרך {data.settings.paymentProvider}, באשראי או בביט. אחרי שהתשלום נקלט מופקת קבלה לעוסק פטור, והקישור נשלח ללקוחה בוואטסאפ.
      </p>
      {kind === "deposit" ? (
        <p className="rounded-lg bg-secondary px-3 py-2 text-xs">גם בלי תשלום מיידי, התור נשאר שוריין ביומן.</p>
      ) : null}
      {paid ? (
        <p className="text-sm font-medium text-primary">התשלום סומן כהתקבל.</p>
      ) : (
        <Button
          type="button"
          className="w-full"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            markPaid(appointment.id, kind, true)
            void requestReceipt({
              tenantId: data.settings.tenantId,
              appointmentId: appointment.id,
              clientId: appointment.clientId,
              kind,
              customerName: client?.name || "לקוחה",
              customerPhone: client?.phone,
              description: treatment?.name || "טיפול",
              amount,
            })
              .then((receipt) => {
                issueInvoice(appointment.id, receiptLabel(receipt))
                if (receipt.linkToOriginal && !receipt.alreadyIssued) toast.success("הקישור לקבלה נשלח לוואטסאפ.")
              })
              .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "הפקת הקבלה נכשלה."))
              .finally(() => setBusy(false))
          }}
        >
          {busy ? "מפיקים קבלה..." : "אישור תשלום"}
        </Button>
      )}
    </div>
  )
}
