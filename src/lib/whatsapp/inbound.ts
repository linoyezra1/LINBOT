import type { AppointmentRow } from "@/lib/whatsapp/clinic"
import {
  addNotice,
  appointmentById,
  appointmentWhen,
  bookReplacement,
  canChangeFree,
  clientByPhone,
  composeStart,
  declarationUrl,
  feeText,
  markConfirmed,
  markRescheduling,
  openDayLines,
  setConversation,
  upcomingAppointment,
  withinHours,
} from "@/lib/whatsapp/clinic"
import { openingTwiml, twimlMessages } from "@/lib/whatsapp/content"
import { jerusalemParts } from "@/lib/whatsapp/time"

const HEALTH_NOTE =
  "שימי לב: לפני כל טיפול מיקרובליידינג אנו ממלאות הצהרת בריאות מחדש כדי לוודא ששום דבר לא השתנה מאז הפעם הקודמת. לחצי כאן למילוי מהיר לפני ההגעה:"

export async function replyToWhatsapp(input: { from: string; body: string; buttonPayload: string; buttonText: string }) {
  const payload = (input.buttonPayload || "").trim()
  const text = (input.body || input.buttonText || "").trim()
  const client = await clientByPhone(input.from)
  if (!client) return openingTwiml()
  const upcoming = await upcomingAppointment(client.id)

  if (payload === "CONFIRM_APPOINTMENT" || (!payload && client.botStep === "idle" && isPositive(text) && upcoming)) {
    if (!upcoming) return twimlMessages(["לא מצאתי תור פעיל לאישור."])
    return confirmArrival(upcoming)
  }
  if (payload === "KEEP_APPOINTMENT" || (client.botStep === "fee_choice" && isKeep(text))) {
    await setConversation(client.id, "idle", "", upcoming?.id || client.activeAppointmentId)
    return twimlMessages(["התור נשאר כמו שהוא. מחכים לך."])
  }
  if (payload === "RESCHEDULE_APPOINTMENT" || (client.botStep === "idle" && isRescheduleText(text))) {
    if (!upcoming) return twimlMessages(["לא מצאתי תור פעיל לשינוי."])
    return startReschedule(upcoming)
  }
  if (payload === "ACCEPT_CANCELLATION_FEE" || (client.botStep === "fee_choice" && isContinue(text))) {
    const source = upcoming || (await appointmentById(client.activeAppointmentId))
    if (!source) return twimlMessages(["לא מצאתי תור פעיל לשינוי."])
    return acceptFeeAndRebook(source)
  }
  if (client.botStep === "choose_day") {
    return chooseDay(client.id, client.activeAppointmentId, text, client.clinic.hoursJson)
  }
  if (client.botStep === "choose_time") {
    return chooseTime(client.id, client.activeAppointmentId, client.pendingDate, text, client.clinic.hoursJson)
  }
  return openingTwiml()
}

async function confirmArrival(appointment: AppointmentRow) {
  const saved = appointment.status === "CONFIRMED" ? appointment : await markConfirmed(appointment.id)
  await setConversation(saved.clientId, "idle", "", saved.id)
  const messages = [`תודה! ההגעה שלך אושרה, מחכים לך ב-${saved.clinic.name}`]
  if (saved.treatment.requiresHealthDeclaration) {
    messages.push(`${HEALTH_NOTE} ${declarationUrl(saved.clientId, saved.id)}`)
  }
  return twimlMessages(messages)
}

async function startReschedule(appointment: AppointmentRow) {
  if (canChangeFree(appointment)) {
    await markRescheduling(appointment.id)
    await setConversation(appointment.clientId, "choose_day", "", appointment.id)
    const days = openDayLines(appointment.clinic.hoursJson)
    return twimlMessages([`אין בעיה! בואי נקבע לך מועד חדש. לאיזה יום תרצי לתאם?${days ? ` ${days}` : ""}`])
  }
  await setConversation(appointment.clientId, "fee_choice", "", appointment.id)
  const when = appointmentWhen(appointment.start)
  await addNotice({
    tenantId: appointment.tenantId,
    clientId: appointment.clientId,
    appointmentId: appointment.id,
    body: `${appointment.client.name} ביקשה לשנות או לבטל תור ל-${appointment.treatment.name} ב-${when.date} בשעה ${when.time}, בתוך חלון הביטול. ${feeText(appointment)}`,
  })
  return twimlMessages([
    `${feeText(appointment)} אפשר להשאיר את התור כמו שהוא, או להמשיך לביטול או לשינוי בכפוף לדמי הביטול. כתבי "להשאיר" או "להמשיך".`,
  ])
}

async function acceptFeeAndRebook(appointment: AppointmentRow) {
  await markRescheduling(appointment.id)
  await setConversation(appointment.clientId, "choose_day", "", appointment.id)
  await addNotice({
    tenantId: appointment.tenantId,
    clientId: appointment.clientId,
    appointmentId: appointment.id,
    body: `${appointment.client.name} בחרה להמשיך בשינוי או בביטול של התור ל-${appointment.treatment.name} בכפוף לדמי הביטול.`,
  })
  const days = openDayLines(appointment.clinic.hoursJson)
  return twimlMessages([
    `עדכנתי את הסטודיו. בואי נקבע מועד חדש בכפוף לדמי הביטול. לאיזה יום תרצי לתאם?${days ? ` ${days}` : ""}`,
  ])
}

async function chooseDay(clientId: string, appointmentId: string, text: string, hoursJson: string) {
  const parsed = parseDate(text)
  if (!parsed) {
    const days = openDayLines(hoursJson)
    return twimlMessages([`לאיזה יום תרצי לתאם? כתבי תאריך כמו 15/12.${days ? ` ${days}` : ""}`])
  }
  const stamp = `${parsed.year}-${String(parsed.month).padStart(2, "0")}-${String(parsed.day).padStart(2, "0")}`
  await setConversation(clientId, "choose_time", stamp, appointmentId)
  return twimlMessages([`מעולה, ${String(parsed.day).padStart(2, "0")}/${String(parsed.month).padStart(2, "0")}. באיזו שעה? למשל 10:30.`])
}

async function chooseTime(clientId: string, appointmentId: string, pendingDate: string, text: string, hoursJson: string) {
  const time = parseTime(text)
  const source = await appointmentById(appointmentId)
  if (!time || !source) return twimlMessages(["כתבי שעה כמו 10:30."])
  const [year, month, day] = pendingDate.split("-").map((part) => Number(part))
  if (!year || !month || !day) {
    await setConversation(clientId, "choose_day", "", appointmentId)
    return twimlMessages(["בואי נתחיל מהתאריך. לאיזה יום תרצי לתאם?"])
  }
  const start = composeStart(year, month, day, time.hour, time.minute)
  if (start.getTime() < Date.now()) return twimlMessages(["השעה הזו כבר עברה. כתבי שעה מאוחרת יותר."])
  if (!withinHours(hoursJson, start)) return twimlMessages(["בשעה הזו הקליניקה סגורה. כתבי שעה אחרת בתוך שעות הפעילות."])
  const booked = await bookReplacement({ source, start })
  if (!booked.ok) return twimlMessages(["בשעה הזו כבר יש תור. כתבי שעה אחרת."])
  const when = appointmentWhen(booked.appointment.start)
  return twimlMessages([`התור החדש נשמר ל-${when.date} בשעה ${when.time}. שלחתי גם אישור מסודר.`])
}

function isPositive(text: string) {
  if (/לא\s*מאשר/.test(text)) return false
  return /^(מאשרת הגעה|מאשרת|מאשר|כן|מגיעה|אגיע)$/.test(text)
}

function isRescheduleText(text: string) {
  return /^(לשנות|להזיז|לבטל|שינוי|הזזה)$/.test(text)
}

function isKeep(text: string) {
  return /^(להשאיר|השאירי|נשאר)$/.test(text)
}

function isContinue(text: string) {
  return /^(להמשיך|ממשיכה)$/.test(text)
}

function parseDate(text: string) {
  const match = text.match(/(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?/)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  const now = jerusalemParts(new Date())
  let year = match[3] ? Number(match[3]) : now.year
  if (year < 100) year += 2000
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day }
}

function parseTime(text: string) {
  const match = text.match(/(\d{1,2})[:.](\d{2})/)
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return { hour, minute }
}
