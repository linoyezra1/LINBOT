"use client"

import { useParams, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { formatMoney } from "@/lib/format"
import { balanceDue, clientOf, treatmentOf } from "@/lib/rules"
import { useApp } from "@/lib/store"

export function PayView() {
  const params = useParams<{ appointmentId: string }>()
  const search = useSearchParams()
  const kind = search.get("kind") === "balance" ? "balance" : "deposit"
  const { data, markPaid } = useApp()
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
        סליקה דרך {data.settings.paymentProvider}, באשראי או בביט. הסימון כאן מדמה תשלום שהתקבל. החשבונית לא מופקת לבד — רק כשהקוסמטיקאית לוחצת ״הפק חשבונית״ בפאנל.
      </p>
      {kind === "deposit" ? (
        <p className="rounded-lg bg-secondary px-3 py-2 text-xs">גם בלי תשלום מיידי, התור נשאר שוריין ביומן.</p>
      ) : null}
      {paid ? (
        <p className="text-sm font-medium text-primary">התשלום סומן כהתקבל.</p>
      ) : (
        <Button type="button" className="w-full" onClick={() => markPaid(appointment.id, kind, true)}>
          אישור תשלום
        </Button>
      )}
    </div>
  )
}
