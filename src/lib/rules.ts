import type { AppData, Appointment, BookInput, ClientStanding, ProtocolKind, Treatment } from "@/lib/types"
import { addDays, addMinutes, addMonths, formatMoney, parseYmd, startOfDay, ymd } from "@/lib/format"

export function treatmentOf(data: AppData, id: string) {
  return data.treatments.find((item) => item.id === id)
}

export function clientOf(data: AppData, id: string) {
  return data.clients.find((item) => item.id === id)
}

export function staffOf(data: AppData, id: string) {
  return data.staff.find((item) => item.id === id)
}

export function memberOf(data: AppData, id: string) {
  return data.members.find((item) => item.id === id)
}

export function calendarLabel(data: AppData, staffId: string) {
  const calendar = staffOf(data, staffId)
  if (!calendar) return ""
  const member = memberOf(data, calendar.memberId)
  return member ? `${member.name} · ${calendar.name}` : calendar.name
}

export function appointmentEnd(appointment: Appointment, data: AppData) {
  const treatment = treatmentOf(data, appointment.treatmentId)
  const duration = appointment.durationMin || treatment?.durationMin || 60
  const buffer = appointment.bufferMin ?? treatment?.bufferMin ?? 0
  return addMinutes(new Date(appointment.start), duration + buffer)
}

export function activeAppointments(data: AppData) {
  return data.appointments.filter(
    (item) => item.status !== "cancelled" && item.status !== "no_show",
  )
}

export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && bStart < aEnd
}

export type SeriesInfo = {
  nextIndex: number
  lastCompleted?: Appointment
  earliest?: Date
  renewal: boolean
  asNew: boolean
}

export function microSeries(data: AppData, clientId: string, treatment: Treatment, now = new Date()): SeriesInfo {
  const completed = activeAppointments(data)
    .filter((item) => item.clientId === clientId && item.status === "completed")
    .filter((item) => treatmentOf(data, item.treatmentId)?.protocol === "micropigmentation")
    .sort((a, b) => a.start.localeCompare(b.start))
  const open = activeAppointments(data).filter(
    (item) =>
      item.clientId === clientId &&
      (item.status === "reserved" || item.status === "confirmed" || item.status === "pending_declaration") &&
      treatmentOf(data, item.treatmentId)?.protocol === "micropigmentation",
  )
  const lastCompleted = completed[completed.length - 1]
  if (
    lastCompleted &&
    startOfDay(addMonths(new Date(lastCompleted.start), treatment.newClientAfterMonths)) <= startOfDay(now)
  ) {
    return { nextIndex: 1, lastCompleted, renewal: false, asNew: true }
  }
  if (
    lastCompleted &&
    lastCompleted.seriesIndex >= 2 &&
    startOfDay(addMonths(new Date(lastCompleted.start), data.settings.microRetentionMonths)) <= startOfDay(now)
  ) {
    return { nextIndex: 1, lastCompleted, renewal: true, asNew: false }
  }
  const nextIndex = completed.length + open.length + 1
  let earliest: Date | undefined
  if (nextIndex === 2 && lastCompleted) {
    earliest = addDays(new Date(lastCompleted.start), data.settings.microGapDays)
  }
  return { nextIndex, lastCompleted, earliest, renewal: false, asNew: false }
}

export function gapMessage(earliest: Date) {
  const label = new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "long",
  }).format(earliest)
  return `לא ניתן לקבוע לפני שעבר חודש מהטיפול הראשון. המועד המוקדם ביותר הוא ${label}.`
}

export function staffForTreatment(data: AppData, treatmentId: string) {
  return data.staff.filter((person) => person.treatmentIds.includes(treatmentId))
}

export function dayHours(data: AppData, date: Date) {
  return data.settings.hours.find((item) => item.day === date.getDay())
}

export function slotsForDay(
  data: AppData,
  treatmentId: string,
  day: Date,
  now = new Date(),
  clientId?: string,
) {
  const treatment = treatmentOf(data, treatmentId)
  const hours = dayHours(data, day)
  if (!treatment || !hours || hours.closed) return []
  const open = parseYmd(ymd(day), hours.open)
  const close = parseYmd(ymd(day), hours.close)
  const people = staffForTreatment(data, treatmentId)
  const occupied = clientId
    ? visitPlan(data, clientId, treatment, now).occupiedMin
    : treatment.durationMin + treatment.bufferMin
  const slots: { start: string; staffId: string }[] = []
  for (const person of people) {
    let cursor = new Date(open)
    while (addMinutes(cursor, occupied) <= close) {
      const end = addMinutes(cursor, occupied)
      const busy = activeAppointments(data).some((item) => {
        if (item.staffId !== person.id) return false
        return overlaps(cursor, end, new Date(item.start), appointmentEnd(item, data))
      })
      if (cursor.getTime() > now.getTime() && !busy) {
        slots.push({ start: cursor.toISOString(), staffId: person.id })
      }
      cursor = addMinutes(cursor, 30)
    }
  }
  return slots.sort((a, b) => a.start.localeCompare(b.start))
}

export function openDays(
  data: AppData,
  treatmentId: string,
  earliest?: Date,
  now = new Date(),
  clientId?: string,
) {
  const days: string[] = []
  const min = earliest ? startOfDay(earliest) : startOfDay(now)
  for (let i = 0; i < 14 && days.length < 8; i++) {
    const day = addDays(startOfDay(now), i)
    if (day < min) continue
    if (slotsForDay(data, treatmentId, day, now, clientId).length > 0) days.push(ymd(day))
  }
  return days
}

export function evaluateBooking(data: AppData, input: BookInput, now = new Date()) {
  const treatment = treatmentOf(data, input.treatmentId)
  const client = clientOf(data, input.clientId)
  const staff = staffOf(data, input.staffId)
  if (!treatment || !treatment.active) return { ok: false as const, message: "הטיפול לא פעיל." }
  if (!client) return { ok: false as const, message: "לא נמצאה לקוחה." }
  if (!staff || !staff.treatmentIds.includes(treatment.id)) {
    return { ok: false as const, message: "היומן שנבחר לא מבצע את הטיפול הזה." }
  }
  const start = new Date(input.start)
  if (Number.isNaN(start.getTime())) return { ok: false as const, message: "מועד לא תקין." }
  if (start.getTime() <= now.getTime()) {
    return { ok: false as const, message: "אי אפשר לקבוע מועד שכבר עבר." }
  }
  const hours = dayHours(data, start)
  if (!hours || hours.closed) return { ok: false as const, message: "הקליניקה סגורה ביום הזה." }
  const open = parseYmd(ymd(start), hours.open)
  const close = parseYmd(ymd(start), hours.close)
  const plan = visitPlan(data, client.id, treatment, now)
  const end = addMinutes(start, plan.occupiedMin)
  if (start < open || end > close) {
    return { ok: false as const, message: "השעה מחוץ לשעות הפעילות, או שהטיפול כולל זמן ההתארגנות נגמר אחרי הסגירה." }
  }
  const clash = activeAppointments(data).some((item) => {
    if (item.staffId !== staff.id) return false
    return overlaps(start, end, new Date(item.start), appointmentEnd(item, data))
  })
  if (clash) {
    return {
      ok: false as const,
      message: "בשעה הזו כבר יש תור ביומן הזה. יומן אחר של אותה קוסמטיקאית יכול לעבוד במקביל.",
    }
  }
  let seriesIndex = 1
  if (treatment.protocol === "micropigmentation") {
    const series = microSeries(data, client.id, treatment, now)
    seriesIndex = series.asNew ? 1 : series.nextIndex
    if (!series.asNew && series.earliest && start < series.earliest) {
      return { ok: false as const, message: gapMessage(series.earliest) }
    }
  }
  return { ok: true as const, seriesIndex, treatment, client, staff, start, end, plan }
}

export function balanceDue(appointment: Appointment) {
  return Math.max(0, appointment.price - appointment.depositDue)
}

export function collectedAmount(appointment: Appointment) {
  return (
    (appointment.depositPaid ? appointment.depositDue : 0) +
    (appointment.balancePaid ? balanceDue(appointment) : 0)
  )
}

export function paymentLabel(appointment: Appointment) {
  if (!appointment.depositPaid && !appointment.balancePaid) return "טרם שולם"
  if (appointment.depositPaid && appointment.balancePaid) return "שולם במלואו"
  if (appointment.depositPaid) return "שולמה מקדמה"
  return "שולמה יתרה"
}

export function needsHealth() {
  return true
}

export function needsIntake(protocol: ProtocolKind, series: SeriesInfo) {
  if (protocol !== "micropigmentation") return false
  if (series.asNew) return true
  return !series.lastCompleted
}

export function clientStanding(data: AppData, clientId: string, treatment: Treatment, now = new Date()): ClientStanding {
  const last = activeAppointments(data)
    .filter(
      (item) =>
        item.clientId === clientId &&
        item.status === "completed" &&
        treatmentOf(data, item.treatmentId)?.protocol === treatment.protocol,
    )
    .sort((a, b) => a.start.localeCompare(b.start))
    .at(-1)
  if (!last) return "new"
  if (startOfDay(addMonths(new Date(last.start), treatment.newClientAfterMonths)) <= startOfDay(now)) return "new"
  return "returning"
}

export function visitPlan(data: AppData, clientId: string, treatment: Treatment, now = new Date()) {
  const standing = clientStanding(data, clientId, treatment, now)
  const durationMin = standing === "new" ? treatment.newClientDurationMin : treatment.durationMin
  const price = standing === "new" ? treatment.newClientPrice : treatment.price
  return {
    standing,
    durationMin,
    price,
    bufferMin: treatment.bufferMin,
    occupiedMin: durationMin + treatment.bufferMin,
  }
}

export function cancellationPolicy(hoursUntil: number, treatment: Treatment, deposit: number) {
  if (hoursUntil >= treatment.cancellationWindowHours) {
    return `הביטול הוא לפחות ${treatment.cancellationWindowHours} שעות מראש, בלי דמי ביטול.`
  }
  if (hoursUntil >= treatment.depositOnlyHours) {
    return `נותרו פחות מ-${treatment.cancellationWindowHours} שעות ולפחות ${treatment.depositOnlyHours} שעות. נשמרת המקדמה בלבד (${formatMoney(deposit)}).`
  }
  return `הביטול הוא פחות מ-${treatment.depositOnlyHours} שעות לפני התור. נשמרת המקדמה בלבד (${formatMoney(deposit)}).`
}

export type ReminderKind = "week" | "day" | "soon" | "healing" | "aftercare"

export function clientReminders(appointment: Appointment, data: AppData) {
  const treatment = treatmentOf(data, appointment.treatmentId)
  const start = new Date(appointment.start)
  const settings = data.settings
  const items: { kind: ReminderKind; at: Date; label: string }[] = [
    {
      kind: "week",
      at: addDays(start, -settings.clientReminderDaysBefore),
      label: `${settings.clientReminderDaysBefore} ימים לפני התור`,
    },
    {
      kind: "day",
      at: addMinutes(start, -settings.clientReminderHoursBeforeDay * 60),
      label: `${settings.clientReminderHoursBeforeDay} שעות לפני התור`,
    },
    {
      kind: "soon",
      at: addMinutes(start, -settings.clientReminderHoursBefore * 60),
      label: `${settings.clientReminderHoursBefore} שעות לפני התור`,
    },
  ]
  const treatmentEnd = addMinutes(new Date(appointment.start), appointment.durationMin || treatment?.durationMin || 60)
  if (
    treatment?.protocol === "micropigmentation" &&
    settings.sendHealingStages &&
    data.protocols.healingStages.trim()
  ) {
    items.push({
      kind: "healing",
      at: treatmentEnd,
      label: "שלבי החלמה בשעת סיום הטיפול",
    })
  }
  const aftercare =
    treatment?.protocol === "micropigmentation"
      ? settings.sendAftercareMicro
        ? data.protocols.aftercareMicro
        : ""
      : data.protocols.aftercareRegular
  if (aftercare.trim()) {
    const aftercareAt = addMinutes(treatmentEnd, settings.aftercareHoursAfter * 60)
    items.push({
      kind: "aftercare",
      at: aftercareAt,
      label:
        settings.aftercareHoursAfter > 0
          ? `${settings.aftercareHoursAfter} שעות אחרי סיום הטיפול — הנחיות`
          : "הנחיות בשעת סיום הטיפול",
    })
  }
  return items
}

export function staffReminders(appointment: Appointment, data: AppData) {
  const start = new Date(appointment.start)
  const settings = data.settings
  const items: { kind: "day" | "soon"; at: Date; label: string }[] = []
  if (settings.staffNotifyDayBefore) {
    items.push({ kind: "day", at: addDays(start, -1), label: "יום לפני הטיפול" })
  }
  if (settings.staffNotifyHoursBefore > 0) {
    items.push({
      kind: "soon",
      at: addMinutes(start, -settings.staffNotifyHoursBefore * 60),
      label: `${settings.staffNotifyHoursBefore} שעות לפני הטיפול`,
    })
  }
  return items
}

export function retentionItems(data: AppData, now = new Date()) {
  const items: {
    id: string
    clientId: string
    due: Date
    kind: "regular" | "micro"
    text: string
  }[] = []
  for (const client of data.clients) {
    const completed = activeAppointments(data)
      .filter((item) => item.clientId === client.id && item.status === "completed")
      .sort((a, b) => a.start.localeCompare(b.start))
    const lastRegular = [...completed]
      .reverse()
      .find((item) => treatmentOf(data, item.treatmentId)?.protocol === "regular")
    if (lastRegular) {
      items.push({
        id: `regular-${lastRegular.id}`,
        clientId: client.id,
        due: addDays(new Date(lastRegular.start), data.settings.regularRetentionDays),
        kind: "regular",
        text: "עוד מעט עובר חודש, האם תרצי לקבוע תור חדש?",
      })
    }
    const lastTouch = [...completed]
      .reverse()
      .find(
        (item) =>
          item.seriesIndex >= 2 &&
          treatmentOf(data, item.treatmentId)?.protocol === "micropigmentation",
      )
    if (lastTouch) {
      items.push({
        id: `micro-${lastTouch.id}`,
        clientId: client.id,
        due: addMonths(new Date(lastTouch.start), data.settings.microRetentionMonths),
        kind: "micro",
        text: "הגיע הזמן לחידוש שנתי של המיקרופיגמנטציה.",
      })
    }
  }
  const from = addDays(now, -2).getTime()
  const to = addDays(now, 21).getTime()
  return items
    .filter((item) => item.due.getTime() >= from && item.due.getTime() <= to)
    .sort((a, b) => a.due.getTime() - b.due.getTime())
}

export function birthdayItems(data: AppData, now = new Date()) {
  return data.clients
    .filter((client) => client.birthDate)
    .map((client) => {
      const [, month, day] = client.birthDate!.split("-").map(Number)
      let when = new Date(now.getFullYear(), (month || 1) - 1, day || 1)
      if (startOfDay(when) < startOfDay(now)) {
        when = new Date(now.getFullYear() + 1, (month || 1) - 1, day || 1)
      }
      return { client, when }
    })
    .filter((item) => {
      const diff = startOfDay(item.when).getTime() - startOfDay(now).getTime()
      return diff >= 0 && diff <= data.settings.birthdayLeadDays * 86_400_000
    })
    .sort((a, b) => a.when.getTime() - b.when.getTime())
}

export function priceReply(data: AppData) {
  const lines = data.treatments
    .filter((item) => item.active)
    .map(
      (item) =>
        `${item.name} — חדשה ${item.newClientPrice.toLocaleString("he-IL")} ₪ / ${item.newClientDurationMin} דק׳ · חוזרת ${item.price.toLocaleString("he-IL")} ₪ / ${item.durationMin} דק׳ · התארגנות ${item.bufferMin} דק׳`,
    )
  return `מחירון ${data.settings.businessName}:\n${lines.join("\n")}\n\nלתיאום תור כתבי את שם הטיפול.`
}

export function aftercareFor(data: AppData, treatment: Treatment) {
  return treatment.protocol === "micropigmentation"
    ? data.protocols.aftercareMicro
    : data.protocols.aftercareRegular
}
