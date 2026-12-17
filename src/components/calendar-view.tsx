"use client"

import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { AppointmentDialog } from "@/components/appointment-dialog"
import { PageBody, PageHeader } from "@/components/app-shell"
import { BookDialog } from "@/components/book-dialog"
import { Button } from "@/components/ui/button"
import { addDays, formatShortDay, formatTime, parseYmd, startOfDay, ymd } from "@/lib/format"
import { clientOf, dayHours, treatmentOf, calendarLabel } from "@/lib/rules"
import { calendarPaint } from "@/lib/treatment-color"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"

const START_HOUR = 9
const END_HOUR = 19
const HOUR_PX = 56

export function CalendarView() {
  const { data } = useApp()
  const [day, setDay] = useState(() => startOfDay(new Date()))
  const [bookOpen, setBookOpen] = useState(false)
  const [preset, setPreset] = useState<{ staffId?: string; start?: string }>()
  const [appointmentId, setAppointmentId] = useState<string | null>(null)
  const week = useMemo(() => {
    const start = startOfDay(day)
    start.setDate(start.getDate() - start.getDay())
    return Array.from({ length: 7 }, (_, index) => addDays(start, index))
  }, [day])
  const hours = dayHours(data, day)
  const dayKey = ymd(day)
  const appointments = data.appointments.filter((item) => ymd(new Date(item.start)) === dayKey && item.status !== "cancelled")

  function openAt(staffId: string, event: React.MouseEvent<HTMLDivElement>) {
    if (!hours || hours.closed) return
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientY - rect.top) / rect.height
    const raw = START_HOUR + ratio * (END_HOUR - START_HOUR)
    const h = Math.min(END_HOUR - 1, Math.max(START_HOUR, Math.floor(raw)))
    const m = raw - Math.floor(raw) >= 0.5 ? 30 : 0
    setPreset({ staffId, start: parseYmd(dayKey, `${String(h).padStart(2, "0")}:${m === 0 ? "00" : "30"}`).toISOString() })
    setBookOpen(true)
  }

  return (
    <>
      <PageHeader
        title="יומנים"
        subtitle="כל יומן עומד בפני עצמו, ואפשר לטפל במקביל"
        action={
          <Button
            type="button"
            onClick={() => {
              setPreset(undefined)
              setBookOpen(true)
            }}
          >
            תור חדש
          </Button>
        }
      />
      <PageBody>
        <div className="flex items-center gap-2">
          <Button type="button" size="icon" variant="outline" onClick={() => setDay(addDays(day, -7))} aria-label="השבוע הקודם">
            <ChevronRight />
          </Button>
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {week.map((date) => {
              const active = ymd(date) === dayKey
              return (
                <button
                  key={ymd(date)}
                  type="button"
                  onClick={() => setDay(startOfDay(date))}
                  className={cn(
                    "min-w-16 flex-1 rounded-xl px-2 py-2 text-center text-xs font-medium",
                    active ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-foreground/10",
                  )}
                >
                  {formatShortDay(date)}
                </button>
              )
            })}
          </div>
          <Button type="button" size="icon" variant="outline" onClick={() => setDay(addDays(day, 7))} aria-label="השבוע הבא">
            <ChevronLeft />
          </Button>
        </div>

        {hours?.closed ? (
          <p className="rounded-xl bg-card px-4 py-8 text-center text-sm text-muted-foreground ring-1 ring-foreground/10">
            הקליניקה סגורה ביום הזה.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            <div
              className="grid border-b border-border"
              style={{ gridTemplateColumns: `3rem repeat(${data.staff.length}, minmax(0,1fr))` }}
            >
              <div />
              {data.staff.map((person) => (
                <div key={person.id} className="border-s border-border px-2 py-2 text-center">
                  <p className="text-xs font-semibold">{calendarLabel(data, person.id)}</p>
                </div>
              ))}
            </div>
            <div className="grid" style={{ gridTemplateColumns: `3rem repeat(${data.staff.length}, minmax(0,1fr))` }}>
              <div className="relative" style={{ height: (END_HOUR - START_HOUR) * HOUR_PX }}>
                {Array.from({ length: END_HOUR - START_HOUR }, (_, index) => (
                  <div key={index} className="absolute inset-x-0 text-[10px] text-muted-foreground" style={{ top: index * HOUR_PX }}>
                    <span className="px-1">{String(START_HOUR + index).padStart(2, "0")}:00</span>
                  </div>
                ))}
              </div>
              {data.staff.map((person) => (
                <div
                  key={person.id}
                  className="relative border-s border-border"
                  style={{ height: (END_HOUR - START_HOUR) * HOUR_PX }}
                  onClick={(event) => openAt(person.id, event)}
                >
                  {Array.from({ length: END_HOUR - START_HOUR }, (_, index) => (
                    <div key={index} className="absolute inset-x-0 border-t border-border/70" style={{ top: index * HOUR_PX }} />
                  ))}
                  {appointments
                    .filter((item) => item.staffId === person.id)
                    .map((item) => {
                      const treatment = treatmentOf(data, item.treatmentId)
                      const client = clientOf(data, item.clientId)
                      const duration = item.durationMin || treatment?.durationMin || 60
                      const buffer = item.bufferMin ?? treatment?.bufferMin ?? 0
                      const date = new Date(item.start)
                      const top = ((date.getHours() + date.getMinutes() / 60) - START_HOUR) * HOUR_PX
                      const height = Math.max(28, (duration / 60) * HOUR_PX - 4)
                      const bufferHeight = (buffer / 60) * HOUR_PX
                      const pending = item.status === "pending_declaration"
                      const paint = calendarPaint(treatment?.color, item.treatmentId)
                      return (
                        <div key={item.id}>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              setAppointmentId(item.id)
                            }}
                            className="absolute inset-x-1 overflow-hidden rounded-lg px-1.5 py-1 text-start text-foreground"
                            style={{
                              top,
                              height,
                              backgroundColor: pending ? paint.soft : paint.bg,
                              boxShadow: pending ? `inset 0 0 0 1px ${paint.ink}` : `inset 0 0 0 1px ${paint.ring}`,
                              border: pending ? `1px dashed ${paint.ink}` : undefined,
                            }}
                          >
                            <span className="block truncate text-[11px] font-semibold">
                              {formatTime(item.start)} {client?.name}
                            </span>
                            <span className="block truncate text-[10px]">
                              {pending ? "ממתין להצהרה · " : ""}
                              {treatment?.name}
                              {item.source === "whatsapp" ? " · וואטסאפ" : ""}
                            </span>
                          </button>
                          {bufferHeight > 6 ? (
                            <div
                              className="pointer-events-none absolute inset-x-1 rounded-b-md"
                              style={{ top: top + height, height: bufferHeight, backgroundColor: paint.soft }}
                            />
                          ) : null}
                        </div>
                      )
                    })}
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">לחיצה על שעה פנויה פותחת קביעת תור ביומן הזה. יומן אחר יכול להיות תפוס באותו זמן.</p>
      </PageBody>
      <BookDialog open={bookOpen} onOpenChange={setBookOpen} preset={preset} />
      <AppointmentDialog appointmentId={appointmentId} onClose={() => setAppointmentId(null)} />
    </>
  )
}
