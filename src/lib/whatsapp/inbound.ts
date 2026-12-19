import type { AppointmentRow } from "@/lib/whatsapp/clinic"
import {
  activeTreatments,
  attachStaff,
  createBrowReview,
  addNotice,
  appointmentById,
  appointmentWhen,
  bookNewAppointment,
  bookReplacement,
  canChangeFree,
  cancelAppointment,
  cosmeticianNameForHeldSlot,
  clinicForDestination,
  composeStart,
  decideBrowReview,
  pendingReviewForPhone,
  staffForPhone,
  phonesForTreatment,
  ensureClient,
  feeText,
  futureAppointments,
  markConfirmed,
  markRescheduling,
  bookedPlainText,
  calendarOwnerName,
  listOpenSlots,
  portfolioImages,
  portfolioMediaUrl,
  saveInquiry,
  setConversation,
  slotAvailable,
  slotPromptText,
  upcomingAppointment,
  withinHours,
} from "@/lib/whatsapp/clinic"
import { emptyTwiml, MAIN_MENU_CONTENT_SID, menuFallbackTwiml, portfolioTwiml, publicOrigin, sendContentAttempts, sendMediaMessage, sendTextMessage, twimlMessages } from "@/lib/whatsapp/content"
import { blockingDeclarations, declarationMessage, parseProtocol, withDefaultDeclaration } from "@/lib/whatsapp/intake"
import { formatTimeIL, jerusalemParts } from "@/lib/whatsapp/time"
import { customerLine, noteInbound, noteOutbound, twimlBodies, withTranscript } from "@/lib/whatsapp/transcript"

const OPEN_STEPS = new Set(["choose_treatment", "choose_day", "choose_time", "fee_choice", "change_choice", "collect_name", "choose_appointment", "pick_reschedule", "portfolio_interest", "WAITING_FOR_QUESTION", "health_declaration", "screening", "await_photo", "await_manager"])

export async function replyToWhatsapp(input: {
  from: string
  to: string
  body: string
  buttonPayload: string
  buttonText: string
  listId: string
  listTitle?: string
  interactive?: string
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
  listTitle?: string
  interactive?: string
  mediaUrl?: string
}) {
  const clinic = await clinicForDestination(input.to)
  const staffReply = await staffReviewReply(clinic.tenantId, input.from, (input.body || input.buttonText || "").trim())
  if (staffReply) return staffReply
  const client = await ensureClient(input.from, clinic.tenantId)
  const text = (input.body || input.buttonText || "").trim()
  const choice = resolveChoice(input, client.botStep)
  const upcoming = await upcomingAppointment(client.id)
  const manager = clinic.managerName || process.env.CLINIC_MANAGER_NAME || "אורטל"
  console.log("[whatsapp:choice]", { choice, text, step: client.botStep })

  if (isMenuWord(text) || choice === "MENU_MAIN") return showMenu(client.phone, client.id, greetingName(client.name), manager, clinic.name)

  if (choice.startsWith("SELECT_TREATMENT_")) return selectTreatment(client.id, client.name, choice.slice("SELECT_TREATMENT_".length), clinic.hoursJson)
  if (choice.startsWith("SELECT_APPOINTMENT_")) return selectAppointment(choice.slice("SELECT_APPOINTMENT_".length), client.botStep)
  if (choice === "MENU_BOOK_APPOINTMENT") return sendTreatmentList(client.id, clinic.tenantId, clinic.name)
  if (choice === "MENU_MY_APPOINTMENTS") return sendMyAppointments(client.id)
  if (choice === "MENU_CANCEL_RESCHEDULE") return beginCancel(client.id)
  if (choice === "MENU_ASK_MANAGER") return askManagerPrompt(client.id, manager)
  if (choice === "MENU_PORTFOLIO") return sendPortfolio(client.id, clinic.tenantId, clinic.name, clinic.portfolioUrl)

  if (isConfirmChoice(choice) || (!choice && client.botStep === "idle" && isPositive(text) && upcoming)) {
    if (!upcoming) return twimlMessages(["לא מצאתי תור פעיל לאישור."])
    return confirmArrival(upcoming)
  }
  if (choice === "KEEP_APPOINTMENT" || (client.botStep === "fee_choice" && isKeep(text))) {
    await setConversation(client.id, "idle", "", upcoming?.id || client.activeAppointmentId)
    return twimlMessages(["התור נשאר כמו שהוא. מחכים לך."])
  }
  if (isRescheduleChoice(choice) || (!choice && client.botStep === "idle" && isRescheduleText(text))) {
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
  if (client.botStep === "choose_treatment") return chooseTreatment(client.id, client.name, text, clinic.tenantId, clinic.hoursJson)
  if (client.botStep === "collect_name") return receiveName(client.id, text, clinic.hoursJson)
  if (client.botStep === "health_declaration") return answerDeclaration(client, text, clinic.hoursJson)
  if (client.botStep === "screening") return answerDeclaration(client, text, clinic.hoursJson)
  if (client.botStep === "await_photo") return receivePhoto(client, input.mediaUrl || "")
  if (client.botStep === "await_manager") {
    const who = await cosmeticianNameForHeldSlot({
      tenantId: clinic.tenantId,
      treatmentId: client.selectedTreatmentId,
      pendingDate: client.pendingDate,
    })
    return twimlMessages([`התמונה עדיין אצל ${who} לאישור. ברגע שיהיה מענה נקבע את התור ביומן.`])
  }
  if (client.botStep === "portfolio_interest") return portfolioFollowUp(client.id, client.name, text, clinic.tenantId, clinic.hoursJson)
  if (client.botStep === "choose_appointment" || client.botStep === "pick_reschedule") {
    return chooseListedAppointment(client.id, client.botStep, text, choice)
  }
  if (client.botStep === "choose_day") {
    return chooseDay(client.id, client.activeAppointmentId, client.selectedTreatmentId, text, clinic.hoursJson, clinic.tenantId)
  }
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
  console.error("[whatsapp:menu] template failed", { status: sent.status || 0, errorCode: sent.errorCode || "", detail: sent.detail.slice(0, 500) })
  return menuFallbackTwiml(manager)
}

async function sendTreatmentList(clientId: string, tenantId: string, clinicName: string) {
  const treatments = await activeTreatments(tenantId)
  if (!treatments.length) return twimlMessages([`ב${clinicName || "קליניקה"} עדיין אין טיפולים פעילים לקביעה. כתבי תפריט כדי לחזור.`])
  await setConversation(clientId, "choose_treatment")
  const lines = treatments.slice(0, 10).map((treatment, index) => `${index + 1}. ${treatment.name} — ${treatment.price} ₪`)
  return twimlMessages([`איזה טיפול לקבוע?\n${lines.join("\n")}\nכתבי את המספר או את שם הטיפול.`])
}

async function chooseTreatment(clientId: string, name: string, text: string, tenantId: string, hoursJson: string) {
  const treatments = await activeTreatments(tenantId)
  const picked = pickNumbered(text, treatments, (item) => item.name)
  if (!picked) return twimlMessages(["לא זיהיתי את הטיפול. כתבי את המספר מהרשימה, או תפריט."])
  return selectTreatment(clientId, name, picked.id, hoursJson)
}

async function selectTreatment(clientId: string, name: string, treatmentId: string, hoursJson: string) {
  await setConversation(clientId, needsName(name) ? "collect_name" : "choose_day", "", "", treatmentId)
  if (needsName(name)) return twimlMessages(["איך קוראים לך? כתבי שם מלא."])
  return offerDays(clientId, treatmentId, hoursJson)
}

async function sendMyAppointments(clientId: string) {
  const rows = await futureAppointments(clientId)
  if (!rows.length) return twimlMessages(["אין כרגע תורים קרובים הרשומים על המספר הזה. כתבי תפריט כדי לקבוע תור חדש."])
  if (rows.length === 1) return appointmentCard(rows[0])
  await setConversation(clientId, "choose_appointment")
  return twimlMessages([appointmentLines(rows, "אלה התורים הקרובים. כתבי את המספר לפרטים.")])
}

async function selectAppointment(appointmentId: string, step: string) {
  const appointment = await appointmentById(appointmentId)
  if (!appointment) return twimlMessages(["התור לא נמצא. כתבי תפריט."])
  if (step === "pick_reschedule") return startReschedule(appointment)
  await setConversation(appointment.clientId, "idle", "", appointment.id)
  return appointmentCard(appointment)
}

async function beginCancel(clientId: string) {
  const rows = await futureAppointments(clientId)
  if (!rows.length) return twimlMessages(["אין תור פעיל לשינוי על המספר הזה. כתבי תפריט כדי לקבוע תור חדש."])
  if (rows.length === 1) return startReschedule(rows[0])
  await setConversation(clientId, "pick_reschedule")
  return twimlMessages([appointmentLines(rows, "איזה תור לשנות או לבטל? כתבי את המספר.")])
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
  return sendTreatmentList(clientId, tenantId, "")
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
  const { prisma } = await import("@/lib/prisma")
  const client = await prisma.clinicClient.update({
    where: { id: clientId },
    data: { name },
    select: { selectedTreatmentId: true },
  })
  return offerDays(clientId, client.selectedTreatmentId, hoursJson)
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
    return dayPrompt(hoursJson, appointment.tenantId, appointment.treatmentId, appointment.id)
  }
  return twimlMessages(['כתבי "ביטול" כדי לבטל את התור, או "מועד חדש" כדי לבחור יום אחר.'])
}

async function confirmArrival(appointment: AppointmentRow) {
  const placed = await attachStaff(appointment)
  const saved = placed.status === "CONFIRMED" ? placed : await markConfirmed(placed.id)
  await setConversation(saved.clientId, "idle", "", saved.id)
  const who = await calendarOwnerName(saved)
  return twimlMessages([`תודה! ההגעה שלך אושרה, מחכה לך ${who}`])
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
  return dayPrompt(appointment.clinic.hoursJson, appointment.tenantId, appointment.treatmentId, appointment.id, "עדכנתי את הסטודיו. בואי נקבע מועד חדש בכפוף לדמי הביטול.")
}

async function offerDays(clientId: string, treatmentId: string, hoursJson: string) {
  const { prisma } = await import("@/lib/prisma")
  const treatment = treatmentId ? await prisma.clinicTreatment.findUnique({ where: { id: treatmentId } }) : null
  if (!treatment) return twimlMessages(["לא מצאתי את הטיפול. כתבי תפריט."])
  await setConversation(clientId, "choose_day", "", "", treatmentId)
  return dayPrompt(hoursJson, treatment.tenantId, treatmentId, "", "קודם נבחר מועד.")
}

async function continueAfterSlot(
  clientId: string,
  treatmentId: string,
  stamp: string,
  hoursJson: string,
  tenantId: string,
) {
  const { prisma } = await import("@/lib/prisma")
  const treatment = await prisma.clinicTreatment.findUnique({ where: { id: treatmentId } })
  if (!treatment) return twimlMessages(["לא מצאתי את הטיפול. כתבי תפריט."])
  const protocol = withDefaultDeclaration(parseProtocol(treatment.protocolJson), treatment.requiresHealthDeclaration)
  const prior = await prisma.clinicAppointment.count({ where: { clientId, treatmentId, status: "COMPLETED" } })
  const firstVisit = prior === 0
  const hasDeclaration = treatment.requiresHealthDeclaration || protocol.declarationItems.length > 0
  const askPhoto = protocol.protocol === "micropigmentation" && firstVisit
  if (hasDeclaration) {
    await setConversation(clientId, "health_declaration", stamp, "", treatmentId)
    return twimlMessages([declarationMessage(treatment.name, protocol)])
  }
  if (askPhoto) {
    await setConversation(clientId, "await_photo", stamp, "", treatmentId)
    return twimlMessages([await photoRequestText(tenantId, treatmentId, stamp)])
  }
  return commitHeldBooking(clientId, treatmentId, stamp, hoursJson, tenantId)
}

async function commitHeldBooking(clientId: string, treatmentId: string, stamp: string, hoursJson: string, tenantId: string) {
  const start = heldStart(stamp)
  if (!start) {
    await setConversation(clientId, "choose_day", "", "", treatmentId)
    return dayPrompt(hoursJson, tenantId, treatmentId, "", "בואי נבחר מועד מחדש.")
  }
  const booked = await bookNewAppointment({
    tenantId,
    clientId,
    treatmentId,
    start,
    durationMin: (await treatmentDuration(treatmentId)) || 60,
  })
  if (!booked.ok) {
    await setConversation(clientId, "choose_day", "", "", treatmentId)
    if (booked.reason === "unassigned") return twimlMessages(["הטיפול הזה לא משויך לקוסמטיקאית ביומן. כתבי תפריט."])
    return dayPrompt(hoursJson, tenantId, treatmentId, "", "השעה הזו כבר לא פנויה. בואי נבחר מועד אחר.")
  }
  if (booked.notified) return emptyTwiml()
  return twimlMessages([bookedPlainText(booked.appointment)])
}

function heldStart(pendingDate: string) {
  const match = pendingDate.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
  if (!match) return null
  return composeStart(Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4]), Number(match[5]))
}

async function answerDeclaration(
  client: { id: string; name: string; phone: string; tenantId: string; selectedTreatmentId: string; pendingDate: string },
  text: string,
  hoursJson: string,
) {
  const { prisma } = await import("@/lib/prisma")
  const treatment = await prisma.clinicTreatment.findUnique({ where: { id: client.selectedTreatmentId } })
  const protocol = withDefaultDeclaration(parseProtocol(treatment?.protocolJson), treatment?.requiresHealthDeclaration === true)
  const blocking = blockingDeclarations(text, protocol.declarationItems)
  if (!blocking.length && !/מאשרת|מאשר|^כן$/.test(text)) {
    return twimlMessages(["כדי להמשיך צריך לאשר את הצהרת הבריאות. כתבי מאשרת. אם אחד מהסעיפים רלוונטי אלייך, צייני אותו."])
  }
  if (blocking.length) {
    const listed = blocking.map((item) => item.text).join(", ")
    await setConversation(client.id, "idle", "", "", "")
    await addNotice({
      tenantId: client.tenantId,
      clientId: client.id,
      appointmentId: "",
      body: `התראה רפואית: ${client.name} ציינה בהצהרת הבריאות: ${listed}. הטיפול לא נקבע.`,
    })
    const phones = await phonesForTreatment(client.tenantId, client.selectedTreatmentId)
    for (const phone of phones) {
      const sent = await sendTextMessage(phone, `התראה רפואית מ-${client.name} (${client.phone}): ${listed}. הטיפול לא נקבע.`)
      if (!sent) console.error("[whatsapp:intake] health notice failed", { clientId: client.id, phone })
    }
    return twimlMessages([`אי אפשר לקבוע את הטיפול כי צוין: ${listed}. בעלת הקליניקה קיבלה התראה.`])
  }
  const prior = await prisma.clinicAppointment.count({
    where: { clientId: client.id, treatmentId: client.selectedTreatmentId, status: "COMPLETED" },
  })
  if (protocol.protocol === "micropigmentation" && prior === 0) {
    await setConversation(client.id, "await_photo", client.pendingDate, "", client.selectedTreatmentId)
    return twimlMessages([`ההצהרה אושרה. ${await photoRequestText(client.tenantId, client.selectedTreatmentId, client.pendingDate)}`])
  }
  return commitHeldBooking(client.id, client.selectedTreatmentId, client.pendingDate, hoursJson, client.tenantId)
}

async function staffReviewReply(tenantId: string, from: string, text: string) {
  const staff = await staffForPhone(tenantId, from)
  if (!staff) return ""
  const decision = staffDecision(text)
  console.log("[whatsapp:staff]", { from, text, decision, name: staff.name, calendars: staff.calendars.map((calendar) => calendar.id) })
  if (!decision) {
    return twimlMessages(["זוהית כקוסמטיקאית. לאישור תמונת גבות כתבי מאשרת. אם הגבה לא מתאימה כתבי לא מאשרת."])
  }
  const review = await pendingReviewForPhone(tenantId, from)
  if (!review) return twimlMessages(["אין כרגע תמונת גבות שממתינה לאישור."])
  const decided = await decideBrowReview(review.id, decision === "approve")
  if (!decided.ok) return twimlMessages(["התמונה הזו כבר טופלה."])
  return twimlMessages([
    decision === "approve"
      ? `אושר. עדכנתי את ${review.client.name} שהגבה מתאימה.`
      : `נרשם. עדכנתי את ${review.client.name} שהגבה לא מתאימה כרגע.`,
  ])
}

function staffDecision(text: string) {
  const value = text.trim().replace(/[!?.,]+$/g, "").replace(/\s+/g, " ")
  if (/לא\s*מאשר|לא מתאימה|^דוחה$|^לא$/.test(value)) return "reject" as const
  if (/^(מאשרת|מאשר|כן|מאושר)$/.test(value) || /מאשרת|מאשר|מאושר/.test(value)) return "approve" as const
  return ""
}

async function receivePhoto(
  client: { id: string; name: string; phone: string; tenantId: string; selectedTreatmentId: string; pendingDate: string },
  mediaUrl: string,
) {
  if (!mediaUrl) return twimlMessages(["שלחי כאן תמונה ברורה של הגבה, בלי איפור."])
  const { prisma } = await import("@/lib/prisma")
  const treatment = await prisma.clinicTreatment.findUnique({ where: { id: client.selectedTreatmentId } })
  const review = await createBrowReview({
    tenantId: client.tenantId,
    clientId: client.id,
    treatmentId: client.selectedTreatmentId,
    imageUrl: mediaUrl,
  })
  await setConversation(client.id, "await_manager", client.pendingDate, "", client.selectedTreatmentId)
  const photoUrl = `${publicOrigin()}/api/clinic/reviews/${review.id}/media`
  const phones = await phonesForTreatment(client.tenantId, client.selectedTreatmentId)
  const caption = `תמונת גבות לאישור מ-${client.name} (${client.phone}) לטיפול ${treatment?.name || ""}. לאישור כתבי מאשרת. אם הגבה לא מתאימה כתבי לא מאשרת.`
  if (!phones.length) console.warn("[whatsapp:photo] no calendar phone", { clientId: client.id, reviewId: review.id })
  for (const phone of phones) {
    const sent = await sendMediaMessage(phone, caption, photoUrl)
    console.log("[whatsapp:photo] calendar media", { clientId: client.id, reviewId: review.id, phone, sent, photoUrl })
    if (!sent) {
      const textSent = await sendTextMessage(phone, `${caption}\n${photoUrl}`)
      if (!textSent) console.error("[whatsapp:photo] calendar text failed", { clientId: client.id, reviewId: review.id, phone })
    }
  }
  return twimlMessages(["התמונה התקבלה ונשלחה לקוסמטיקאית לאישור. התור ייקבע ביומן ברגע שיהיה מענה."])
}

async function dayPrompt(hoursJson: string, tenantId: string, treatmentId: string, appointmentId = "", lead = "") {
  const text = await slotPromptText({ tenantId, treatmentId, hoursJson, excludeAppointmentId: appointmentId || undefined, lead })
  return twimlMessages([text])
}

async function chooseDay(
  clientId: string,
  appointmentId: string,
  treatmentId: string,
  text: string,
  hoursJson: string,
  tenantId: string,
) {
  const source = appointmentId ? await appointmentById(appointmentId) : null
  const resolvedTreatment = treatmentId || source?.treatmentId || ""
  const parsed = parseDate(text)
  if (!parsed) return dayPrompt(hoursJson, tenantId, resolvedTreatment, appointmentId, "בואי נבחר יום.")
  const endOfDay = composeStart(parsed.year, parsed.month, parsed.day, 23, 59)
  if (endOfDay.getTime() < Date.now()) {
    return dayPrompt(hoursJson, tenantId, resolvedTreatment, appointmentId, "התאריך הזה כבר עבר. אפשר לבחור רק תאריך ושעה שעוד לא חלפו.")
  }
  const stamp = `${parsed.year}-${String(parsed.month).padStart(2, "0")}-${String(parsed.day).padStart(2, "0")}`
  const clock = text.match(/(\d{1,2}):(\d{2})/)
  if (clock) {
    await setConversation(clientId, "choose_time", stamp, appointmentId, resolvedTreatment)
    return chooseTime(clientId, appointmentId, resolvedTreatment, stamp, `${clock[1]}:${clock[2]}`, hoursJson, tenantId)
  }
  const sameDay = await listOpenSlots({
    tenantId,
    treatmentId: resolvedTreatment,
    hoursJson,
    excludeAppointmentId: appointmentId || undefined,
    limit: 16,
    onDate: parsed,
  })
  const hours = sameDay.map((slot) => formatTimeIL(slot)).join(", ")
  const dayLabel = `${String(parsed.day).padStart(2, "0")}/${String(parsed.month).padStart(2, "0")}`
  if (!sameDay.length) {
    await setConversation(clientId, "choose_day", "", appointmentId, resolvedTreatment)
    return dayPrompt(hoursJson, tenantId, resolvedTreatment, appointmentId, `ביום ${dayLabel} אין שעה פנויה.`)
  }
  await setConversation(clientId, "choose_time", stamp, appointmentId, resolvedTreatment)
  return twimlMessages([`מעולה, ${dayLabel}. שעות פנויות: ${hours}. כתבי שעה, למשל ${formatTimeIL(sameDay[0])}.`])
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
  const typedDate = parseDate(text)
  const time = parseTime(text)
  if (!time) return twimlMessages(["כתבי שעה כמו 10:30."])
  const source = appointmentId ? await appointmentById(appointmentId) : null
  const resolvedTreatment = treatmentId || source?.treatmentId || ""
  if (typedDate) {
    const typedEnd = composeStart(typedDate.year, typedDate.month, typedDate.day, 23, 59)
    if (typedEnd.getTime() < Date.now()) {
      return dayPrompt(hoursJson, tenantId, resolvedTreatment, appointmentId, "התאריך הזה כבר עבר. אפשר לבחור רק תאריך ושעה שעוד לא חלפו.")
    }
  }
  const [year, month, day] = (typedDate
    ? [typedDate.year, typedDate.month, typedDate.day]
    : pendingDate.split("-").map((part) => Number(part))) as number[]
  if (!year || !month || !day) {
    await setConversation(clientId, "choose_day", "", appointmentId, resolvedTreatment)
    return dayPrompt(hoursJson, tenantId, resolvedTreatment, appointmentId, "בואי נתחיל מהתאריך.")
  }
  const start = composeStart(year, month, day, time.hour, time.minute)
  if (start.getTime() <= Date.now()) return twimlMessages(["השעה הזו כבר עברה. כתבי שעה מאוחרת יותר, או תאריך עתידי."])
  if (!withinHours(hoursJson, start)) return twimlMessages(["בשעה הזו הקליניקה סגורה. כתבי שעה אחרת בתוך שעות הפעילות."])
  if (!source) {
    const durationMin = (await treatmentDuration(resolvedTreatment)) || 60
    const free = resolvedTreatment
      ? await slotAvailable({ tenantId, treatmentId: resolvedTreatment, start, durationMin })
      : { ok: false as const, reason: "taken" as const }
    if (!free.ok) {
      if (free.reason === "unassigned") return twimlMessages(["הטיפול הזה לא משויך לקוסמטיקאית ביומן. כתבי תפריט."])
      return twimlMessages(["בשעה הזו כבר יש תור אצל הקוסמטיקאית של הטיפול. כתבי שעה אחרת."])
    }
    const stamp = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`
    return continueAfterSlot(clientId, resolvedTreatment, stamp, hoursJson, tenantId)
  }
  if (source) {
    const moved = await bookReplacement({ source, start })
    if (!moved.ok) {
      if (moved.reason === "unassigned") return twimlMessages(["הטיפול הזה לא משויך לקוסמטיקאית ביומן. כתבי תפריט."])
      return twimlMessages(["בשעה הזו כבר יש תור אצל הקוסמטיקאית של הטיפול. כתבי שעה אחרת."])
    }
    const oldWhen = appointmentWhen(moved.previous.start)
    const nextWhen = appointmentWhen(moved.appointment.start)
    return twimlMessages([
      `מצוין! הזזנו את התור שהיה ל-${moved.previous.treatment.name} ב-${oldWhen.date} בשעה ${oldWhen.time} לתאריך ${nextWhen.date} בשעה ${nextWhen.time}.`,
    ])
  }
  return twimlMessages(["לא מצאתי את התור לשינוי. כתבי תפריט."])
}

function resolveChoice(
  input: { listId: string; buttonPayload: string; buttonText: string; body: string; listTitle?: string; interactive?: string },
  step: string,
) {
  const interactive = interactiveId(input.interactive || "")
  const raw = [input.listId, input.buttonPayload, interactive].map((value) => value.trim()).find(Boolean) || ""
  const mapped =
    menuIdFromLabel(raw) || menuIdFromLabel(input.listTitle || "") || menuIdFromLabel(input.buttonText || "") || menuIdFromLabel(input.body || "")
  if (mapped && (!step || step === "idle" || /^(MENU_|SELECT_|CONFIRM_|KEEP_|RESCHEDULE_|ACCEPT_)/.test(mapped))) return mapped
  if (raw) return canonicalChoice(raw)
  if (step && step !== "idle") return ""
  return menuIdFromLabel(input.body || "")
}

function canonicalChoice(value: string) {
  const text = value.trim()
  if (text === "CONFIRM_APPOINTMEN" || text === "CONFIRM_APPOINTMENT") return "CONFIRM_APPOINTMENT"
  return text
}

function isConfirmChoice(choice: string) {
  return canonicalChoice(choice) === "CONFIRM_APPOINTMENT"
}

function isRescheduleChoice(choice: string) {
  return choice === "RESCHEDULE_APPOINTMENT"
}

function interactiveId(raw: string) {
  if (!raw) return ""
  try {
    const json = JSON.parse(raw) as {
      id?: string
      list_reply?: { id?: string }
      button_reply?: { id?: string }
      interactive?: { list_reply?: { id?: string }; button_reply?: { id?: string } }
    }
    return json.list_reply?.id || json.button_reply?.id || json.interactive?.list_reply?.id || json.interactive?.button_reply?.id || json.id || ""
  } catch {
    return ""
  }
}

function menuIdFromLabel(value: string) {
  const text = value.trim()
  if (text === "CONFIRM_APPOINTMEN" || text === "CONFIRM_APPOINTMENT") return "CONFIRM_APPOINTMENT"
  if (/^(MENU_|SELECT_|CONFIRM_|KEEP_|RESCHEDULE_|ACCEPT_)/.test(text)) return canonicalChoice(text)
  if (text === "MENU_MAIN" || /^תפריט$/i.test(text)) return "MENU_MAIN"
  if (/קביעת תור/.test(text)) return "MENU_BOOK_APPOINTMENT"
  if (/תורים הקרובים|התורים שלי/.test(text)) return "MENU_MY_APPOINTMENTS"
  if (/ביטול או שינוי|שינוי תור/.test(text)) return "MENU_CANCEL_RESCHEDULE"
  if (/^יש לי שאלה|^שאלה ל/.test(text)) return "MENU_ASK_MANAGER"
  if (/תיק עבודות/.test(text)) return "MENU_PORTFOLIO"
  if (/מאשרת הגעה/.test(text)) return "CONFIRM_APPOINTMENT"
  if (/מבקשת להזיז|לשינוי התור|ביטול התור/.test(text)) return "RESCHEDULE_APPOINTMENT"
  return ""
}

function pickNumbered<T>(text: string, rows: T[], label: (row: T) => string) {
  const value = text.trim()
  if (/^\d+$/.test(value)) {
    const number = Number(value)
    if (number >= 1 && number <= Math.min(rows.length, 10)) return rows[number - 1]
  }
  if (value.length < 2) return undefined
  return rows.find((row) => {
    const name = label(row)
    return name.includes(value) || value.includes(name)
  })
}

async function chooseListedAppointment(clientId: string, step: string, text: string, choice: string) {
  if (choice.startsWith("SELECT_APPOINTMENT_")) return selectAppointment(choice.slice("SELECT_APPOINTMENT_".length), step)
  const rows = await futureAppointments(clientId)
  const picked = pickNumbered(text, rows, (item) => item.treatment.name)
  if (!picked) return twimlMessages(["לא זיהיתי את התור. כתבי את המספר מהרשימה, או תפריט."])
  return selectAppointment(picked.id, step)
}

function appointmentLines(rows: AppointmentRow[], intro: string) {
  const lines = rows.slice(0, 10).map((item, index) => {
    const when = appointmentWhen(item.start)
    return `${index + 1}. ${item.treatment.name} — ${when.date} ${when.time}`
  })
  return `${intro}\n${lines.join("\n")}`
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
    return treatments.map((item) => `${item.name}: ${item.price} ₪`).join("\n")
  }
  const hit = treatments.find((item) => item.name && question.includes(item.name))
  if (!hit) return null
  return `${hit.name}: ${hit.price} ₪.`
}

async function photoRequestText(tenantId: string, treatmentId: string, pendingDate: string) {
  const who = await cosmeticianNameForHeldSlot({ tenantId, treatmentId, pendingDate })
  return `כדי לקבל את הטיפול צריך לראות אם הגבות שלך מתאימות לטיפול. נשמח אם תוכלי לשלוח תמונה ברורה של הגבה, בלי איפור, ל${who} לאישור.`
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
  const value = text.trim().replace(/[!?.,]+$/g, "")
  return /^(תפריט|menu)$/i.test(value) || /^(היי+|הי|שלום|hello|hi)$/i.test(value)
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
  if (!match[3]) {
    const endOfDay = composeStart(year, month, day, 23, 59)
    if (endOfDay.getTime() < Date.now()) year += 1
  }
  return { year, month, day }
}

function parseTime(text: string) {
  const clock = text.match(/(\d{1,2}):(\d{2})/)
  const dotted = !clock && !parseDate(text) ? text.match(/(\d{1,2})\.(\d{2})/) : null
  const match = clock || dotted
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return { hour, minute }
}
