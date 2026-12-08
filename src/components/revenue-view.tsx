"use client"

import { useMemo, useState } from "react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Field } from "@/components/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatMoney, formatWhen, ymd } from "@/lib/format"
import { collectedAmount, paymentLabel, calendarLabel, treatmentOf } from "@/lib/rules"
import { useApp } from "@/lib/store"

export function RevenueView() {
  const { data } = useApp()
  const today = ymd(new Date())
  const monthStart = `${today.slice(0, 8)}01`
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(today)
  const [treatmentId, setTreatmentId] = useState("all")
  const [staffId, setStaffId] = useState("all")
  const [pay, setPay] = useState("all")

  const rows = useMemo(() => {
    return data.appointments
      .filter((item) => item.status !== "cancelled")
      .filter((item) => {
        const day = ymd(new Date(item.start))
        if (from && day < from) return false
        if (to && day > to) return false
        if (treatmentId !== "all" && item.treatmentId !== treatmentId) return false
        if (staffId !== "all" && item.staffId !== staffId) return false
        if (pay === "unpaid") return !item.depositPaid && !item.balancePaid
        if (pay === "deposit") return item.depositPaid && !item.balancePaid
        if (pay === "full") return item.depositPaid && item.balancePaid
        return true
      })
      .sort((a, b) => b.start.localeCompare(a.start))
  }, [data.appointments, from, to, treatmentId, staffId, pay])

  const deposits = rows.reduce((sum, item) => sum + (item.depositPaid ? item.depositDue : 0), 0)
  const balances = rows.reduce((sum, item) => sum + (item.balancePaid ? Math.max(0, item.price - item.depositDue) : 0), 0)
  const invoices = rows.filter((item) => item.invoiceIssued).length

  return (
    <>
      <PageHeader title="הכנסות" subtitle="מקדמות מול יתרות, בלי קשר להפקת חשבונית" />
      <PageBody>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="מתאריך">
            <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </Field>
          <Field label="עד תאריך">
            <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </Field>
          <Field label="טיפול">
            <Select value={treatmentId} onValueChange={(value) => setTreatmentId(value ?? "all")}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">הכל</SelectItem>
                {data.treatments.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="יומן">
            <Select value={staffId} onValueChange={(value) => setStaffId(value ?? "all")}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">הכל</SelectItem>
                {data.staff.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field label="סטטוס תשלום">
          <Select value={pay} onValueChange={(value) => setPay(value ?? "all")}>
            <SelectTrigger className="w-full md:max-w-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">הכל</SelectItem>
              <SelectItem value="unpaid">טרם שולם</SelectItem>
              <SelectItem value="deposit">מקדמה בלבד</SelectItem>
              <SelectItem value="full">שולם במלואו</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Metric label="מקדמות" value={formatMoney(deposits)} />
          <Metric label="יתרות" value={formatMoney(balances)} />
          <Metric label="סה״כ נגבה" value={formatMoney(deposits + balances)} />
          <Metric label="חשבוניות שהופקו" value={String(invoices)} />
        </section>
        <div className="space-y-2">
          {rows.map((item) => {
            const client = data.clients.find((person) => person.id === item.clientId)
            return (
              <article key={item.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{client?.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {treatmentOf(data, item.treatmentId)?.name} · {calendarLabel(data, item.staffId)} · {formatWhen(item.start)}
                    </p>
                  </div>
                  <p className="text-sm font-semibold">{formatMoney(collectedAmount(item))}</p>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {paymentLabel(item)}
                  {item.invoiceIssued ? ` · ${item.invoiceNumber}` : " · בלי חשבונית"}
                </p>
              </article>
            )
          })}
          {rows.length === 0 ? <p className="text-sm text-muted-foreground">אין תנועות בטווח הזה.</p> : null}
        </div>
      </PageBody>
    </>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
      <p className="text-lg font-bold text-primary">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </article>
  )
}
