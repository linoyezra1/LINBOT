import type { AppointmentRow } from "@/lib/whatsapp/clinic"
import {
  activeTreatments,
  addNotice,
  appointmentById,
  appointmentWhen,
  bookNewAppointment,
  bookReplacement,
  canChangeFree,
  cancelAppointment,
  clinicForDestination,
  composeStart,
  declarationUrl,
  ensureClient,
  feeText,
  futureAppointments,
  markConfirmed,
  markRescheduling,
  openDayLines,
  portfolioImages,
  portfolioMediaUrl,
  saveInquiry,
  setConversation,
  upcomingAppointment,
  withinHours,
} from "@/lib/whatsapp/clinic"
import { emptyTwiml, MAIN_MENU_CONTENT_SID, menuFallbackTwiml, portfolioTwiml, publicOrigin, sendContentAttempts, sendListPicker, sendTextMessage, twimlMessages } from "@/lib/whatsapp/content"
import { jerusalemParts } from "@/lib/whatsapp/time"
import { customerLine, noteInbound, noteOutbound, twimlBodies, withTranscript } from "@/lib/whatsapp/transcript"

const HEALTH_NOTE =
  "שימי לב: לפני כל טיפול מיקרובליידינג אנו ממלאות הצהרת בריאות מחדש כדי לוודא ששום דבר לא השתנה מאז הפעם הקודמת. לחצי כאן למילוי מהיר לפני ההגעה:"

const OPEN_STEPS = new Set(["choose_day", "choose_time", "fee_choice", "change_choice", "collect_name", "choose_appointment", "pick_reschedule", "portfolio_interest", "WAITING_FOR_QUESTION"])

export async function replyToWhatsapp(input: {
  from: string
  to: string
  body: string
  buttonPayload: string
  buttonText: string
  listId: string
  mediaUrl?: string
}) {
  const clinic = await clinicForDestination(input.to)
  const client = await ensureClient(input.from, clinic.tenantId)
  return withTranscript(client, async () => {
    noteInbound(customerLine(input))
    const xml = await dispatchReply(input)
    for (const line of twimlBodies(xml)) noteOutbound(client.phone, line)
    return xml
  })
}

async function dispatchReply(input: {
  from: string
  to: string
  body: string
  buttonPayload: string
  buttonText: string
  listId: string
  mediaUrl?: string
}) {
  const clinic = await clinicForDestination(input.to)
  const client = await ensureClient(input.from, clinic.tenantId)
  const choice = (input.listId || input.buttonPayload || "").trim()
  const text = (input.body || input.buttonText || "").trim()
  const upcoming = await upcomingAppointment(client.id)
  const manager = clinic.managerName || process.env.CLINIC_MANAGER_NAME || "אורטל"

  if (isMenuWord(text) || choice === "MENU_MAIN") return showMenu(client.phone, client.id, greetingName(client.name), manager, clinic.name)

  if (choice.startsWith("SELECT_TREATMENT_")) return selectTreatment(client.id, client.name, choice.slice("SELECT_TREATMENT_".length), clinic.hoursJson)
  if (choice.startsWith("SELECT_APPOINTMENT_")) return selectAppointment(choice.slice("SELECT_APPOINTMENT_".length), client.botStep)
  if (choice === "MENU_BOOK_APPOINTMENT") return sendTreatmentList(client.phone, clinic.tenantId, clinic.name)
  if (choice === "MENU_MY_APPOINTMENTS") return sendMyAppointments(client.id, client.phone)
  if (choice === "MENU_CANCEL_RESCHEDULE") return beginCancel(client.id, client.phone)
  if (choice === "MENU_ASK_MANAGER") return askManagerPrompt(client.id, manager)
  if (choice === "MENU_PORTFOLIO") return sendPortfolio(client.id, clinic.tenantId, clinic.name, clinic.portfolioUrl)

  if (choice === "CONFIRM_APPOINTMENT" || (!choice && client.botStep === "idle" && isPositive(text) && upcoming)) {
    if (!upcoming) return twimlMessages(["לא מצאתי תור פעיל לאישור."])
    return confirmArrival(upcoming)
  }
  if (choice === "KEEP_APPOINTMENT" || (client.botStep === "fee_choice" && isKeep(text))) {
    await setConversation(client.id, "idle", "", upcoming?.id || client.activeAppointmentId)
    return twimlMessages(["התור נשאר כמו שהוא. מחכים לך."])
  }
  if (choice === "RESCHEDULE_APPOINTMENT" || (!choice && client.botStep === "idle" && isRescheduleText(text))) {
    if (!upcoming) return twimlMessages(["לא מצאתי תור פעיל לשינוי. כתבי תפריט כדי לקבוע תור חדש."])
    return startReschedule(upcoming)
  }
  if (choice === "ACCEPT_CANCELLATION_FEE" || (client.botStep === "fee_choice" && isContinue(text))) {
    const source = upcoming || (await appointmentById(client.activeAppointmentId))
    if (!source) return twimlMessages(["לא מצאתי תור פעיל לשינוי."])
    return acceptFeeAndRebook(source)
  }
  if (client.botStep === "change_choice") return answerChangeChoice(client.id, client.activeAppointmentId, text, clinic.hoursJson)
  if (client.botStep === "WAITING_FOR_QUESTION") return receiveQuestion(client, clinic.tenantId, clinic.managerPhone, manager, text)
  if (client.botStep === "collect_name") return receiveName(client.id, text, clinic.hoursJson)
  if (client.botStep === "portfolio_interest") return portfolioFollowUp(client.id, client.name, text, clinic.tenantId, clinic.hoursJson)
  if (client.botStep === "choose_appointment" || client.botStep === "pick_reschedule") {
    return twimlMessages(["בחרי תור מהרשימה שנשלחה, או כתבי תפריט."])
  }
  if (client.botStep === "choose_day") return chooseDay(client.id, client.activeAppointmentId, text, clinic.hoursJson)
  if (client.botStep === "choose_time") {
    return chooseTime(client.id, client.activeAppointmentId, client.selectedTreatmentId, client.pendingDate, text, clinic.hoursJson, clinic.tenantId)
  }
  if (!OPEN_STEPS.has(client.botStep)) return showMenu(client.phone, client.id, greetingName(client.name), manager, clinic.name)
  return showMenu(client.phone, client.id, greetingName(client.name), manager, clinic.name)
}

async function showMenu(phone: string, clientId: string, firstName: string, manager: string, clinicName: string) {
  await setConversation(clientId, "idle", "", "", "")
  const sent = await sendContentAttempts({
    to: phone,
    contentSid: MAIN_MENU_CONTENT_SID,
    attempts: [{ "1": firstName, "2": manager, "3": clinicName }, {}],
  })
  if (sent.ok) {
    noteOutbound(phone, menuTranscript(firstName, manager, clinicName))
    return emptyTwiml()
  }
  const listed = await sendListPicker({
    to: phone,
    body: `היי ${firstName}, כאן ${clinicName}. איך אפשר לעזור?`,
    button: "בחרי פעולה",
    items: [
      { id: "MENU_BOOK_APPOINTMENT", title: "קביעת תור חדש", description: "בחירת טיפול ומועד" },
      { id: "MENU_MY_APPOINTMENTS", title: "התורים הקרובים שלי", description: "התורים שרשומים על המספר" },
      { id: "MENU_CANCEL_RESCHEDULE", title: "ביטול או שינוי תור", description: "לפי מדיניות הביטולים" },
      { id: "MENU_ASK_MANAGER", title: questionTitle(manager), description: "נחזור אלייך בהקדם" },
      { id: "MENU_PORTFOLIO", title: "אשמח לראות תיק עבודות", description: "תמונות מהטיפולים" },
    ],
  })
  if (listed) return emptyTwiml()
  return menuFallbackTwiml(manager)
}

async function sendTreatmentList(phone: string, tenantId: string, clinicName: string) {
  const treatments = await activeTreatments(tenantId)
  if (!treatments.length) return twimlMessages([`ב${clinicName} עדיין אין טיפולים פעילים לקביעה. כתבי תפריט כדי לחזור.`])
  const sent = await sendListPicker({
    to: phone,
    body: "איזה טיפול לקבוע?",
    button: "הטיפולים",
    items: treatments.slice(0, 10).map((treatment) => ({
      id: `SELECT_TREATMENT_${treatment.id}`,
      title: treatment.name,
      description: `${treatment.price} ₪ · ${treatment.durationMin} דק׳`,
    })),
  })
  if (sent) return emptyTwiml()
  return twimlMessages([
    `הטיפולים: ${treatments.map((treatment) => `${treatment.name} (${treatment.price} ₪, ${treatment.durationMin} דק׳)`).join(", ")}.`,
  ])
}

async function selectTreatment(clientId: string, name: string, treatmentId: string, hoursJson: string) {
  await setConversation(clientId, needsName(name) ? "collect_name" : "choose_day", "", "", treatmentId)
  if (needsName(name)) return twimlMessages(["איך קוראים לך? כתבי שם מלא."])
  return dayPrompt(hoursJson)
}

async function sendMyAppointments(clientId: string, phone: string) {
  const rows = await futureAppointments(clientId)
  if (!rows.length) return twimlMessages(["אין כרגע תורים קרובים הרשומים על המספר הזה. כתבי תפריט כדי לקבוע תור חדש."])
  if (rows.length === 1) return appointmentCard(rows[0])
  const sent = await sendListPicker({
    to: phone,
    body: "אלה התורים הקרובים. בחרי תור לפרטים.",
    button: "התורים",
    items: rows.slice(0, 10).map((item) => {
      const when = appointmentWhen(item.start)
      return {
        id: `SELECT_APPOINTMENT_${item.id}`,
        title: item.treatment.name,
        description: `${when.date} ${when.time} · ${statusLabel(item.status)}`,
      }
    }),
  })
  if (sent) {
    await setConversation(clientId, "choose_appointment")
    return emptyTwiml()
  }
  return twimlMessages(rows.map((item) => appointmentSummary(item)))
}

async function selectAppointment(appointmentId: string, step: string) {
  const appointment = await appointmentById(appointmentId)
  if (!appointment) return twimlMessages(["התור לא נמצא. כתבי תפריט."])
  if (step === "pick_reschedule") return startReschedule(appointment)
  await setConversation(appointment.clientId, "idle", "", appointment.id)
  return appointmentCard(appointment)
}

async function beginCancel(clientId: string, phone: string) {
  const rows = await futureAppointments(clientId)
  if (!rows.length) return twimlMessages(["אין תור פעיל לשינוי על המספר הזה. כתבי תפריט כדי לקבוע תור חדש."])
  if (rows.length === 1) return startReschedule(rows[0])
  const sent = await sendListPicker({
    to: phone,
    body: "איזה תור לשנות או לבטל?",
    button: "התורים",
    items: rows.slice(0, 10).map((item) => {
      const when = appointmentWhen(item.start)
      return {
        id: `SELECT_APPOINTMENT_${item.id}`,
        title: item.treatment.name,
        description: `${when.date} ${when.time}`,
      }
    }),
  })
  if (sent) {
    await setConversation(clientId, "pick_reschedule")
    return emptyTwiml()
  }
  return startReschedule(rows[0])
}

async function sendPortfolio(clientId: string, tenantId: string, studioName: string, portfolioUrl: string) {
  const images = await portfolioImages(tenantId)
  const linked = images
    .map((image) => ({ title: image.title, url: portfolioMediaUrl(image) }))
    .filter((image) => image.url)
  if (!portfolioUrl && !linked.length) {
    return twimlMessages(["עדיין לא הוגדר תיק עבודות. כתבי תפריט כדי לקבוע תור או לשאול שאלה."])
  }
  await setConversation(clientId, "portfolio_interest")
  const link = portfolioUrl ? `: ${portfolioUrl}` : ""
  const intro = `הנה תיק העבודות של ${studioName}${link}. אהבת משהו? כתבי לי איזה טיפול מעניין אותך ונשמח לתאם לך תור!`
  return portfolioTwiml(intro, linked)
}

async function portfolioFollowUp(clientId: string, name: string, text: string, tenantId: string, hoursJson: string) {
  const treatments = await activeTreatments(tenantId)
  const hit = treatments.find((item) => text.includes(item.name) || item.name.includes(text))
  if (hit && text.trim().length > 1) return selectTreatment(clientId, name, hit.id, hoursJson)
  return sendTreatmentList(clientId ? (await clientPhone(clientId)) : "", tenantId, "")
}

async function clientPhone(clientId: string) {
  const { prisma } = await import("@/lib/prisma")
  const client = await prisma.clinicClient.findUnique({ where: { id: clientId } })
  return client?.phone || ""
}

async function askManagerPrompt(clientId: string, manager: string) {
  await setConversation(clientId, "WAITING_FOR_QUESTION")
  return twimlMessages([`בשמחה! כתבי כאן את השאלה שלך עבור ${manager} ונחזור אלייך בהקדם.`])
}

async function receiveQuestion(
  client: { id: string; name: string; phone: string; tenantId: string },
  tenantId: string,
  managerPhone: string,
  manager: string,
  text: string,
) {
  if (!text) return twimlMessages([`כתבי את השאלה עבור ${manager}.`])
  const treatments = await activeTreatments(tenantId)
  const known = catalogAnswer(text, treatments)
  await setConversation(client.id, "idle")
  if (known) return twimlMessages([known])
  await saveInquiry({ tenantId, clientId: client.id, body: text })
  await addNotice({
    tenantId,
    clientId: client.id,
    appointmentId: "",
    body: `שאלה ל${manager} מ-${client.name} (${client.phone}): ${text}`,
  })
  if (managerPhone) {
    await sendTextMessage(managerPhone, `שאלה חדשה מ-${client.name} (${client.phone}): ${text}`)
  }
  return twimlMessages([`קיבלתי את השאלה והעברתי ל${manager}. נחזור אלייך בהקדם.`])
}

async function receiveName(clientId: string, text: string, hoursJson: string) {
  const name = text.trim()
  if (name.length < 2) return twimlMessages(["כתבי שם מלא, למשל נועה לוי."])
  await setConversation(clientId, "choose_day")
  const { prisma } = await import("@/lib/prisma")
  await prisma.clinicClient.update({ where: { id: clientId }, data: { name } })
  return dayPrompt(hoursJson)
}

async function answerChangeChoice(clientId: string, appointmentId: string, text: string, hoursJson: string) {
  const appointment = await appointmentById(appointmentId)
  if (!appointment) return twimlMessages(["לא מצאתי את התור. כתבי תפריט."])
  if (isCancelWord(text)) {
    await cancelAppointment(appointment.id)
    await setConversation(clientId, "idle", "", "")
    await addNotice({
      tenantId: appointment.tenantId,
      clientId,
      appointmentId: appointment.id,
      body: `${appointment.client.name} ביטלה את התור ל-${appointment.treatment.name} ב-${appointmentWhen(appointment.start).date}.`,
    })
    return twimlMessages(["התור בוטל. אם תרצי מועד אחר, כתבי תפריט."])
  }
  if (isNewTimeWord(text)) {
    await markRescheduling(appointment.id)
    await setConversation(clientId, "choose_day", "", appointment.id)
    return dayPrompt(hoursJson)
  }
  return twimlMessages(['כתבי "ביטול" כדי לבטל את התור, או "מועד חדש" כדי לבחור יום אחר.'])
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
    await setConversation(appointment.clientId, "change_choice", "", appointment.id)
    return twimlMessages(['אפשר לבטל את התור בלי דמי ביטול, או לקבוע מועד חדש. כתבי "ביטול" או "מועד חדש".'])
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
  return dayPrompt(appointment.clinic.hoursJson, "עדכנתי את הסטודיו. בואי נקבע מועד חדש בכפוף לדמי הביטול.")
}

function dayPrompt(hoursJson: string, lead = "אין בעיה! בואי נקבע לך מועד חדש.") {
  const days = openDayLines(hoursJson)
  return twimlMessages([`${lead} לאיזה יום תרצי לתאם?${days ? ` ${days}` : ""} כתבי תאריך כמו 15/12.`])
}

async function chooseDay(clientId: string, appointmentId: string, text: string, hoursJson: string) {
  const parsed = parseDate(text)
  if (!parsed) return dayPrompt(hoursJson, "בואי נבחר יום.")
  const stamp = `${parsed.year}-${String(parsed.month).padStart(2, "0")}-${String(parsed.day).padStart(2, "0")}`
  await setConversation(clientId, "choose_time", stamp, appointmentId)
  return twimlMessages([`מעולה, ${String(parsed.day).padStart(2, "0")}/${String(parsed.month).padStart(2, "0")}. באיזו שעה? למשל 10:30.`])
}

async function chooseTime(
  clientId: string,
  appointmentId: string,
  treatmentId: string,
  pendingDate: string,
  text: string,
  hoursJson: string,
  tenantId: string,
) {
  const time = parseTime(text)
  if (!time) return twimlMessages(["כתבי שעה כמו 10:30."])
  const [year, month, day] = pendingDate.split("-").map((part) => Number(part))
  if (!year || !month || !day) {
    await setConversation(clientId, "choose_day", "", appointmentId)
    return dayPrompt(hoursJson, "בואי נתחיל מהתאריך.")
  }
  const start = composeStart(year, month, day, time.hour, time.minute)
  if (start.getTime() < Date.now()) return twimlMessages(["השעה הזו כבר עברה. כתבי שעה מאוחרת יותר."])
  if (!withinHours(hoursJson, start)) return twimlMessages(["בשעה הזו הקליניקה סגורה. כתבי שעה אחרת בתוך שעות הפעילות."])
  const source = appointmentId ? await appointmentById(appointmentId) : null
  const booked = source
    ? await bookReplacement({ source, start })
    : treatmentId
      ? await bookNewAppointment({
          tenantId,
          clientId,
          treatmentId,
          start,
          durationMin: (await treatmentDuration(treatmentId)) || 60,
        })
      : { ok: false as const, reason: "taken" as const }
  if (!booked.ok) return twimlMessages(["בשעה הזו כבר יש תור. כתבי שעה אחרת."])
  const when = appointmentWhen(booked.appointment.start)
  return twimlMessages([`התור נשמר ל-${when.date} בשעה ${when.time}. שלחתי גם אישור עם כפתור הוספה ליומן.`])
}

function appointmentCard(appointment: AppointmentRow) {
  const link = `${publicOrigin()}/api/calendar/${appointment.id}`
  return twimlMessages([`${appointmentSummary(appointment)} להוספה ליומן: ${link}`])
}

function appointmentSummary(appointment: AppointmentRow) {
  const when = appointmentWhen(appointment.start)
  return `${appointment.treatment.name}, ${when.date} בשעה ${when.time}. סטטוס: ${statusLabel(appointment.status)}.`
}

function statusLabel(status: string) {
  if (status === "CONFIRMED") return "הגעה אושרה"
  if (status === "RESCHEDULING") return "בתהליך שינוי"
  if (status === "RESERVED") return "ממתין לאישור הגעה"
  return status
}

function catalogAnswer(question: string, treatments: { name: string; price: number; durationMin: number }[]) {
  if (/מה המחיר|כמה עולה|מחירון|מחיר/.test(question)) {
    if (!treatments.length) return null
    return treatments.map((item) => `${item.name}: ${item.price} ₪, ${item.durationMin} דק׳`).join("\n")
  }
  const hit = treatments.find((item) => item.name && question.includes(item.name))
  if (!hit) return null
  return `${hit.name}: ${hit.price} ₪, כ-${hit.durationMin} דקות.`
}

async function treatmentDuration(id: string) {
  const { prisma } = await import("@/lib/prisma")
  const treatment = await prisma.clinicTreatment.findUnique({ where: { id } })
  return treatment?.durationMin || 60
}

function greetingName(name: string) {
  const trimmed = name.trim()
  if (!trimmed || trimmed === "יקרה") return "יקרה"
  return trimmed.split(/\s+/)[0] || "יקרה"
}

function needsName(name: string) {
  return !name.trim() || name.trim() === "יקרה"
}

function menuTranscript(firstName: string, manager: string, clinicName: string) {
  return [
    `היי ${firstName}, כאן ${clinicName}. איך אפשר לעזור?`,
    "• קביעת תור חדש — בחירת טיפול ומועד",
    "• התורים הקרובים שלי — התורים שרשומים על המספר",
    "• ביטול או שינוי תור — לפי מדיניות הביטולים",
    `• ${questionTitle(manager)} — נחזור אלייך בהקדם`,
    "• אשמח לראות תיק עבודות — תמונות מהטיפולים",
  ].join("\n")
}

function questionTitle(manager: string) {
  const title = `יש לי שאלה ל${manager}`
  return title.length <= 24 ? title : `שאלה ל${manager}`.slice(0, 24)
}

function isMenuWord(text: string) {
  return /^(תפריט|menu)$/i.test(text.trim())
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

function isCancelWord(text: string) {
  return /^(ביטול|לבטל)$/.test(text.trim())
}

function isNewTimeWord(text: string) {
  return /מועד חדש|לקבוע מועד|שינוי/.test(text.trim())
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
