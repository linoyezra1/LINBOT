"use client"

import { Banknote, CalendarDays, Clock3, FileText, Filter, Search, Wallet } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { AppointmentPayCard } from "@/components/appointment-pay-card"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatMoney, formatWhen, ymd } from "@/lib/format"
import { balanceDue, calendarLabel, clientOf, treatmentOf } from "@/lib/rules"
import { useApp } from "@/lib/store"
import type { Appointment } from "@/lib/types"
import { cn } from "@/lib/utils"

const FILTERS = [
  { id: "all", label: "הכל" },
  { id: "waiting_balance", label: "ממתין ליתרה" },
  { id: "paid", label: "שולם במלואו" },
  { id: "waiting_receipt", label: "ממתין לקבלה" },
  { id: "unpaid", label: "טרם שולם" },
] as const

type FilterId = (typeof FILTERS)[number]["id"]

function receiptCount(item: Appointment) {
  const saved = item.receipts?.length ?? 0
  if (saved > 0) return saved
  return item.invoiceIssued ? 1 : 0
}

function matchesFilter(item: Appointment, filter: FilterId) {
  const balance = balanceDue(item)
  const depositPaid = item.depositPaid
  const balancePaid = item.balancePaid || balance === 0
  const hasReceipt = receiptCount(item) > 0
  if (filter === "waiting_balance") return depositPaid && !balancePaid
  if (filter === "paid") return depositPaid && balancePaid
  if (filter === "waiting_receipt") return (depositPaid || item.balancePaid) && !hasReceipt
  if (filter === "unpaid") return !depositPaid && !item.balancePaid
  return true
}

export function RevenueView() {
  const { data } = useApp()
  const today = ymd(new Date())
  const monthStart = `${today.slice(0, 8)}01`
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(today)
  const [treatmentId, setTreatmentId] = useState("all")
  const [staffId, setStaffId] = useState("all")
  const [filter, setFilter] = useState<FilterId>("all")
  const [query, setQuery] = useState("")

  const ranged = useMemo(() => {
    return data.appointments
      .filter((item) => item.status !== "cancelled")
      .filter((item) => {
        const day = ymd(new Date(item.start))
        if (from && day < from) return false
        if (to && day > to) return false
        if (treatmentId !== "all" && item.treatmentId !== treatmentId) return false
        if (staffId !== "all" && item.staffId !== staffId) return false
        return true
      })
  }, [data.appointments, from, to, treatmentId, staffId])

  const rows = useMemo(() => {
    const needle = query.trim().replace(/[-\s]/g, "")
    return ranged
      .filter((item) => matchesFilter(item, filter))
      .filter((item) => {
        if (!needle) return true
        const client = clientOf(data, item.clientId)
        const haystack = `${client?.name || ""} ${(client?.phone || "").replace(/[-\s]/g, "")}`
        return haystack.includes(query.trim()) || haystack.replace(/[-\s]/g, "").includes(needle)
      })
      .sort((a, b) => b.start.localeCompare(a.start))
  }, [ranged, filter, query, data])

  const deposits = ranged.reduce((sum, item) => sum + (item.depositPaid ? item.depositDue : 0), 0)
  const balances = ranged.reduce((sum, item) => sum + (item.balancePaid ? balanceDue(item) : 0), 0)
  const openBalances = ranged.reduce((sum, item) => sum + (item.balancePaid ? 0 : balanceDue(item)), 0)
  const receipts = ranged.reduce((sum, item) => sum + receiptCount(item), 0)

  function clearFilters() {
    setFilter("all")
    setQuery("")
    setTreatmentId("all")
    setStaffId("all")
  }

  return (
    <>
      <PageHeader title="הכנסות" subtitle="כל התשלומים, המקדמות והקבלות של הקליניקה במקום אחד." />
      <PageBody>
        <section aria-label="סיכום הכנסות" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="הכנסות בטווח" value={formatMoney(deposits + balances)} note="מקדמות ויתרות שנגבו" icon={<Banknote size={18} />} />
          <Metric label="מקדמות שנגבו" value={formatMoney(deposits)} note="מכלל התורים בטווח" icon={<Wallet size={18} />} />
          <Metric label="יתרות פתוחות לגבייה" value={formatMoney(openBalances)} note="ממתינות לתשלום" icon={<Clock3 size={18} />} tone="amber" />
          <Metric label="קבלות שהופקו" value={String(receipts)} note="קבלות SmartBee בטווח" icon={<FileText size={18} />} />
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-[0_2px_12px_rgba(54,42,50,0.025)] sm:p-5">
          <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <label className="relative block w-full xl:max-w-[310px]">
              <Search size={17} className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label="חיפוש לפי שם או טלפון"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="חיפוש לפי שם או טלפון..."
                className="h-11 w-full rounded-xl border border-border bg-background pr-10 pl-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-primary/10"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="סינון תשלומים">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    "rounded-full px-3.5 py-2 text-xs font-medium transition sm:text-sm",
                    filter === item.id ? "bg-primary text-primary-foreground shadow-sm" : "border border-border bg-card text-muted-foreground hover:bg-secondary",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm text-muted-foreground">
              <CalendarDays size={16} />
              <input aria-label="מתאריך" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="bg-transparent text-xs outline-none" />
              <span>–</span>
              <input aria-label="עד תאריך" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="bg-transparent text-xs outline-none" />
            </div>
          </div>

          <div className="mb-4 grid gap-3 md:grid-cols-2">
            <Select value={treatmentId} onValueChange={(value) => setTreatmentId(value ?? "all")}>
              <SelectTrigger className="w-full">
                <SelectValue className="text-start">
                  {(value) => (value === "all" ? "כל הטיפולים" : treatmentOf(data, String(value ?? ""))?.name || "")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" label="כל הטיפולים">כל הטיפולים</SelectItem>
                {data.treatments.map((item) => (
                  <SelectItem key={item.id} value={item.id} label={item.name}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={staffId} onValueChange={(value) => setStaffId(value ?? "all")}>
              <SelectTrigger className="w-full">
                <SelectValue className="text-start">
                  {(value) => (value === "all" ? "כל היומנים" : calendarLabel(data, String(value ?? "")))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" label="כל היומנים">כל היומנים</SelectItem>
                {data.staff.map((item) => (
                  <SelectItem key={item.id} value={item.id} label={calendarLabel(data, item.id)}>
                    {calendarLabel(data, item.id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              תורים בטווח
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">{rows.length}</span>
            </div>
            <button type="button" onClick={clearFilters} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
              <Filter size={14} /> ניקוי סינון
            </button>
          </div>

          <div className="flex flex-col gap-3">
            {rows.map((item) => {
              const client = clientOf(data, item.clientId)
              const treatment = treatmentOf(data, item.treatmentId)
              return (
                <article key={item.id} className="grid gap-4 rounded-xl border border-border/90 bg-white p-4 transition hover:border-primary/20 sm:p-5 xl:grid-cols-[minmax(190px,0.8fr)_minmax(0,1.5fr)] xl:items-start">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">{client?.name || "לקוחה"}</h3>
                      <span className="rounded-md bg-[#f3eff3] px-2 py-1 text-[11px] font-medium text-primary">{treatment?.name || "טיפול"}</span>
                    </div>
                    {client?.phone ? <p className="mb-2 text-xs text-muted-foreground">{client.phone}</p> : null}
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarDays size={14} className="text-primary/70" />
                      {formatWhen(item.start)}
                      <span className="text-border">•</span>
                      {calendarLabel(data, item.staffId)}
                    </p>
                  </div>
                  <AppointmentPayCard
                    appointment={item}
                    customerName={client?.name || "לקוחה"}
                    customerPhone={client?.phone}
                    treatmentName={treatment?.name || "טיפול"}
                    tenantId={data.settings.tenantId}
                  />
                </article>
              )
            })}
            {rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border py-12 text-center">
                <Search className="mx-auto mb-3 text-muted-foreground" size={22} />
                <p className="text-sm font-medium">לא נמצאו תורים</p>
                <p className="mt-1 text-xs text-muted-foreground">נסי לשנות את החיפוש או את הסינון</p>
              </div>
            ) : null}
          </div>
        </section>
        <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">הקבלות מוצגות לניהול ומעקב אחר תשלומי הקליניקה</p>
      </PageBody>
    </>
  )
}

function Metric({ label, value, note, icon, tone }: { label: string; value: string; note: string; icon: ReactNode; tone?: "amber" }) {
  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-[0_2px_12px_rgba(54,42,50,0.025)] sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-2">
        <span className="text-xs font-medium leading-relaxed text-muted-foreground sm:text-sm">{label}</span>
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", tone === "amber" ? "bg-[#fbf2e2] text-[#9a7134]" : "bg-[#f3eff3] text-primary")}>{icon}</span>
      </div>
      <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">{note}</p>
    </article>
  )
}
