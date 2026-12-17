"use client"

import Link from "next/link"
import { useState } from "react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { StatusBadge, seriesLabel } from "@/components/badges"
import { Button } from "@/components/ui/button"
import { addDays, formatShortDay, formatTime, formatWhen, startOfDay, ymd } from "@/lib/format"
import { birthdayItems, calendarLabel, clientOf, clientReminders, paymentLabel, retentionItems, staffReminders, treatmentOf } from "@/lib/rules"
import { useApp } from "@/lib/store"

export function DashboardView() {
  const { data, review, sendReminder, sendStaffReminder, sendBirthday, sendRetention } = useApp()
  const [when] = useState(() => new Date())
  const today = ymd(when)
  const tomorrow = ymd(addDays(when, 1))
  const upcoming = data.appointments
    .filter((item) => item.status !== "cancelled" && item.status !== "no_show")
    .filter((item) => {
      const day = ymd(new Date(item.start))
      return day === today || day === tomorrow
    })
    .sort((a, b) => a.start.localeCompare(b.start))
  const healthAlerts = data.alerts.filter((item) => item.kind === "health" && !item.resolved)
  const pending = data.reviews.filter((item) => item.status === "pending")
  const openDeposits = data.appointments.filter(
    (item) =>
      (item.status === "reserved" || item.status === "confirmed") &&
      !item.depositPaid &&
      new Date(item.start) > when,
  )
  const birthdays = birthdayItems(data, when)
  const retention = retentionItems(data, when)
  const reminders = data.appointments
    .filter((item) => item.status === "reserved" || item.status === "confirmed" || item.status === "completed")
    .flatMap((appointment) => {
      if (appointment.status === "cancelled") return []
      const clientOnes = clientReminders(appointment, data)
        .filter((item) => {
          if (ymd(item.at) !== today) return false
          if (item.kind === "aftercare" || item.kind === "healing") return true
          return appointment.status !== "completed"
        })
        .map((item) => ({
          ...item,
          appointment,
          audience: "client" as const,
          sent: data.sentReminderIds.includes(`${appointment.id}:client:${item.kind}`),
        }))
      const staffOnes =
        appointment.status === "completed"
          ? []
          : staffReminders(appointment, data)
              .filter((item) => ymd(item.at) === today)
              .map((item) => ({
                ...item,
                appointment,
                audience: "staff" as const,
                sent: data.sentReminderIds.includes(`${appointment.id}:staff:${item.kind}`),
              }))
      return [...clientOnes, ...staffOnes]
    })

  return (
    <>
      <PageHeader title={data.settings.businessName} subtitle={formatShortDay(startOfDay(when))} />
      <PageBody>
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="תורים להיום ומחר" value={String(upcoming.length)} />
          <Stat label="גבות לאישור" value={String(pending.length)} />
          <Stat label="מקדמות פתוחות" value={String(openDeposits.length)} />
          <Stat label="ימי הולדת השבוע" value={String(birthdays.length)} />
        </section>

        {pending.length > 0 ? (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">אישור גבות</h2>
            {pending.map((item) => {
              const client = clientOf(data, item.clientId)
              return (
                <article key={item.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                  <p className="text-sm font-medium">{client?.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">תמונת גבות ללא איפור ממתינה לאישור לפני קביעת תור.</p>
                  <div className="mt-3 flex gap-2">
                    <Button type="button" onClick={() => review(item.id, true)}>
                      מאשרת, מתקדמים
                    </Button>
                    <Button type="button" variant="outline" onClick={() => review(item.id, false)}>
                      לא מתאימה
                    </Button>
                  </div>
                </article>
              )
            })}
          </section>
        ) : null}

        {healthAlerts.length > 0 ? (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-destructive">התראות בריאות</h2>
            {healthAlerts.map((item) => (
              <article key={item.id} className="rounded-xl bg-destructive/10 p-4 ring-1 ring-destructive/30">
                <p className="text-sm font-medium text-destructive">{item.title}</p>
                <p className="mt-1 text-xs">{item.body}</p>
              </article>
            ))}
          </section>
        ) : null}

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">היום ומחר</h2>
            <Link href="/calendar" className="text-xs font-medium text-primary">
              ליומן
            </Link>
          </div>
          <div className="space-y-2">
            {upcoming.length === 0 ? <Empty text="אין תורים להיום ולמחר." /> : null}
            {upcoming.map((appointment) => {
              const client = clientOf(data, appointment.clientId)
              const treatment = treatmentOf(data, appointment.treatmentId)
              const label = calendarLabel(data, appointment.staffId)
              const day = ymd(new Date(appointment.start)) === today ? "היום" : "מחר"
              return (
                <Link
                  key={appointment.id}
                  href={`/clients/${appointment.clientId}`}
                  className="flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10"
                >
                  <div className="w-14 shrink-0 text-center">
                    <p className="text-[11px] text-muted-foreground">{day}</p>
                    <p className="text-sm font-semibold">{formatTime(appointment.start)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{client?.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {treatment?.name} · {label}
                      {appointment.source === "whatsapp" ? " · וואטסאפ" : ""}
                      {treatment ? ` · ${seriesLabel(appointment.seriesIndex, treatment.protocol)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge status={appointment.status} />
                    <span className="text-[11px] text-muted-foreground">{paymentLabel(appointment)}</span>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold">תזכורות להיום</h2>
          {reminders.length === 0 ? <Empty text="אין פעימות תזכורת שחלות היום." /> : null}
          <div className="space-y-2">
            {reminders.map((item) => {
              const client = clientOf(data, item.appointment.clientId)
              const treatment = treatmentOf(data, item.appointment.treatmentId)
              return (
                <article key={`${item.appointment.id}-${item.audience}-${item.kind}`} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                  <p className="text-sm font-medium">
                    {item.audience === "client" ? client?.name : "לקוסמטיקאית"} · {item.label}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {treatment?.name} · {formatWhen(item.appointment.start)}
                  </p>
                  <div className="mt-3">
                    {item.sent ? (
                      <p className="text-xs text-primary">נשלח</p>
                    ) : item.audience === "client" ? (
                      <Button type="button" size="sm" onClick={() => sendReminder(item.appointment.id, item.kind)}>
                        שליחה ללקוחה
                      </Button>
                    ) : (
                      <Button type="button" size="sm" variant="outline" onClick={() => sendStaffReminder(item.appointment.id, item.kind)}>
                        שליחה למנהלת
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <h2 className="text-sm font-semibold">שימור לקוחות</h2>
            {retention.length === 0 ? <Empty text="אין תזכורות שימור בחלון הקרוב." /> : null}
            {retention.map((item) => {
              const client = clientOf(data, item.clientId)
              const sent = data.sentRetentionIds.includes(item.id)
              return (
                <article key={item.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                  <p className="text-sm font-medium">{client?.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.kind === "micro" ? "11 חודשים אחרי הטיפול השני" : "3 שבועות אחרי עיצוב גבות"} · {formatShortDay(item.due)}
                  </p>
                  <p className="mt-2 text-sm">{item.text}</p>
                  <div className="mt-3">
                    {sent ? (
                      <p className="text-xs text-primary">נשלח</p>
                    ) : (
                      <Button type="button" size="sm" onClick={() => sendRetention(item.id, item.clientId, item.text)}>
                        שליחה בוואטסאפ
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
          <div className="space-y-2">
            <h2 className="text-sm font-semibold">ימי הולדת</h2>
            {birthdays.length === 0 ? <Empty text="אין ימי הולדת בשבוע הקרוב." /> : null}
            {birthdays.map((item) => {
              const sent = data.sentBirthdayIds.includes(`${item.client.id}:${when.getFullYear()}`)
              return (
                <article key={item.client.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                  <p className="text-sm font-medium">{item.client.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatShortDay(item.when)}</p>
                  <p className="mt-2 text-sm text-muted-foreground">{data.settings.birthdayMessage}</p>
                  <div className="mt-3">
                    {sent ? (
                      <p className="text-xs text-primary">נשלח</p>
                    ) : (
                      <Button type="button" size="sm" onClick={() => sendBirthday(item.client.id)}>
                        שליחת הטבה
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      </PageBody>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
      <p className="text-2xl font-bold text-primary">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </article>
  )
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl bg-card px-3 py-4 text-sm text-muted-foreground ring-1 ring-foreground/10">{text}</p>
}
