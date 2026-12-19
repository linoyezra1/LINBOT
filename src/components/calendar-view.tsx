"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { AppointmentDialog } from "@/components/appointment-dialog"
import { PageBody, PageHeader } from "@/components/app-shell"
import { BookDialog } from "@/components/book-dialog"
import { Button } from "@/components/ui/button"
import { addDays, addMonths, formatDay, formatMonth, formatShortDay, formatTime, parseYmd, startOfDay, ymd } from "@/lib/format"
import { clientOf, dayHours, treatmentOf, calendarLabel } from "@/lib/rules"
import { calendarPaint } from "@/lib/treatment-color"
import { useApp } from "@/lib/store"
import type { Appointment } from "@/lib/types"
import { cn } from "@/lib/utils"

const START_HOUR = 9
const END_HOUR = 19
const HOUR_PX = 56
const WEEKDAY_LABELS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"]
type CalendarViewMode = "day" | "week" | "month"

function selectedDayOffset(strip: HTMLElement, selected: HTMLElement) {
  const stripRect = strip.getBoundingClientRect()
  const selectedRect = selected.getBoundingClientRect()
  const visible = selectedRect.left >= stripRect.left - 1 && selectedRect.right <= stripRect.right + 1
  const delta = selectedRect.left + selectedRect.width / 2 - (stripRect.left + stripRect.width / 2)
  return { visible, delta }
}

function scrollStripByVisualDelta(strip: HTMLElement, selected: HTMLElement, delta: number, behavior: ScrollBehavior) {
  const before = strip.scrollLeft
  const selectedLeftBefore = selected.getBoundingClientRect().left
  strip.scrollLeft = before + 1
  let selectedLeftAfter = selected.getBoundingClientRect().left
  let probe = 1
  if (Math.abs(selectedLeftAfter - selectedLeftBefore) < 0.1) {
    strip.scrollLeft = before - 1
    selectedLeftAfter = selected.getBoundingClientRect().left
    probe = -1
  }
  strip.scrollLeft = before
  const selectedMovedLeft = selectedLeftAfter < selectedLeftBefore - 0.1
  const increaseMovesLeft = probe > 0 ? selectedMovedLeft : !selectedMovedLeft
  strip.scrollTo({ left: increaseMovesLeft ? before + delta : before - delta, behavior })
}

function keepSelectedDayInStrip(strip: HTMLElement, selected: HTMLElement) {
  let { visible, delta } = selectedDayOffset(strip, selected)
  if (!visible) {
    scrollStripByVisualDelta(strip, selected, delta, "auto")
    ;({ visible, delta } = selectedDayOffset(strip, selected))
  }
  if (!visible || Math.abs(delta) < 8) return
  const before = strip.scrollLeft
  scrollStripByVisualDelta(strip, selected, delta, "auto")
  if (!selectedDayOffset(strip, selected).visible) strip.scrollLeft = before
}

function centerSelectedDay(strip: HTMLElement, selected: HTMLElement, behavior: ScrollBehavior) {
  selected.scrollIntoView({ behavior, inline: "center", block: "nearest" })
  if (behavior === "smooth") return window.setTimeout(() => keepSelectedDayInStrip(strip, selected), 360)
  keepSelectedDayInStrip(strip, selected)
  return 0
}

export function CalendarView() {
  const { data } = useApp()
  const [day, setDay] = useState(() => startOfDay(new Date()))
  const [view, setView] = useState<CalendarViewMode>("day")
  const [bookOpen, setBookOpen] = useState(false)
  const [preset, setPreset] = useState<{ staffId?: string; start?: string }>()
  const [appointmentId, setAppointmentId] = useState<string | null>(null)
  const weekStripRef = useRef<HTMLDivElement>(null)
  const selectedDayRef = useRef<HTMLButtonElement>(null)
  const centeredOnce = useRef(false)
  const week = useMemo(() => {
    const start = startOfDay(day)
    start.setDate(start.getDate() - start.getDay())
    return Array.from({ length: 7 }, (_, index) => addDays(start, index))
  }, [day])
  const hours = dayHours(data, day)
  const dayKey = ymd(day)
  const todayKey = ymd(new Date())
  const appointments = data.appointments.filter((item) => ymd(new Date(item.start)) === dayKey && item.status !== "cancelled")
  const weekAppointments = data.appointments.filter((item) => {
    const key = ymd(new Date(item.start))
    return item.status !== "cancelled" && week.some((date) => ymd(date) === key)
  })
  const monthCells = useMemo(() => {
    const start = startOfDay(new Date(day.getFullYear(), day.getMonth(), 1))
    start.setDate(start.getDate() - start.getDay())
    return Array.from({ length: 42 }, (_, index) => addDays(start, index))
  }, [day])
  const periodLabel =
    view === "month"
      ? formatMonth(day)
      : view === "week"
        ? `${formatShortDay(week[0])} – ${formatShortDay(week[6])}`
        : formatDay(day)

  useEffect(() => {
    if (view !== "day") return
    const strip = weekStripRef.current
    const selected = selectedDayRef.current
    if (!strip || !selected) return
    const behavior: ScrollBehavior = centeredOnce.current ? "smooth" : "auto"
    centeredOnce.current = true
    let frame2 = 0
    let settleTimer = 0
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        settleTimer = centerSelectedDay(strip, selected, behavior) || 0
      })
    })
    const onResize = () => centerSelectedDay(strip, selected, "auto")
    window.addEventListener("resize", onResize)
    return () => {
      cancelAnimationFrame(frame1)
      cancelAnimationFrame(frame2)
      window.clearTimeout(settleTimer)
      window.removeEventListener("resize", onResize)
    }
  }, [dayKey, view])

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
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">{periodLabel}</p>
          <div className="flex items-center gap-1">
            <div className="flex rounded-lg bg-card p-0.5 ring-1 ring-foreground/10">
              {(
                [
                  ["day", "יום"],
                  ["week", "שבוע"],
                  ["month", "חודש"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setView(mode)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[11px] font-medium",
                    view === mode ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            {dayKey === todayKey && view === "day" ? (
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">היום</span>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setDay(startOfDay(new Date()))
                  setView("day")
                }}
              >
                היום
              </Button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => setDay(view === "month" ? addMonths(day, -1) : addDays(day, -7))}
            aria-label={view === "month" ? "החודש הקודם" : "השבוע הקודם"}
          >
            <ChevronRight />
          </Button>
          {view === "day" ? (
            <div ref={weekStripRef} className="flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain">
              {week.map((date) => {
                const key = ymd(date)
                const active = key === dayKey
                const today = key === todayKey
                return (
                  <button
                    key={key}
                    ref={active ? selectedDayRef : undefined}
                    type="button"
                    onClick={() => setDay(startOfDay(date))}
                    className={cn(
                      "min-w-16 flex-1 shrink-0 rounded-xl px-2 py-2 text-center text-xs font-medium",
                      active ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-foreground/10",
                      today && !active && "ring-2 ring-primary/50",
                    )}
                  >
                    <span className="block">{formatShortDay(date)}</span>
                    {today ? <span className="mt-0.5 block text-[10px] font-semibold">היום</span> : null}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="min-w-0 flex-1 text-center text-sm font-medium">{periodLabel}</p>
          )}
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => setDay(view === "month" ? addMonths(day, 1) : addDays(day, 7))}
            aria-label={view === "month" ? "החודש הבא" : "השבוע הבא"}
          >
            <ChevronLeft />
          </Button>
        </div>

        {view === "week" ? (
          <WeekAgenda
            week={week}
            appointments={weekAppointments}
            todayKey={todayKey}
            onOpenDay={(date) => {
              setDay(startOfDay(date))
              setView("day")
            }}
            onOpenAppointment={setAppointmentId}
          />
        ) : view === "month" ? (
          <MonthGrid
            day={day}
            cells={monthCells}
            appointments={data.appointments.filter((item) => item.status !== "cancelled")}
            todayKey={todayKey}
            onOpenDay={(date) => {
              setDay(startOfDay(date))
              setView("day")
            }}
          />
        ) : hours?.closed ? (
          <p className="rounded-xl bg-card px-4 py-8 text-center text-sm text-muted-foreground ring-1 ring-foreground/10">
            הקליניקה סגורה ביום הזה.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            <div className="border-b border-border px-3 py-2 text-center">
              <p className="text-sm font-semibold">{formatDay(day)}</p>
            </div>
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
        {view === "day" ? (
          <p className="text-xs text-muted-foreground">לחיצה על שעה פנויה פותחת קביעת תור ביומן הזה. יומן אחר יכול להיות תפוס באותו זמן.</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {view === "week" ? "לחיצה על יום פותחת את תצוגת היום. לחיצה על תור פותחת את פרטי התור." : "לחיצה על יום פותחת את תצוגת היום."}
          </p>
        )}
      </PageBody>
      <BookDialog open={bookOpen} onOpenChange={setBookOpen} preset={preset} />
      <AppointmentDialog appointmentId={appointmentId} onClose={() => setAppointmentId(null)} />
    </>
  )
}

function WeekAgenda({
  week,
  appointments,
  todayKey,
  onOpenDay,
  onOpenAppointment,
}: {
  week: Date[]
  appointments: Appointment[]
  todayKey: string
  onOpenDay: (date: Date) => void
  onOpenAppointment: (id: string) => void
}) {
  const { data } = useApp()
  return (
    <div className="space-y-2">
      {week.map((date) => {
        const key = ymd(date)
        const items = appointments
          .filter((item) => ymd(new Date(item.start)) === key)
          .sort((a, b) => a.start.localeCompare(b.start))
        return (
          <section key={key} className="rounded-xl bg-card ring-1 ring-foreground/10">
            <button type="button" onClick={() => onOpenDay(date)} className="flex w-full items-center justify-between px-3 py-2 text-start">
              <span className="text-sm font-semibold">{formatDay(date)}</span>
              {key === todayKey ? <span className="text-[11px] font-medium text-primary">היום</span> : null}
            </button>
            {items.length ? (
              <div className="space-y-1 border-t border-border px-2 py-2">
                {items.map((item) => {
                  const treatment = treatmentOf(data, item.treatmentId)
                  const client = clientOf(data, item.clientId)
                  const paint = calendarPaint(treatment?.color, item.treatmentId)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenAppointment(item.id)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start"
                      style={{ backgroundColor: paint.soft }}
                    >
                      <span className="w-12 shrink-0 text-xs font-semibold">{formatTime(item.start)}</span>
                      <span className="min-w-0 flex-1 truncate text-xs">
                        {client?.name} · {treatment?.name || "טיפול"} · {calendarLabel(data, item.staffId)}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">אין תורים ביום הזה.</p>
            )}
          </section>
        )
      })}
    </div>
  )
}

function MonthGrid({
  day,
  cells,
  appointments,
  todayKey,
  onOpenDay,
}: {
  day: Date
  cells: Date[]
  appointments: Appointment[]
  todayKey: string
  onOpenDay: (date: Date) => void
}) {
  const { data } = useApp()
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <div className="grid grid-cols-7 border-b border-border">
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} className="px-1 py-2 text-center text-[11px] font-medium text-muted-foreground">
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((date) => {
          const key = ymd(date)
          const inMonth = date.getMonth() === day.getMonth()
          const items = appointments
            .filter((item) => ymd(new Date(item.start)) === key)
            .sort((a, b) => a.start.localeCompare(b.start))
          return (
            <button
              key={key}
              type="button"
              onClick={() => onOpenDay(date)}
              className={cn(
                "min-h-16 border-s border-t border-border px-1 py-1 text-start",
                !inMonth && "bg-muted/40 text-muted-foreground",
                key === todayKey && "bg-primary/10",
              )}
            >
              <span className={cn("block text-[11px] font-semibold", key === todayKey && "text-primary")}>{date.getDate()}</span>
              <span className="mt-0.5 block space-y-0.5">
                {items.slice(0, 2).map((item) => {
                  const client = clientOf(data, item.clientId)
                  return (
                    <span key={item.id} className="block truncate text-[10px] leading-tight">
                      <span className="md:hidden">{formatTime(item.start)}</span>
                      <span className="hidden md:inline">
                        {formatTime(item.start)} {client?.name}
                      </span>
                    </span>
                  )
                })}
                {items.length > 2 ? <span className="block text-[10px] text-muted-foreground">+{items.length - 2}</span> : null}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
