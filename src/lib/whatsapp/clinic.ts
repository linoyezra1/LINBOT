import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { cancellationFeeTextOf } from "@/lib/treatment-policy"
import { phoneKey } from "@/lib/whatsapp/phone"
import { formatDateIL, formatTimeIL, hoursUntil, jerusalemParts, jerusalemWeekday, zonedDate } from "@/lib/whatsapp/time"
import { bitTemplateSuffix } from "@/lib/bit-link"
import { BOOKED_CONTENT_SID, REMINDER_24H_CONTENT_SID, REMINDER_2H_CONTENT_SID, publicOrigin, sendContentTemplate, sendTextMessage, templateUnavailable } from "@/lib/whatsapp/content"
import { protocolJsonOf } from "@/lib/whatsapp/intake"
import { saveOutbound } from "@/lib/whatsapp/transcript"

const ACTIVE = ["RESERVED", "CONFIRMED"]

export type ClinicHours = { day: number; closed: boolean; open: string; close: string }

export type AppointmentSync = {
  tenantId: string
  studioName: string
  address?: string
  hours?: ClinicHours[]
  client: { id: string; name: string; phone: string }
  treatment: {
    id: string
    name: string
    durationMin: number
    noShowFee: number
    requiresHealthDeclaration: boolean
    cancellationWindowHours: number
    cancellationFeeText?: string
    price?: number
    active?: boolean
    protocol?: string
    screening?: { question: string; blockingAnswer: "yes" | "no" }[]
    screeningStopMessage?: string
    declarationIntro?: string
    declarationClosing?: string
    declarationItems?: { text: string; blocking: boolean; keywords: string }[]
  }
  appointment: { id: string; start: string; durationMin: number; status: string; source?: string; staffId?: string; staffName?: string }
}

function dbStatus(status: string) {
  const value = status.toUpperCase()
  if (value === "CANCELED") return "CANCELLED"
  if (["CANCELLED", "CONFIRMED", "RESCHEDULING", "COMPLETED", "NO_SHOW", "PENDING_DECLARATION", "RESERVED"].includes(value)) {
    return value
  }
  return "RESERVED"
}

const appointmentInclude = { treatment: true, client: true, clinic: true, reminders: true } as const

export type AppointmentRow = Prisma.ClinicAppointmentGetPayload<{ include: typeof appointmentInclude }>

function feeOf(treatment: { cancellationWindowHours: number; noShowFee: number; cancellationFeeText: string }) {
  return cancellationFeeTextOf(treatment)
}

export async function saveSyncedAppointment(input: AppointmentSync) {
  const tenantId = input.tenantId || "clinic-lin"
  const start = new Date(input.appointment.start)
  if (Number.isNaN(start.getTime())) return null
  const status = dbStatus(input.appointment.status)
  if (status === "PENDING_DECLARATION") return null
  await prisma.clinicProfile.upsert({
    where: { tenantId },
    create: {
      tenantId,
      name: input.studioName || tenantId,
      address: input.address || process.env.CLINIC_ADDRESS || "",
      hoursJson: JSON.stringify(input.hours || []),
    },
    update: {
      name: input.studioName || tenantId,
      ...(input.address ? { address: input.address } : {}),
      ...(input.hours ? { hoursJson: JSON.stringify(input.hours) } : {}),
    },
  })
  await prisma.clinicTreatment.upsert({
    where: { id: input.treatment.id },
    create: {
      id: input.treatment.id,
      tenantId,
      name: input.treatment.name,
      durationMin: input.treatment.durationMin,
      noShowFee: input.treatment.noShowFee,
      requiresHealthDeclaration: input.treatment.requiresHealthDeclaration,
      cancellationWindowHours: input.treatment.cancellationWindowHours || 24,
      cancellationFeeText: cancellationFeeTextOf(input.treatment),
      price: input.treatment.price ?? 0,
      active: input.treatment.active !== false,
    },
    update: {
      name: input.treatment.name,
      durationMin: input.treatment.durationMin,
      noShowFee: input.treatment.noShowFee,
      requiresHealthDeclaration: input.treatment.requiresHealthDeclaration,
      cancellationWindowHours: input.treatment.cancellationWindowHours || 24,
      cancellationFeeText: cancellationFeeTextOf(input.treatment),
      price: input.treatment.price ?? 0,
      active: input.treatment.active !== false,
    },
  })
  await prisma.clinicClient.upsert({
    where: { id: input.client.id },
    create: {
      id: input.client.id,
      tenantId,
      name: input.client.name,
      phone: input.client.phone,
      phoneKey: phoneKey(input.client.phone),
    },
    update: {
      name: input.client.name,
      phone: input.client.phone,
      phoneKey: phoneKey(input.client.phone),
    },
  })
  const existing = await prisma.clinicAppointment.findUnique({ where: { id: input.appointment.id } })
  const protectedStatus = existing && ["CONFIRMED", "RESCHEDULING"].includes(existing.status) && status === "RESERVED"
  const nextStatus = protectedStatus ? existing.status : status
  const durationMin = input.appointment.durationMin || input.treatment.durationMin
  const source = input.appointment.source === "whatsapp" ? "whatsapp" : "desk"
  const isNew = !existing

  let saved: AppointmentRow
  try {
    saved = await prisma.clinicAppointment.upsert({
      where: { id: input.appointment.id },
      create: {
        id: input.appointment.id,
        tenantId,
        clientId: input.client.id,
        treatmentId: input.treatment.id,
        start,
        durationMin,
        status: nextStatus,
        source,
        staffId: input.appointment.staffId || "",
        staffName: input.appointment.staffName || "",
      },
      update: {
        start,
        durationMin,
        status: nextStatus,
        treatmentId: input.treatment.id,
        ...(input.appointment.staffId ? { staffId: input.appointment.staffId, staffName: input.appointment.staffName || "" } : {}),
      },
      include: appointmentInclude,
    })
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error
    console.warn("[clinic:sync] appointment already exists, updating", { id: input.appointment.id })
    const current = await prisma.clinicAppointment.findUnique({ where: { id: input.appointment.id } })
    saved = current
      ? await prisma.clinicAppointment.update({
          where: { id: input.appointment.id },
          data: { start, durationMin, status: nextStatus, treatmentId: input.treatment.id },
          include: appointmentInclude,
        })
      : await prisma.clinicAppointment.upsert({
          where: { id: input.appointment.id },
          create: {
            id: input.appointment.id,
            tenantId,
            clientId: input.client.id,
            treatmentId: input.treatment.id,
            start,
            durationMin,
            status: nextStatus,
            source,
            staffId: input.appointment.staffId || "",
            staffName: input.appointment.staffName || "",
          },
          update: {
            start,
            durationMin,
            status: nextStatus,
            treatmentId: input.treatment.id,
            ...(input.appointment.staffId ? { staffId: input.appointment.staffId, staffName: input.appointment.staffName || "" } : {}),
          },
          include: appointmentInclude,
        })
  }

  if ((nextStatus === "RESERVED" || nextStatus === "CONFIRMED") && start.getTime() > Date.now() - 5 * 60 * 1000) {
    await sendBookedTemplate(saved)
    if (isNew) {
      const via = saved.source === "whatsapp" ? "נקבע מוואטסאפ" : "נקבע מהיומן"
      await notifyManager(saved, "manager_booked", managerNoticeText(saved, "נקבע תור חדש", via))
    }
  }
  return saved
}

export async function sendBookedTemplate(appointment: AppointmentRow) {
  const claimed = await claimReminder(appointment.id, "booked")
  if (!claimed) return false
  const owner = await calendarOwnerName(appointment)
  const variables = {
    "1": templateText(appointment.client.name, "לקוחה"),
    "2": templateText(appointment.treatment.name, "טיפול"),
    "3": formatDateIL(appointment.start),
    "4": formatTimeIL(appointment.start),
    "5": String(appointment.treatment.cancellationWindowHours || 24),
    "6": templateText(owner, "אורטל ביטון"),
    "7": calendarToken(appointment.id),
  }
  const sent = await sendContentTemplate({
    to: appointment.client.phone,
    contentSid: BOOKED_CONTENT_SID,
    variables,
  })
  const text = bookedPlainText(appointment, owner)
  if (!sent.ok) {
    console.error("[whatsapp:booked] template failed", {
      status: sent.status || 0,
      errorCode: sent.errorCode || "",
      contentSid: BOOKED_CONTENT_SID,
      fallback: "text",
      unavailable: templateUnavailable(sent),
      detail: sent.detail.slice(0, 500),
    })
    const plain = await sendTextMessage(appointment.client.phone, text)
    if (!plain) {
      await releaseReminder(appointment.id, "booked")
      console.error("[whatsapp:booked] text fallback failed", { appointmentId: appointment.id })
      return false
    }
    await saveOutbound(appointment.client, text)
    return true
  }
  await saveOutbound(appointment.client, text)
  return true
}

function templateText(value: string, fallback: string) {
  const text = value.replace(/\s+/g, " ").trim()
  return text || fallback
}

function calendarToken(id: string) {
  const token = id.trim().replace(/[^\w.-]/g, "")
  return token || "appointment"
}

export function bookedPlainText(appointment: AppointmentRow, owner = appointment.staffName) {
  const when = appointmentWhen(appointment.start)
  const day = HEBREW_DAYS[jerusalemWeekday(appointment.start)]
  const hours = appointment.treatment.cancellationWindowHours || 24
  const waiting = templateText(owner || appointment.staffName || appointment.clinic.name, "אורטל ביטון")
  const address = appointment.clinic.address ? `\nכתובת: ${appointment.clinic.address}` : ""
  return [
    `קבעתי לך תור ל-${appointment.treatment.name} ביום ${day} בתאריך ${when.date} בשעה ${when.time}.`,
    `שימי לב: במידה ויש שינויים ניתן לעדכן כאן בהודעה עד ${hours} שעות לפני הטיפול.`,
    `${waiting} מחכה לראותך!${address}`,
    `הוספה ליומן: ${publicOrigin()}/api/calendar/${appointment.id}`,
  ].join("\n")
}

export async function calendarOwnerName(appointment: AppointmentRow) {
  const named = appointment.staffName.trim()
  if (named) return named
  if (appointment.staffId) {
    const calendar = await prisma.clinicCalendar.findFirst({
      where: { id: appointment.staffId, tenantId: appointment.tenantId },
    })
    if (calendar?.name.trim()) {
      await prisma.clinicAppointment.update({
        where: { id: appointment.id },
        data: { staffName: calendar.name.trim() },
      })
      return calendar.name.trim()
    }
  }
  const placed = await attachStaff(appointment)
  if (placed.staffName.trim()) return placed.staffName.trim()
  return templateText(appointment.clinic.managerName || appointment.clinic.name, "אורטל ביטון")
}

async function claimReminder(appointmentId: string, kind: string) {
  try {
    await prisma.appointmentReminder.create({ data: { appointmentId, kind } })
    return true
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false
    throw error
  }
}

async function releaseReminder(appointmentId: string, kind: string) {
  await prisma.appointmentReminder.deleteMany({ where: { appointmentId, kind } })
}

export async function clientByPhone(from: string) {
  const key = phoneKey(from)
  if (!key) return null
  return prisma.clinicClient.findFirst({
    where: { phoneKey: key },
    orderBy: { updatedAt: "desc" },
    include: { clinic: true },
  })
}

export async function appointmentById(id: string) {
  if (!id) return null
  return prisma.clinicAppointment.findUnique({ where: { id }, include: appointmentInclude })
}

export async function upcomingAppointment(clientId: string) {
  return prisma.clinicAppointment.findFirst({
    where: { clientId, status: { in: ACTIVE }, start: { gt: new Date() } },
    orderBy: { start: "asc" },
    include: appointmentInclude,
  })
}

export function slotLine(start: Date) {
  const parts = jerusalemParts(start)
  const day = HEBREW_DAYS[jerusalemWeekday(start)]
  return `${String(parts.day).padStart(2, "0")}/${String(parts.month).padStart(2, "0")} יום ${day} שעה ${formatTimeIL(start)}`
}

export async function listOpenSlots(input: {
  tenantId: string
  treatmentId: string
  hoursJson: string
  excludeAppointmentId?: string
  limit?: number
  onDate?: { year: number; month: number; day: number }
}) {
  let hours: ClinicHours[] = []
  try {
    const parsed = JSON.parse(input.hoursJson) as ClinicHours[]
    if (Array.isArray(parsed)) hours = parsed
  } catch {
    hours = []
  }
  const treatment = input.treatmentId
    ? await prisma.clinicTreatment.findUnique({ where: { id: input.treatmentId } })
    : null
  const durationMin = treatment?.durationMin || 60
  const limit = input.limit || 6
  const now = new Date()
  const slots: Date[] = []
  for (let offset = 0; offset < 21 && slots.length < limit; offset += 1) {
    const probe = new Date(now.getTime() + offset * 86400000)
    const parts = jerusalemParts(probe)
    if (input.onDate && (parts.year !== input.onDate.year || parts.month !== input.onDate.month || parts.day !== input.onDate.day)) continue
    const weekday = jerusalemWeekday(probe)
    const day = hours.find((item) => item.day === weekday)
    if (!day || day.closed) continue
    const open = clockMinutes(day.open)
    const close = clockMinutes(day.close)
    for (let minute = open; minute + durationMin <= close && slots.length < limit; minute += 30) {
      const start = composeStart(parts.year, parts.month, parts.day, Math.floor(minute / 60), minute % 60)
      if (start.getTime() <= now.getTime()) continue
      const placed = await placeOnCalendar({
        tenantId: input.tenantId,
        treatmentId: input.treatmentId,
        start,
        durationMin,
        excludeAppointmentId: input.excludeAppointmentId,
      })
      if (placed.ok) slots.push(start)
    }
  }
  return slots
}

export async function slotPromptText(input: {
  tenantId: string
  treatmentId: string
  hoursJson: string
  excludeAppointmentId?: string
  lead?: string
}) {
  const slots = await listOpenSlots(input)
  const lines = slots.map(slotLine)
  return [
    input.lead || "",
    "התורים הקרובים הפנויים:",
    lines.length ? lines.join("\n") : "אין כרגע שעות פנויות בשבועיים הקרובים.",
    "",
    "אם יש תאריך ושעה ספציפיים שאת רוצה — תכתבי ואבדוק אם יש מקום ביומן, למשל 12/12 בשעה 17:30.",
  ]
    .filter((line, index) => line || index > 0)
    .join("\n")
}

export function openDayLines(hoursJson: string, now = new Date()) {
  let hours: ClinicHours[] = []
  try {
    const parsed = JSON.parse(hoursJson) as ClinicHours[]
    if (Array.isArray(parsed)) hours = parsed
  } catch {
    hours = []
  }
  if (!hours.length) return ""
  const lines: string[] = []
  for (let offset = 0; offset < 14 && lines.length < 6; offset += 1) {
    const probe = new Date(now.getTime() + offset * 86400000)
    const parts = jerusalemParts(probe)
    const weekday = jerusalemWeekday(probe)
    const day = hours.find((item) => item.day === weekday)
    if (!day || day.closed) continue
    lines.push(`${String(parts.day).padStart(2, "0")}/${String(parts.month).padStart(2, "0")}`)
  }
  return lines.length ? `ימים פנויים בקרוב: ${lines.join(", ")}.` : ""
}

export function appointmentWhen(start: Date) {
  return { date: formatDateIL(start), time: formatTimeIL(start) }
}

const HEBREW_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"]

function displayPhone(value: string) {
  const digits = phoneKey(value)
  if (digits.startsWith("972") && digits.length > 3) return `0${digits.slice(3)}`
  return value.replace(/^whatsapp:/i, "") || digits
}

async function calendarPhoneOf(appointment: AppointmentRow) {
  if (appointment.staffId) {
    const calendar = await prisma.clinicCalendar.findFirst({
      where: { id: appointment.staffId, tenantId: appointment.tenantId },
    })
    if (calendar?.phone.trim()) return calendar.phone.trim()
  }
  return appointment.clinic.managerPhone || ""
}

export async function phonesForTreatment(tenantId: string, treatmentId: string) {
  const calendars = await prisma.clinicCalendar.findMany({ where: { tenantId } })
  const phones = calendars
    .filter((calendar) => {
      try {
        const ids = JSON.parse(calendar.treatmentIds) as string[]
        return Array.isArray(ids) && ids.includes(treatmentId) && calendar.phone.trim()
      } catch {
        return false
      }
    })
    .map((calendar) => calendar.phone.trim())
  const unique = [...new Set(phones)]
  if (unique.length) return unique
  const clinic = await prisma.clinicProfile.findUnique({ where: { tenantId } })
  return clinic?.managerPhone.trim() ? [clinic.managerPhone.trim()] : []
}

export async function cosmeticianNameForHeldSlot(input: {
  tenantId: string
  treatmentId: string
  pendingDate: string
}) {
  const start = heldStart(input.pendingDate)
  const treatment = await prisma.clinicTreatment.findUnique({ where: { id: input.treatmentId } })
  if (start) {
    const placed = await placeOnCalendar({
      tenantId: input.tenantId,
      treatmentId: input.treatmentId,
      start,
      durationMin: treatment?.durationMin || 60,
    })
    if (placed.ok && placed.staffName.trim()) return placed.staffName.trim()
  }
  const calendars = await prisma.clinicCalendar.findMany({ where: { tenantId: input.tenantId }, orderBy: { name: "asc" } })
  const names = calendars
    .filter((calendar) => {
      try {
        const ids = JSON.parse(calendar.treatmentIds) as string[]
        return Array.isArray(ids) && ids.includes(input.treatmentId) && Boolean(calendar.name.trim())
      } catch {
        return false
      }
    })
    .map((calendar) => calendar.name.trim())
  const unique = [...new Set(names)]
  if (unique.length === 1) return unique[0]
  const clinic = await prisma.clinicProfile.findUnique({ where: { tenantId: input.tenantId } })
  return (clinic?.managerName || clinic?.name || "הקוסמטיקאית").trim()
}

export async function calendarsForPhone(tenantId: string, phone: string) {
  const staff = await staffForPhone(tenantId, phone)
  return staff?.calendars || []
}

export async function staffForPhone(tenantId: string, phone: string) {
  const key = phoneKey(phone)
  if (!key) return null
  const clinic = await prisma.clinicProfile.findUnique({ where: { tenantId } })
  const tenantCalendars = await prisma.clinicCalendar.findMany({ where: { tenantId } })
  let calendars = tenantCalendars.filter((calendar) => phoneKey(calendar.phone) === key)
  let staffTenantId = tenantId
  if (!calendars.length) {
    const others = await prisma.clinicCalendar.findMany({ where: { tenantId: { not: tenantId } } })
    calendars = others.filter((calendar) => phoneKey(calendar.phone) === key)
    if (calendars[0]) staffTenantId = calendars[0].tenantId
  }
  const managerMatch = Boolean(clinic && phoneKey(clinic.managerPhone) === key)
  if (!calendars.length && !managerMatch) {
    const clinics = await prisma.clinicProfile.findMany()
    const otherClinic = clinics.find((item) => phoneKey(item.managerPhone) === key)
    if (!otherClinic) return null
    return { tenantId: otherClinic.tenantId, calendars: [], manager: true, name: otherClinic.managerName || otherClinic.name }
  }
  const name = calendars.find((calendar) => calendar.name.trim())?.name.trim() || clinic?.managerName || clinic?.name || ""
  return { tenantId: staffTenantId, calendars, manager: managerMatch, name }
}

export async function pendingReviewForPhone(tenantId: string, phone: string) {
  const staff = await staffForPhone(tenantId, phone)
  if (!staff) return null
  const reviewTenantId = staff.tenantId || tenantId
  if (staff.manager && !staff.calendars.length) {
    return prisma.clinicReview.findFirst({
      where: { tenantId: reviewTenantId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      include: { client: true },
    })
  }
  const treatmentIds = new Set<string>()
  for (const calendar of staff.calendars) {
    try {
      const ids = JSON.parse(calendar.treatmentIds) as string[]
      if (Array.isArray(ids)) ids.forEach((id) => treatmentIds.add(id))
    } catch {
      /* calendar treatment list is stored as JSON */
    }
  }
  return prisma.clinicReview.findFirst({
    where: {
      tenantId: reviewTenantId,
      status: "PENDING",
      ...(treatmentIds.size ? { treatmentId: { in: [...treatmentIds] } } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: { client: true },
  })
}

function managerNoticeText(appointment: AppointmentRow, lead: string, suffix = "") {
  const when = appointmentWhen(appointment.start)
  const day = HEBREW_DAYS[jerusalemWeekday(appointment.start)] || ""
  const tail = suffix ? ` — ${suffix}` : ""
  return `${lead}: ${appointment.client.name} (${displayPhone(appointment.client.phone)}), יום ${day}, תאריך ${when.date} בשעה ${when.time}, טיפול: ${appointment.treatment.name}${tail}`
}

function managerVariables(appointment: AppointmentRow) {
  const when = appointmentWhen(appointment.start)
  return {
    "1": appointment.client.name,
    "2": displayPhone(appointment.client.phone),
    "3": HEBREW_DAYS[jerusalemWeekday(appointment.start)] || "",
    "4": when.date,
    "5": when.time,
    "6": appointment.treatment.name,
  }
}

async function notifyManager(appointment: AppointmentRow, kind: "manager_booked" | "manager_reminder_2h", text: string) {
  const phone = await calendarPhoneOf(appointment)
  if (!phone) {
    console.warn("[whatsapp:manager] skipped, no calendar phone", { kind, appointmentId: appointment.id, staffId: appointment.staffId })
    return
  }
  const claimed = await claimReminder(appointment.id, kind)
  if (!claimed) return
  const contentSid =
    kind === "manager_booked"
      ? process.env.TWILIO_CONTENT_MANAGER_BOOKED || ""
      : process.env.TWILIO_CONTENT_MANAGER_REMINDER_2H || ""
  let delivered = false
  if (contentSid) {
    const sent = await sendContentTemplate({ to: phone, contentSid, variables: managerVariables(appointment) })
    delivered = sent.ok
    if (!sent.ok) {
      console.error("[whatsapp:manager] template failed", {
        kind,
        appointmentId: appointment.id,
        status: sent.status || 0,
        errorCode: sent.errorCode || "",
        detail: sent.detail.slice(0, 500),
      })
    }
  } else {
    console.warn("[whatsapp:manager] no content sid, sending text", { kind, appointmentId: appointment.id })
  }
  if (!delivered) {
    delivered = await sendTextMessage(phone, text)
    if (!delivered) {
      console.error("[whatsapp:manager] text failed", { kind, appointmentId: appointment.id, to: phone })
    }
  }
  if (!delivered) {
    await releaseReminder(appointment.id, kind)
    return
  }
  console.log("[whatsapp:manager] sent", { kind, appointmentId: appointment.id })
}

export function feeText(appointment: AppointmentRow) {
  return feeOf(appointment.treatment)
}

export function canChangeFree(appointment: AppointmentRow, now = new Date()) {
  return hoursUntil(appointment.start, now) > appointment.treatment.cancellationWindowHours
}

export async function markConfirmed(id: string) {
  return prisma.clinicAppointment.update({
    where: { id },
    data: { status: "CONFIRMED" },
    include: appointmentInclude,
  })
}

export async function markRescheduling(id: string) {
  return prisma.clinicAppointment.update({
    where: { id },
    data: { status: "RESCHEDULING" },
    include: appointmentInclude,
  })
}

export async function setConversation(
  clientId: string,
  botStep: string,
  pendingDate = "",
  activeAppointmentId = "",
  selectedTreatmentId?: string,
) {
  return prisma.clinicClient.update({
    where: { id: clientId },
    data: {
      botStep,
      pendingDate,
      activeAppointmentId,
      ...(selectedTreatmentId !== undefined ? { selectedTreatmentId } : {}),
    },
  })
}

export async function createBrowReview(input: { tenantId: string; clientId: string; treatmentId: string; imageUrl: string }) {
  return prisma.clinicReview.create({ data: { ...input, status: "PENDING" } })
}

export async function decideBrowReview(id: string, approved: boolean) {
  const review = await prisma.clinicReview.findUnique({ where: { id }, include: { client: true } })
  if (!review || review.status !== "PENDING") return { ok: false as const }
  await prisma.clinicReview.update({ where: { id }, data: { status: approved ? "APPROVED" : "REJECTED" } })
  if (!approved) {
    await setConversation(review.clientId, "idle", "", "", "")
    const sent = await sendTextMessage(review.client.phone, "בדקנו את התמונה והגבה לא מתאימה לטיפול כרגע. אם תרצי, כתבי תפריט ונחשוב על טיפול אחר.")
    if (!sent) console.error("[whatsapp:review] reject text failed", { id, clientId: review.clientId })
    return { ok: true as const }
  }
  const clinic = await prisma.clinicProfile.findUnique({ where: { tenantId: review.tenantId } })
  const held = heldStart(review.client.pendingDate)
  if (held && review.client.selectedTreatmentId) {
    const treatment = await prisma.clinicTreatment.findUnique({ where: { id: review.client.selectedTreatmentId } })
    const booked = await bookNewAppointment({
      tenantId: review.tenantId,
      clientId: review.clientId,
      treatmentId: review.client.selectedTreatmentId,
      start: held,
      durationMin: treatment?.durationMin || 60,
    })
    if (booked.ok) {
      const text = booked.notified ? "מצוין, בדקנו והגבה מתאימה. התור נקבע." : bookedPlainText(booked.appointment)
      const sent = await sendTextMessage(review.client.phone, text)
      if (!sent) console.error("[whatsapp:review] approve text failed", { id, clientId: review.clientId })
      return { ok: true as const }
    }
    await setConversation(review.clientId, "choose_day", "", "", review.treatmentId)
    const prompt = await slotPromptText({
      tenantId: review.tenantId,
      treatmentId: review.treatmentId,
      hoursJson: clinic?.hoursJson || "[]",
      lead: "הגבה מתאימה, אבל השעה שבחרת כבר לא פנויה. בואי נבחר מועד אחר.",
    })
    const sent = await sendTextMessage(review.client.phone, prompt)
    if (!sent) console.error("[whatsapp:review] approve text failed", { id, clientId: review.clientId })
    return { ok: true as const }
  }
  await setConversation(review.clientId, "choose_day", "", "", review.treatmentId)
  const prompt = await slotPromptText({
    tenantId: review.tenantId,
    treatmentId: review.treatmentId,
    hoursJson: clinic?.hoursJson || "[]",
    lead: "מצוין, בדקנו והגבה מתאימה. עכשיו אפשר לקבוע את הטיפול.",
  })
  const sent = await sendTextMessage(review.client.phone, prompt)
  if (!sent) console.error("[whatsapp:review] approve text failed", { id, clientId: review.clientId })
  return { ok: true as const }
}

function heldStart(pendingDate: string) {
  const match = pendingDate.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
  if (!match) return null
  return composeStart(Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4]), Number(match[5]))
}

export async function addNotice(input: { tenantId: string; clientId: string; appointmentId: string; body: string }) {
  return prisma.clinicNotice.create({ data: input })
}

export async function slotAvailable(input: {
  tenantId: string
  treatmentId: string
  start: Date
  durationMin: number
}) {
  return placeOnCalendar(input)
}

async function placeOnCalendar(input: {
  tenantId: string
  treatmentId: string
  start: Date
  durationMin: number
  preferStaffId?: string
  excludeAppointmentId?: string
}) {
  const calendars = await prisma.clinicCalendar.findMany({ where: { tenantId: input.tenantId }, orderBy: { name: "asc" } })
  if (!calendars.length) {
    const clash = await prisma.clinicAppointment.findFirst({
      where: {
        tenantId: input.tenantId,
        status: { in: ACTIVE },
        start: input.start,
        ...(input.excludeAppointmentId ? { id: { not: input.excludeAppointmentId } } : {}),
      },
    })
    if (clash) return { ok: false as const, reason: "taken" as const }
    return { ok: true as const, staffId: "", staffName: "" }
  }
  const eligible = calendars.filter((calendar) => {
    try {
      const ids = JSON.parse(calendar.treatmentIds) as string[]
      return Array.isArray(ids) && ids.includes(input.treatmentId)
    } catch {
      return false
    }
  })
  if (!eligible.length) return { ok: false as const, reason: "unassigned" as const }
  const ordered = [
    ...eligible.filter((calendar) => calendar.id === input.preferStaffId),
    ...eligible.filter((calendar) => calendar.id !== input.preferStaffId),
  ]
  const windowStart = new Date(input.start.getTime() - 18 * 3600000)
  const windowEnd = new Date(input.start.getTime() + 18 * 3600000)
  const busy = await prisma.clinicAppointment.findMany({
    where: {
      tenantId: input.tenantId,
      status: { in: ACTIVE },
      start: { gte: windowStart, lt: windowEnd },
      ...(input.excludeAppointmentId ? { id: { not: input.excludeAppointmentId } } : {}),
    },
    select: { staffId: true, start: true, durationMin: true },
  })
  const startMs = input.start.getTime()
  const endMs = startMs + input.durationMin * 60000
  const calendar = ordered.find((candidate) => {
    return !busy.some((item) => {
      if (item.staffId !== candidate.id) return false
      const otherStart = item.start.getTime()
      const otherEnd = otherStart + item.durationMin * 60000
      return startMs < otherEnd && otherStart < endMs
    })
  })
  if (!calendar) return { ok: false as const, reason: "taken" as const }
  return { ok: true as const, staffId: calendar.id, staffName: calendar.name }
}

export async function attachStaff(appointment: AppointmentRow) {
  if (appointment.staffName) return appointment
  const placed = await placeOnCalendar({
    tenantId: appointment.tenantId,
    treatmentId: appointment.treatmentId,
    start: appointment.start,
    durationMin: appointment.durationMin,
    preferStaffId: appointment.staffId,
    excludeAppointmentId: appointment.id,
  })
  if (!placed.ok || !placed.staffName) return appointment
  return prisma.clinicAppointment.update({
    where: { id: appointment.id },
    data: { staffId: placed.staffId, staffName: placed.staffName },
    include: appointmentInclude,
  })
}

export async function bookReplacement(input: {
  source: AppointmentRow
  start: Date
}) {
  const placed = await placeOnCalendar({
    tenantId: input.source.tenantId,
    treatmentId: input.source.treatmentId,
    start: input.start,
    durationMin: input.source.durationMin,
    preferStaffId: input.source.staffId,
    excludeAppointmentId: input.source.id,
  })
  if (!placed.ok) return placed
  const created = await prisma.clinicAppointment.create({
    data: {
      id: `a-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: input.source.tenantId,
      clientId: input.source.clientId,
      treatmentId: input.source.treatmentId,
      start: input.start,
      durationMin: input.source.durationMin,
      status: "RESERVED",
      source: "whatsapp",
      staffId: placed.staffId,
      staffName: placed.staffName,
    },
    include: appointmentInclude,
  })
  await prisma.clinicAppointment.update({
    where: { id: input.source.id },
    data: { status: "CANCELLED" },
  })
  await prisma.clinicClient.update({
    where: { id: input.source.clientId },
    data: { botStep: "idle", pendingDate: "", activeAppointmentId: created.id, selectedTreatmentId: "" },
  })
  const notified = await sendBookedTemplate(created)
  await notifyManager(created, "manager_booked", managerNoticeText(created, "נקבע תור חדש", "נקבע מוואטסאפ"))
  return { ok: true as const, appointment: created, previous: input.source, notified }
}

export function withinHours(hoursJson: string, start: Date) {
  let hours: ClinicHours[] = []
  try {
    const parsed = JSON.parse(hoursJson) as ClinicHours[]
    if (Array.isArray(parsed)) hours = parsed
  } catch {
    return true
  }
  if (!hours.length) return true
  const day = hours.find((item) => item.day === jerusalemWeekday(start))
  if (!day || day.closed) return false
  const parts = jerusalemParts(start)
  const minute = parts.hour * 60 + parts.minute
  const open = clockMinutes(day.open)
  const close = clockMinutes(day.close)
  return minute >= open && minute < close
}

function clockMinutes(value: string) {
  const [hour, minute] = value.split(":").map((part) => Number(part))
  return (hour || 0) * 60 + (minute || 0)
}

export function composeStart(year: number, month: number, day: number, hour: number, minute: number) {
  return zonedDate(year, month, day, hour, minute)
}

export async function sweepReminders(now = new Date()) {
  const horizon = new Date(now.getTime() + 26 * 36e5)
  const rows = await prisma.clinicAppointment.findMany({
    where: { status: { in: ACTIVE }, start: { gt: now, lt: horizon } },
    include: appointmentInclude,
  })
  for (const appointment of rows) {
    const hours = hoursUntil(appointment.start, now)
    if (isTomorrow(appointment.start, now) && hours > 2) {
      const owner = await calendarOwnerName(appointment)
      await sendReminder(appointment, "reminder_24h", {
        to: appointment.client.phone,
        contentSid: REMINDER_24H_CONTENT_SID,
        variables: {
          "1": appointment.client.name,
          "2": formatDateIL(appointment.start),
          "3": formatTimeIL(appointment.start),
          "4": appointment.treatment.name,
          "5": owner,
        },
      })
    }
    if (hours <= 2) {
      const owner = await calendarOwnerName(appointment)
      const address = appointment.clinic.address || appointment.clinic.name
      const bitId = bitTemplateSuffix(appointment.clinic.bitUrl)
      await sendReminder(appointment, "reminder_2h", {
        to: appointment.client.phone,
        contentSid: bitId ? REMINDER_2H_CONTENT_SID : "",
        variables: {
          "1": appointment.client.name,
          "2": formatTimeIL(appointment.start),
          "3": appointment.treatment.name,
          "4": owner,
          "5": encodeURIComponent(address),
          "6": bitId,
        },
      })
      await notifyManager(appointment, "manager_reminder_2h", managerNoticeText(appointment, "תזכורת שעתיים לפני התור"))
    }
  }
}

function isTomorrow(start: Date, now: Date) {
  const appointment = jerusalemParts(start)
  const today = jerusalemParts(now)
  const startDay = Date.UTC(appointment.year, appointment.month - 1, appointment.day)
  const todayDay = Date.UTC(today.year, today.month - 1, today.day)
  return startDay - todayDay === 86400000
}

async function sendReminder(
  appointment: AppointmentRow,
  kind: string,
  message: { to: string; contentSid: string; variables: Record<string, string> },
) {
  if (appointment.reminders.some((item) => item.kind === kind)) return
  const claimed = await claimReminder(appointment.id, kind)
  if (!claimed) return
  const vars = message.variables
  const text =
    kind === "reminder_2h"
      ? `היי ${vars["1"]}, תזכורת לתור שלך היום בעוד שעתיים, בשעה ${vars["2"]}, עבור ${vars["3"]}. ${vars["4"]} מחכה לראותך!${vars["5"] ? `\nניווט: https://waze.com/ul?q=${vars["5"]}` : ""}`
      : `היי ${vars["1"]}, תזכורת לתור שלך מחר, בתאריך ${vars["2"]} בשעה ${vars["3"]}, עבור ${vars["4"]}. ${vars["5"]} מחכה לראותך! נא לאשר הגעה: כתבי מאשרת הגעה, או מבקשת להזיז/לבטל.`
  let delivered = false
  if (!message.contentSid) {
    console.warn("[whatsapp:reminder] no content sid, sending text", { kind, appointmentId: appointment.id })
  } else {
    const sent = await sendContentTemplate(message)
    delivered = sent.ok
    if (!sent.ok) {
      console.error("[whatsapp:reminder] template failed", {
        kind,
        status: sent.status || 0,
        errorCode: sent.errorCode || "",
        contentSid: message.contentSid,
        fallback: "text",
        unavailable: templateUnavailable(sent),
        detail: sent.detail.slice(0, 500),
      })
    }
  }
  if (!delivered) {
    delivered = await sendTextMessage(message.to, text)
    if (!delivered) console.error("[whatsapp:reminder] text fallback failed", { kind, appointmentId: appointment.id })
  }
  if (!delivered) {
    await releaseReminder(appointment.id, kind)
    return
  }
  await saveOutbound(appointment.client, text)
}

export async function clinicFeed(tenantId: string) {
  const since = new Date(Date.now() - 14 * 86400000)
  const [appointments, notices, reviews] = await Promise.all([
    prisma.clinicAppointment.findMany({
      where: { tenantId, updatedAt: { gt: since } },
      include: { client: true, treatment: true },
      orderBy: { start: "asc" },
    }),
    prisma.clinicNotice.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.clinicReview.findMany({
      where: { tenantId, status: "PENDING" },
      include: { client: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ])
  return {
    appointments: appointments.map((item) => ({
      id: item.id,
      clientId: item.clientId,
      clientName: item.client.name,
      clientPhone: item.client.phone,
      treatmentId: item.treatmentId,
      treatmentName: item.treatment.name,
      price: item.treatment.price,
      start: item.start.toISOString(),
      durationMin: item.durationMin,
      status: item.status,
      source: item.source === "whatsapp" ? "whatsapp" : "desk",
      staffId: item.staffId,
      staffName: item.staffName,
    })),
    notices: notices.map((item) => ({
      id: item.id,
      clientId: item.clientId,
      appointmentId: item.appointmentId,
      body: item.body,
      createdAt: item.createdAt.toISOString(),
    })),
    reviews: reviews.map((item) => ({
      id: item.id,
      clientId: item.clientId,
      clientName: item.client.name,
      clientPhone: item.client.phone,
      treatmentId: item.treatmentId,
      imageUrl: item.imageUrl,
      createdAt: item.createdAt.toISOString(),
    })),
  }
}

export async function clinicForDestination(to: string) {
  const key = phoneKey(to)
  const managerName = process.env.CLINIC_MANAGER_NAME || "אורטל"
  const name = process.env.CLINIC_NAME || "סטודיו לין"
  if (key) {
    const match = await prisma.clinicProfile.findFirst({ where: { whatsappKey: key } })
    if (match) return match
  }
  const existing = await prisma.clinicProfile.findFirst({ orderBy: { createdAt: "asc" } })
  if (existing) {
    if ((key && !existing.whatsappKey) || !existing.managerName) {
      return prisma.clinicProfile.update({
        where: { tenantId: existing.tenantId },
        data: {
          ...(key && !existing.whatsappKey ? { whatsappKey: key } : {}),
          managerName: existing.managerName || managerName,
        },
      })
    }
    return existing
  }
  return prisma.clinicProfile.create({
    data: {
      tenantId: "clinic-lin",
      name,
      managerName,
      whatsappKey: key,
      address: process.env.CLINIC_ADDRESS || "",
    },
  })
}

export async function ensureClient(from: string, tenantId: string) {
  const key = phoneKey(from)
  const found = key
    ? await prisma.clinicClient.findFirst({ where: { tenantId, phoneKey: key }, include: { clinic: true } })
    : null
  if (found) return found
  return prisma.clinicClient.create({
    data: {
      id: `c-${crypto.randomUUID().slice(0, 8)}`,
      tenantId,
      name: "יקרה",
      phone: from,
      phoneKey: key,
    },
    include: { clinic: true },
  })
}

export async function activeTreatments(tenantId: string) {
  return prisma.clinicTreatment.findMany({
    where: { tenantId, active: true },
    orderBy: { name: "asc" },
  })
}

export async function futureAppointments(clientId: string) {
  return prisma.clinicAppointment.findMany({
    where: {
      clientId,
      start: { gt: new Date() },
      status: { notIn: ["CANCELLED", "COMPLETED", "NO_SHOW"] },
    },
    orderBy: { start: "asc" },
    include: appointmentInclude,
  })
}

export async function saveTreatmentCatalog(input: {
  tenantId: string
  studioName: string
  hours?: ClinicHours[]
  treatments: AppointmentSync["treatment"][]
  calendars?: { id: string; name: string; phone?: string; treatmentIds: string[] }[]
}) {
  const tenantId = input.tenantId || "clinic-lin"
  await prisma.clinicProfile.upsert({
    where: { tenantId },
    create: {
      tenantId,
      name: input.studioName || tenantId,
      managerName: process.env.CLINIC_MANAGER_NAME || "אורטל",
      address: process.env.CLINIC_ADDRESS || "",
      hoursJson: JSON.stringify(input.hours || []),
    },
    update: {
      name: input.studioName || tenantId,
      ...(input.hours ? { hoursJson: JSON.stringify(input.hours) } : {}),
    },
  })
  const keepIds = input.treatments.map((treatment) => treatment.id).filter(Boolean)
  await prisma.clinicTreatment.updateMany({
    where: keepIds.length ? { tenantId, id: { notIn: keepIds } } : { tenantId },
    data: { active: false },
  })
  for (const treatment of input.treatments) {
    await prisma.clinicTreatment.upsert({
      where: { id: treatment.id },
      create: {
        id: treatment.id,
        tenantId,
        name: treatment.name,
        durationMin: treatment.durationMin,
        noShowFee: treatment.noShowFee,
        price: treatment.price ?? 0,
        active: treatment.active !== false,
        requiresHealthDeclaration: treatment.requiresHealthDeclaration,
        cancellationWindowHours: treatment.cancellationWindowHours || 24,
        cancellationFeeText: cancellationFeeTextOf(treatment),
        protocolJson: protocolJsonOf(treatment) || "{}",
      },
      update: {
        name: treatment.name,
        durationMin: treatment.durationMin,
        noShowFee: treatment.noShowFee,
        price: treatment.price ?? 0,
        active: treatment.active !== false,
        requiresHealthDeclaration: treatment.requiresHealthDeclaration,
        cancellationWindowHours: treatment.cancellationWindowHours || 24,
        cancellationFeeText: cancellationFeeTextOf(treatment),
        ...(protocolJsonOf(treatment) ? { protocolJson: protocolJsonOf(treatment) } : {}),
      },
    })
  }
  if (input.calendars) {
    const ids = input.calendars.map((calendar) => calendar.id).filter(Boolean)
    if (ids.length) {
      await prisma.clinicCalendar.deleteMany({ where: { tenantId, id: { notIn: ids } } })
    }
    for (const calendar of input.calendars) {
      if (!calendar.id) continue
      await prisma.clinicCalendar.upsert({
        where: { id: calendar.id },
        create: {
          id: calendar.id,
          tenantId,
          name: calendar.name || calendar.id,
          phone: calendar.phone || "",
          treatmentIds: JSON.stringify(calendar.treatmentIds || []),
        },
        update: {
          name: calendar.name || calendar.id,
          phone: calendar.phone || "",
          treatmentIds: JSON.stringify(calendar.treatmentIds || []),
        },
      })
    }
  }
}

export async function bookNewAppointment(input: {
  tenantId: string
  clientId: string
  treatmentId: string
  start: Date
  durationMin: number
}) {
  const placed = await placeOnCalendar({
    tenantId: input.tenantId,
    treatmentId: input.treatmentId,
    start: input.start,
    durationMin: input.durationMin,
  })
  if (!placed.ok) return placed
  const created = await prisma.clinicAppointment.create({
    data: {
      id: `a-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: input.tenantId,
      clientId: input.clientId,
      treatmentId: input.treatmentId,
      start: input.start,
      durationMin: input.durationMin,
      status: "RESERVED",
      source: "whatsapp",
      staffId: placed.staffId,
      staffName: placed.staffName,
    },
    include: appointmentInclude,
  })
  await prisma.clinicClient.update({
    where: { id: input.clientId },
    data: { botStep: "idle", pendingDate: "", activeAppointmentId: created.id, selectedTreatmentId: "" },
  })
  const notified = await sendBookedTemplate(created)
  await notifyManager(created, "manager_booked", managerNoticeText(created, "נקבע תור חדש", "נקבע מוואטסאפ"))
  return { ok: true as const, appointment: created, notified }
}

export async function cancelAppointment(id: string) {
  return prisma.clinicAppointment.update({
    where: { id },
    data: { status: "CANCELLED" },
    include: appointmentInclude,
  })
}

export async function saveInquiry(input: { tenantId: string; clientId: string; body: string }) {
  return prisma.clinicInquiry.create({ data: input })
}

function siteSlugOf(value: string, tenantId: string) {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
  return (cleaned || tenantId || "clinic-lin").slice(0, 40)
}

export async function saveClinicProfile(input: {
  tenantId: string
  businessNumber: string
  name: string
  address: string
  bitUrl: string
  phone: string
  managerPhone: string
  instagramUrl: string
  tiktokUrl: string
  coverUrl: string
  logoUrl: string
  siteSlug: string
}) {
  const tenantId = input.tenantId || "clinic-lin"
  const businessNumber = input.businessNumber.replace(/\D/g, "").slice(0, 9)
  const siteSlug = siteSlugOf(input.siteSlug, tenantId)
  const taken = await prisma.clinicProfile.findFirst({ where: { siteSlug, NOT: { tenantId } } })
  if (taken) {
    const error = new Error("הכתובת הזו כבר בשימוש אצל קליניקה אחרת.") as Error & { status?: number }
    error.status = 409
    throw error
  }
  await prisma.clinicProfile.upsert({
    where: { tenantId },
    create: {
      tenantId,
      name: input.name || "אורטל ביטון",
      managerName: process.env.CLINIC_MANAGER_NAME || "אורטל",
      businessNumber,
      address: input.address || "",
      bitUrl: input.bitUrl || "",
      phone: input.phone || "",
      managerPhone: input.managerPhone || "",
      instagramUrl: input.instagramUrl || "",
      tiktokUrl: input.tiktokUrl || "",
      coverUrl: input.coverUrl || "",
      logoUrl: input.logoUrl || "",
      siteSlug,
    },
    update: {
      name: input.name || "אורטל ביטון",
      businessNumber,
      address: input.address || "",
      bitUrl: input.bitUrl || "",
      phone: input.phone || "",
      managerPhone: input.managerPhone || "",
      instagramUrl: input.instagramUrl || "",
      tiktokUrl: input.tiktokUrl || "",
      coverUrl: input.coverUrl || "",
      logoUrl: input.logoUrl || "",
      siteSlug,
    },
  })
  return { businessNumber, siteSlug }
}

export async function publicClinicSite(slug: string) {
  const clinic = await prisma.clinicProfile.findFirst({
    where: { OR: [{ siteSlug: slug }, { tenantId: slug }] },
    include: { portfolio: { orderBy: { sort: "asc" } } },
  })
  if (!clinic) return null
  return {
    name: clinic.name || "אורטל ביטון",
    address: clinic.address,
    phone: clinic.phone,
    instagramUrl: clinic.instagramUrl,
    tiktokUrl: clinic.tiktokUrl,
    coverUrl: clinic.coverUrl,
    logoUrl: clinic.logoUrl,
    slug: clinic.siteSlug || clinic.tenantId,
    images: clinic.portfolio
      .map((image) => ({
        id: image.id,
        title: image.title,
        src: image.imageUrl && !image.dataBase64 ? image.imageUrl : image.dataBase64 ? `/api/portfolio/media/${image.id}` : "",
      }))
      .filter((image) => image.src),
  }
}

export async function publicBusinessNumber(tenantId = "clinic-lin") {
  const clinic =
    (await prisma.clinicProfile.findUnique({ where: { tenantId } })) ||
    (await prisma.clinicProfile.findFirst({ orderBy: { createdAt: "asc" } }))
  return clinic?.businessNumber || ""
}

export async function savePortfolio(input: {
  tenantId: string
  studioName: string
  portfolioUrl: string
  images: { id: string; title: string; src: string }[]
}) {
  const tenantId = input.tenantId || "clinic-lin"
  await prisma.clinicProfile.upsert({
    where: { tenantId },
    create: {
      tenantId,
      name: input.studioName || tenantId,
      managerName: process.env.CLINIC_MANAGER_NAME || "אורטל",
      portfolioUrl: input.portfolioUrl || "",
    },
    update: { portfolioUrl: input.portfolioUrl || "", name: input.studioName || tenantId },
  })
  const usable = input.images
    .map((image) => ({ ...image, parsed: readImageSource(image.src) }))
    .filter((image) => image.parsed)
  if (!usable.length) {
    await prisma.clinicPortfolioImage.deleteMany({ where: { tenantId } })
  } else {
    await prisma.clinicPortfolioImage.deleteMany({
      where: { tenantId, id: { notIn: usable.map((image) => image.id) } },
    })
  }
  let sort = 0
  for (const image of usable) {
    const parsed = image.parsed!
    await prisma.clinicPortfolioImage.upsert({
      where: { id: image.id },
      create: {
        id: image.id,
        tenantId,
        title: image.title || "תיק עבודות",
        imageUrl: parsed.imageUrl,
        contentType: parsed.contentType,
        dataBase64: parsed.dataBase64,
        sort,
      },
      update: {
        title: image.title || "תיק עבודות",
        imageUrl: parsed.imageUrl,
        contentType: parsed.contentType,
        dataBase64: parsed.dataBase64,
        sort,
      },
    })
    sort += 1
  }
}

function readImageSource(src: string) {
  const data = src.match(/^data:([^;]+);base64,(.+)$/)
  if (data) return { imageUrl: "", contentType: data[1] || "image/jpeg", dataBase64: data[2] }
  if (/^https?:\/\//i.test(src)) return { imageUrl: src, contentType: "image/jpeg", dataBase64: "" }
  return null
}

export async function portfolioImages(tenantId: string) {
  return prisma.clinicPortfolioImage.findMany({
    where: { tenantId },
    orderBy: { sort: "asc" },
  })
}

export function portfolioMediaUrl(image: { id: string; imageUrl: string; dataBase64: string }) {
  if (image.imageUrl && !image.dataBase64) return image.imageUrl
  return `${publicOrigin()}/api/portfolio/media/${image.id}`
}

export async function portfolioImageRecord(id: string) {
  return prisma.clinicPortfolioImage.findUnique({ where: { id } })
}

export async function deleteClinicClient(tenantId: string, clientId: string) {
  const existing = await prisma.clinicClient.findFirst({ where: { id: clientId, tenantId } })
  if (!existing) {
    console.log("[clinic:client] delete skipped, client was not on the server", { tenantId, clientId })
    return { deleted: false }
  }
  await prisma.$transaction([
    prisma.clinicInquiry.deleteMany({ where: { tenantId, clientId } }),
    prisma.clinicNotice.deleteMany({ where: { tenantId, clientId } }),
    prisma.clinicClient.delete({ where: { id: clientId } }),
  ])
  console.log("[clinic:client] deleted", { tenantId, clientId, name: existing.name })
  return { deleted: true }
}

export async function calendarRecord(appointmentId: string) {
  return prisma.clinicAppointment.findUnique({
    where: { id: appointmentId },
    include: { clinic: true, treatment: true, client: true },
  })
}