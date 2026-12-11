"use client"

import Link from "next/link"
import { StatusBadge, seriesLabel } from "@/components/badges"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatMoney, formatWhen } from "@/lib/format"
import { toast } from "sonner"
import { balanceDue, calendarLabel, clientOf, paymentLabel, treatmentOf } from "@/lib/rules"
import { receiptLabel, requestReceipt } from "@/lib/smartbee/browser"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"

export function AppointmentDialog({
  appointmentId,
  onClose,
}: {
  appointmentId: string | null
  onClose: () => void
}) {
  const { data, cancel, markPaid, issueInvoice, complete, markMissed } = useApp()
  const appointment = data.appointments.find((item) => item.id === appointmentId)
  const treatment = appointment ? treatmentOf(data, appointment.treatmentId) : undefined
  const client = appointment ? clientOf(data, appointment.clientId) : undefined
  const staffName = appointment ? calendarLabel(data, appointment.staffId) : ""
  const declaration = appointment ? data.declarations.find((item) => item.appointmentId === appointment.id) : undefined

  return (
    <Dialog open={!!appointment} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        {appointment && treatment && client ? (
          <>
            <DialogHeader>
              <DialogTitle>{client.name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={appointment.status} />
                <span className="text-muted-foreground">{seriesLabel(appointment.seriesIndex, treatment.protocol)}</span>
              </div>
              <p>
                {treatment.name} · {formatWhen(appointment.start)} · {staffName}
              </p>
              <p className="text-muted-foreground">
                {appointment.standing === "new" ? "לקוחה חדשה" : "לקוחה חוזרת"} · {appointment.durationMin} דק׳ + {appointment.bufferMin} דק׳ התארגנות
              </p>
              <p className="text-muted-foreground">
                {formatMoney(appointment.price)} · מקדמה {formatMoney(appointment.depositDue)} · יתרה {formatMoney(balanceDue(appointment))}
              </p>
              <p>{paymentLabel(appointment)}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={appointment.depositPaid ? "secondary" : "default"}
                  onClick={() => markPaid(appointment.id, "deposit", !appointment.depositPaid)}
                >
                  {appointment.depositPaid ? "מקדמה שולמה" : "סימון מקדמה"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={appointment.balancePaid ? "secondary" : "outline"}
                  onClick={() => markPaid(appointment.id, "balance", !appointment.balancePaid)}
                >
                  {appointment.balancePaid ? "יתרה שולמה" : "סימון יתרה"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const person = clientOf(data, appointment.clientId)
                    if (!appointment.depositPaid && !appointment.balancePaid) {
                      toast.error("אפשר להפיק קבלה רק אחרי שסומן תשלום.")
                      return
                    }
                    const paidAmount =
                      (appointment.depositPaid ? appointment.depositDue : 0) + (appointment.balancePaid ? balanceDue(appointment) : 0)
                    void requestReceipt({
                      tenantId: data.settings.tenantId,
                      appointmentId: appointment.id,
                      clientId: appointment.clientId,
                      kind: "paid",
                      customerName: person?.name || "לקוחה",
                      customerPhone: person?.phone,
                      description: treatment.name,
                      amount: paidAmount,
                    })
                      .then((receipt) => issueInvoice(appointment.id, receiptLabel(receipt)))
                      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "הפקת הקבלה נכשלה."))
                  }}
                >
                  {appointment.invoiceIssued ? appointment.invoiceNumber : "הפק קבלה"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">אחרי סימון תשלום אפשר להפיק קבלה. בתשלום מהקישור הקבלה נשלחת ללקוחה בוואטסאפ.</p>
              <p className="rounded-lg bg-secondary px-3 py-2 text-xs">
                {appointment.status === "pending_declaration"
                  ? "התור ממתין. הוא נקבע רק אחרי שהמטופלת מאשרת את פרוטוקול האיסורים."
                  : declaration
                    ? `פרוטוקול האיסורים אושר ב־${formatWhen(declaration.signedAt)}${declaration.notes ? ` · צוין: ${declaration.notes}` : ""}.`
                    : treatment.protocol === "micropigmentation"
                      ? "אין אישור שמור לפרוטוקול האיסורים."
                      : "טיפול שוטף, בלי פרוטוקול איסורים."}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {appointment.status !== "completed" && appointment.status !== "cancelled" ? (
                  <Button type="button" size="sm" onClick={() => complete(appointment.id)}>
                    סימון כהושלם
                  </Button>
                ) : null}
                {appointment.status !== "cancelled" && appointment.status !== "no_show" ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => markMissed(appointment.id)}>
                    אי הגעה
                  </Button>
                ) : null}
                  <Button type="button" size="sm" variant="destructive" onClick={() => cancel(appointment.id)}>
                    ביטול תור
                  </Button>
                <Link href={`/clients/${client.id}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
                  תיק לקוחה
                </Link>
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
