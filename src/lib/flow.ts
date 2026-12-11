import type { AppData, Appointment, BookInput, ChatButton, ChatMessage, Thread } from "@/lib/types"
import {
  addDays,
  calendarLink,
  formatMoney,
  formatShortDay,
  formatTime,
  formatWhen,
  isPriceQuestion,
  parseYmd,
  uid,
} from "@/lib/format"
import {
  aftercareFor,
  calendarLabel,
  cancellationPolicy,
  clientOf,
  evaluateBooking,
  gapMessage,
  microSeries,
  needsIntake,
  openDays,
  priceReply,
  slotsForDay,
  treatmentOf,
  type ReminderKind,
} from "@/lib/rules"

type Result = { ok: true; data: AppData } | { ok: false; data: AppData; message: string }

function nowIso() {
  return new Date().toISOString()
}

function lockButtons(messages: ChatMessage[]) {
  return messages.map((message) =>
    message.buttons
      ? {
          ...message,
          buttons: message.buttons.map((button) => (button.href ? button : { ...button, used: true })),
        }
      : message,
  )
}

function push(thread: Thread, role: "client" | "bot", text: string, buttons?: ChatButton[]): Thread {
  const messages = role === "bot" && buttons ? lockButtons(thread.messages) : thread.messages
  return {
    ...thread,
    messages: [...messages, { id: uid("m"), role, text, at: nowIso(), buttons }],
  }
}

function putThread(data: AppData, thread: Thread): AppData {
  const exists = data.threads.some((item) => item.clientId === thread.clientId)
  return {
    ...data,
    threads: exists
      ? data.threads.map((item) => (item.clientId === thread.clientId ? thread : item))
      : [...data.threads, thread],
  }
}

export function ensureThread(data: AppData, clientId: string): Thread {
  return (
    data.threads.find((item) => item.clientId === clientId) ?? {
      clientId,
      step: "idle",
      screeningIndex: 0,
      messages: [
        {
          id: uid("m"),
          role: "bot",
          text: `היי, כאן ${data.settings.businessName}. אפשר לשאול מה המחיר, או לכתוב את שם הטיפול שתרצי לקבוע.`,
          at: nowIso(),
        },
      ],
    }
  )
}

function dayButtons(days: string[]): ChatButton[] {
  return days.map((day) => ({
    id: `day:${day}`,
    label: formatShortDay(parseYmd(day)),
  }))
}

function beginScheduling(data: AppData, thread: Thread): Thread {
  const treatment = treatmentOf(data, thread.treatmentId || "")
  if (!treatment) return push({ ...thread, step: "choose_treatment" }, "bot", "איזה טיפול לקבוע?", treatmentButtons(data))
  const series = treatment.protocol === "micropigmentation" ? microSeries(data, thread.clientId, treatment) : undefined
  if (series?.earliest && series.earliest > addDays(new Date(), 14)) {
    return { ...push(thread, "bot", gapMessage(series.earliest)), step: "idle" }
  }
  const days = openDays(data, treatment.id, series?.earliest, new Date(), thread.clientId)
  if (days.length === 0) {
    return {
      ...push(thread, "bot", series?.earliest ? gapMessage(series.earliest) : "אין כרגע שעות פנויות בשבועיים הקרובים."),
      step: "idle",
    }
  }
  return {
    ...push(thread, "bot", "אלה הימים הפנויים בשבועיים הקרובים:", dayButtons(days)),
    step: "choose_day",
  }
}

function treatmentButtons(data: AppData): ChatButton[] {
  return data.treatments
    .filter((item) => item.active)
    .map((item) => ({ id: `tx:${item.id}`, label: item.name }))
}

function askScreening(data: AppData, thread: Thread): Thread {
  const treatment = treatmentOf(data, thread.treatmentId || "")
  const question = treatment?.screening[thread.screeningIndex]
  if (!question) {
    if (treatment?.protocol !== "micropigmentation") return beginScheduling(data, thread)
    return {
      ...push(
        thread,
        "bot",
        "מעולה, עברת את הסינון. שלחי בבקשה תמונה ברורה של הגבות, בלי איפור.",
        [{ id: "photo:send", label: "שליחת תמונה" }],
      ),
      step: "await_photo",
    }
  }
  return {
    ...push(thread, "bot", question.question, [
      { id: "screen:yes", label: "כן" },
      { id: "screen:no", label: "לא" },
    ]),
    step: "screening",
  }
}

function chooseTreatment(data: AppData, thread: Thread, treatmentId: string): { data: AppData; thread: Thread } {
  const treatment = treatmentOf(data, treatmentId)
  if (!treatment) return { data, thread: push(thread, "bot", "לא מצאתי את הטיפול. בחרי מהרשימה:", treatmentButtons(data)) }
  let next: Thread = { ...thread, treatmentId, screeningIndex: 0 }
  if (treatment.protocol === "micropigmentation") {
    const series = microSeries(data, thread.clientId, treatment)
    if (needsIntake(treatment.protocol, series)) {
      next = { ...next, step: "screening", screeningIndex: 0 }
      next = series.asNew
        ? push(
            next,
            "bot",
            `עברו יותר מ-${treatment.newClientAfterMonths} חודשים, אז זה טיפול חדש: מחיר וזמן של לקוחה חדשה, ומתחילים שוב בסינון ותמונת גבות.`,
          )
        : push(next, "bot", "לפני קביעת טיפול ראשון יש שאלון התאמה קצר, ואחר כך תמונת גבות.")
      return { data, thread: askScreening(data, next) }
    }
    if (series.renewal) {
      next = push(
        next,
        "bot",
        `זה חידוש. עד ${treatment.returningWithinMonths} חודשים את לקוחה חוזרת, וגם אחרי זה — עד ${treatment.newClientAfterMonths} חודשים — נשארים המחיר והזמן של לקוחה חוזרת.`,
      )
    } else if (series.nextIndex === 2) {
      next = push(next, "bot", "זה תור הטאץ׳-אפ. הוא נפתח רק אחרי שעבר חודש מהטיפול הראשון.")
    } else {
      next = push(next, "bot", "זה תור תיקון נוסף. אין המתנה של חודש.")
    }
    return { data, thread: sendProtocol(data, next) }
  }
  if (treatment.screening.length > 0) {
    next = { ...next, step: "screening", screeningIndex: 0 }
    next = push(next, "bot", "לפני קביעת התור יש שאלון התאמה קצר.")
    return { data, thread: askScreening(data, next) }
  }
  next = push(next, "bot", "בטיפול השוטף אין סינון ואין תמונת גבות.")
  return { data, thread: beginScheduling(data, next) }
}

function answerScreening(data: AppData, thread: Thread, answer: "yes" | "no"): Thread {
  const treatment = treatmentOf(data, thread.treatmentId || "")
  const question = treatment?.screening[thread.screeningIndex]
  if (!question) return askScreening(data, thread)
  if (answer === question.blockingAnswer) {
    return {
      ...push(thread, "bot", treatment?.screeningStopMessage || "לפי התשובות, הטיפול לא מתאים כרגע."),
      step: "stopped",
    }
  }
  const screeningIndex = thread.screeningIndex + 1
  return askScreening(data, { ...thread, screeningIndex })
}

function sendPhoto(data: AppData, thread: Thread): { data: AppData; thread: Thread } {
  const client = clientOf(data, thread.clientId)
  const reviewId = uid("rv")
  const review = {
    id: reviewId,
    clientId: thread.clientId,
    status: "pending" as const,
    createdAt: nowIso(),
    tone: 5,
  }
  const alert = {
    id: uid("al"),
    kind: "brow" as const,
    title: "בקשה לאישור גבה",
    body: `${client?.name ?? "לקוחה"} שלחה תמונת גבות ללא איפור וממתינה לאישור.`,
    at: nowIso(),
    clientId: thread.clientId,
    reviewId,
  }
  return {
    data: {
      ...data,
      reviews: [review, ...data.reviews],
      media: [
        {
          id: uid("md"),
          clientId: thread.clientId,
          kind: "image",
          phase: "brow",
          label: "גבות ללא איפור",
          tone: 5,
          inPortfolio: false,
          portfolioTitle: "גבות ללא איפור",
        },
        ...data.media,
      ],
      alerts: [alert, ...data.alerts],
    },
    thread: {
      ...push(thread, "bot", "התמונה התקבלה ונשלחה למנהלת לאישור. נחזור אלייך ברגע שיהיה מענה."),
      step: "await_manager",
    },
  }
}

function sendProtocol(data: AppData, thread: Thread): Thread {
  return {
    ...push(thread, "bot", declarationText(data, thread.treatmentId || ""), [{ id: "declare:approve", label: "מאשרת" }]),
    step: "await_declaration",
    pendingAppointmentId: undefined,
    healthNotes: undefined,
  }
}

function declarationText(data: AppData, treatmentId: string) {
  const treatment = treatmentOf(data, treatmentId)
  const items = (treatment?.declarationItems || []).map((item) => `□ ${item.text}`).join("\n")
  return [
    (treatment?.declarationIntro || "").trim(),
    "",
    items,
    "",
    "אנא צייני אם קיים מידע רפואי נוסף שעשוי להיות רלוונטי לטיפול.",
    "",
    "בהשבתי להודעה זו, אני מצהירה כי המידע שמסרתי נכון ומלא למיטב ידיעתי.",
    "יש לאשר הודעה זאת.",
  ].join("\n")
}

function keywordMentioned(text: string, key: string) {
  let from = 0
  while (from < text.length) {
    const index = text.indexOf(key, from)
    if (index < 0) return false
    const before = text.slice(Math.max(0, index - 14), index)
    if (!/(?:אין|לא|בלי|ללא)(?:\s+\S{1,10}){0,2}\s*$/.test(before)) return true
    from = index + key.length
  }
  return false
}

function mentionedItems(data: AppData, text: string, treatmentId: string) {
  const items = treatmentOf(data, treatmentId)?.declarationItems || []
  return items.filter((item) => {
    const keys = item.keywords.split(",").map((part) => part.trim()).filter(Boolean)
    return keys.some((key) => keywordMentioned(text, key)) || (item.text.length > 1 && keywordMentioned(text, item.text))
  })
}

function confirmation(data: AppData, appointment: Appointment) {
  const treatment = treatmentOf(data, appointment.treatmentId)
  const client = clientOf(data, appointment.clientId)
  const who = calendarLabel(data, appointment.staffId)
  const standing = appointment.standing === "new" ? "לקוחה חדשה" : "לקוחה חוזרת"
  const text = [
    "התור נשמר ביומן.",
    `${treatment?.name ?? "טיפול"} · ${standing} · ${formatWhen(appointment.start)} · ${who}`,
    "",
    "מדיניות ביטולים:",
    `• אם נותרו לפחות ${treatment?.cancellationWindowHours ?? 0} שעות: ללא דמי ביטול.`,
    `• אם נותרו פחות מזה, ועד ${treatment?.depositOnlyHours ?? 0} שעות לפני התור: נשמרת המקדמה בלבד.`,
    `• אי הגעה לתור: ${formatMoney(treatment?.noShowFee ?? 0)}.`,
    "",
    `על מנת לשריין את התור יש לשלם מקדמה של ${formatMoney(appointment.depositDue)} באשראי או בביט.`,
    "התור נשמר גם אם התשלום עוד לא נקלט, וממשיכים מולך כרגיל.",
  ].join("\n")
  const details = `${client?.name ?? ""} · ${treatment?.name ?? ""}`
  const buttons: ChatButton[] = [
    { id: uid("b"), label: "לתשלום מקדמה", href: `/pay/${appointment.id}` },
    {
      id: uid("b"),
      label: "הוספה ליומן",
      href: calendarLink(
        `${treatment?.name ?? "תור"} · ${data.settings.businessName}`,
        appointment.start,
        appointment.durationMin || treatment?.durationMin || 60,
        details,
      ),
    },
  ]
  return { text, buttons, treatment, client, who }
}

function withBooking(data: AppData, appointment: Appointment): AppData {
  let thread = ensureThread(data, appointment.clientId)
  thread = push(
    { ...thread, step: "await_declaration", treatmentId: appointment.treatmentId, pendingAppointmentId: appointment.id },
    "bot",
    declarationText(data, appointment.treatmentId),
    [{ id: "declare:approve", label: "מאשרת" }],
  )
  return putThread(
    {
      ...data,
      appointments: [...data.appointments, appointment],
    },
    thread,
  )
}

function commitBooking(data: AppData, appointment: Appointment, declarationNotes?: string): AppData {
  const note = confirmation(data, appointment)
  let thread = ensureThread(data, appointment.clientId)
  thread = push(
    { ...thread, step: "booked", pendingAppointmentId: undefined, healthNotes: undefined },
    "bot",
    note.text,
    note.buttons,
  )
  if (declarationNotes) thread = push(thread, "bot", `רשמתי גם: ${declarationNotes}. זה מופיע אצל בעלת העסק.`)
  const client = clientOf(data, appointment.clientId)
  const alert = data.settings.staffNotifyOnBook
    ? {
        id: uid("al"),
        kind: "appointment" as const,
        title: "התור נשמר ביומן",
        body: `${client?.name ?? ""} · ${note.treatment?.name ?? ""} · ${formatWhen(appointment.start)} · ${note.who}${declarationNotes ? ` · ${declarationNotes}` : ""}`,
        at: nowIso(),
        clientId: appointment.clientId,
        appointmentId: appointment.id,
        href: note.buttons.find((button) => button.label === "הוספה ליומן")?.href,
      }
    : undefined
  return putThread(
    {
      ...data,
      appointments: [...data.appointments, appointment],
      declarations:
        declarationNotes === undefined
          ? data.declarations
          : [
              {
                id: uid("dec"),
                clientId: appointment.clientId,
                appointmentId: appointment.id,
                fullName: client?.name ?? "",
                phone: client?.phone ?? "",
                birthDate: client?.birthDate ?? "",
                answers: [],
                notes: declarationNotes,
                signature: "מאשרת",
                signedAt: nowIso(),
              },
              ...data.declarations,
            ],
      alerts: alert ? [alert, ...data.alerts] : data.alerts,
    },
    thread,
  )
}

export function bookAppointment(data: AppData, input: BookInput, options?: { recordDeclaration?: boolean; notes?: string }): Result {
  const check = evaluateBooking(data, input)
  if (!check.ok) return { ok: false, data, message: check.message }
  const micro = check.treatment.protocol === "micropigmentation"
  const appointment: Appointment = {
    id: uid("a"),
    clientId: input.clientId,
    staffId: input.staffId,
    treatmentId: input.treatmentId,
    start: check.start.toISOString(),
    status: micro && !options?.recordDeclaration ? "pending_declaration" : "reserved",
    seriesIndex: check.seriesIndex,
    standing: check.plan.standing,
    durationMin: check.plan.durationMin,
    bufferMin: check.plan.bufferMin,
    price: check.plan.price,
    depositDue: check.treatment.depositAmount,
    depositPaid: false,
    balancePaid: false,
    invoiceIssued: false,
  }
  if (appointment.status === "pending_declaration") return { ok: true, data: withBooking(data, appointment) }
  return { ok: true, data: commitBooking(data, appointment, options?.recordDeclaration ? options.notes ?? "" : undefined) }
}

function promoteBooking(data: AppData, thread: Thread, notes: string): AppData {
  const appointment = data.appointments.find((item) => item.id === thread.pendingAppointmentId)
  if (!appointment) return data
  const promoted: Appointment = { ...appointment, status: "reserved" }
  const note = confirmation(data, promoted)
  let next = push(
    { ...thread, step: "booked", pendingAppointmentId: undefined },
    "bot",
    note.text,
    note.buttons,
  )
  if (notes) next = push(next, "bot", `רשמתי גם: ${notes}. זה מופיע אצל בעלת העסק.`)
  const client = clientOf(data, appointment.clientId)
  const alert = data.settings.staffNotifyOnBook
    ? {
        id: uid("al"),
        kind: "appointment" as const,
        title: "התור נשמר ביומן",
        body: `${client?.name ?? ""} · ${note.treatment?.name ?? ""} · ${formatWhen(appointment.start)} · ${note.who}`,
        at: nowIso(),
        clientId: appointment.clientId,
        appointmentId: appointment.id,
        href: note.buttons.find((button) => button.label === "הוספה ליומן")?.href,
      }
    : undefined
  return putThread(
    {
      ...data,
      appointments: data.appointments.map((item) => (item.id === promoted.id ? promoted : item)),
      declarations: [
        {
          id: uid("dec"),
          clientId: appointment.clientId,
          appointmentId: appointment.id,
          fullName: client?.name ?? "",
          phone: client?.phone ?? "",
          birthDate: client?.birthDate ?? "",
          answers: [],
          notes,
          signature: "מאשרת",
          signedAt: nowIso(),
        },
        ...data.declarations,
      ],
      alerts: alert ? [alert, ...data.alerts] : data.alerts,
    },
    next,
  )
}

function handleDeclaration(data: AppData, thread: Thread, text: string): AppData {
  const prepared = putThread(data, thread)
  const pending = thread.pendingAppointmentId
    ? prepared.appointments.find((item) => item.id === thread.pendingAppointmentId && item.status === "pending_declaration")
    : undefined
  const hits = mentionedItems(prepared, text, pending?.treatmentId || thread.treatmentId || "")
  const blocking = hits.filter((item) => item.blocking)
  if (blocking.length) {
    const listed = blocking.map((item) => item.text).join(", ")
    const client = clientOf(prepared, thread.clientId)
    const stopped: Thread = {
      ...push(thread, "bot", `אי אפשר לקבוע את הטיפול כי צוין: ${listed}. בעלת העסק קיבלה התראה.`),
      step: "stopped",
      pendingAppointmentId: undefined,
    }
    return putThread(
      {
        ...prepared,
        appointments: pending
          ? prepared.appointments.map((item) => (item.id === pending.id ? { ...item, status: "cancelled" } : item))
          : prepared.appointments,
        alerts: [
          {
            id: uid("al"),
            kind: "health",
            title: "התראה רפואית",
            body: `${client?.name ?? "לקוחה"} ציינה בפרוטוקול האיסורים: ${listed}. הטיפול לא נקבע.`,
            at: nowIso(),
            clientId: thread.clientId,
            appointmentId: pending?.id,
          },
          ...prepared.alerts,
        ],
      },
      stopped,
    )
  }
  if (!text.includes("מאשרת")) {
    return putThread(
      prepared,
      push(thread, "bot", "כדי לקבוע את הטיפול צריך לאשר את ההודעה. רשמי מאשרת. אם אחד מהסעיפים רלוונטי אלייך, צייני אותו."),
    )
  }
  const extra = text.replace(/מאשרת/g, "").replace(/^[\s,.\-]+|[\s,.\-]+$/g, "").trim()
  const notes = [hits.map((item) => item.text).join(", "), extra].filter(Boolean).join(" · ")
  if (pending) return promoteBooking(prepared, thread, notes)
  const approved: Thread = { ...thread, healthNotes: notes || undefined }
  return putThread(
    prepared,
    beginScheduling(prepared, push(approved, "bot", "האישור התקבל. עכשיו אפשר לקבוע את הטיפול.")),
  )
}

function bookSlot(data: AppData, thread: Thread, start: string, staffId: string): { data: AppData; thread: Thread } {
  if (!thread.treatmentId) return { data, thread }
  const treatment = treatmentOf(data, thread.treatmentId)
  const prepared = putThread(data, thread)
  const result = bookAppointment(prepared, {
    clientId: thread.clientId,
    treatmentId: thread.treatmentId,
    staffId,
    start,
  }, treatment?.protocol === "micropigmentation" ? { recordDeclaration: true, notes: thread.healthNotes ?? "" } : undefined)
  if (!result.ok) return { data, thread: push(thread, "bot", result.message) }
  return { data: result.data, thread: ensureThread(result.data, thread.clientId) }
}

export function sendClientText(data: AppData, clientId: string, text: string): AppData {
  const trimmed = text.trim()
  if (!trimmed) return data
  let thread = push(ensureThread(data, clientId), "client", trimmed)
  if (isPriceQuestion(trimmed)) {
    thread = push(thread, "bot", priceReply(data))
    return putThread(data, thread)
  }
  if (thread.step === "await_declaration") return handleDeclaration(data, thread, trimmed)
  if (thread.step === "screening") {
    if (/^כן\b/.test(trimmed)) return putThread(data, answerScreening(data, thread, "yes"))
    if (/^לא\b/.test(trimmed)) return putThread(data, answerScreening(data, thread, "no"))
    thread = push(thread, "bot", "אפשר לענות כן או לא, כדי שאוכל להמשיך בסינון.")
    return putThread(data, thread)
  }
  if (thread.step === "await_photo" && /תמונה/.test(trimmed)) {
    const sent = sendPhoto(data, thread)
    return putThread(sent.data, sent.thread)
  }
  if (thread.step === "await_manager") {
    thread = push(thread, "bot", "התמונה עדיין אצל המנהלת. ברגע שיהיה אישור נמשיך יחד לבחירת שעה.")
    return putThread(data, thread)
  }
  const matches = data.treatments.filter((item) => item.active && trimmed.includes(item.name))
  if (matches.length === 1) {
    const chosen = chooseTreatment(data, thread, matches[0].id)
    return putThread(chosen.data, chosen.thread)
  }
  if (/תור|לקבוע|קביעה|להזמין|טיפול/.test(trimmed) || thread.step === "idle" || thread.step === "stopped" || thread.step === "booked") {
    thread = {
      ...push(thread, "bot", "איזה טיפול לקבוע?", treatmentButtons(data)),
      step: "choose_treatment",
    }
    return putThread(data, thread)
  }
  thread = push(thread, "bot", "אפשר להמשיך עם הכפתורים, לשאול מה המחיר, או לכתוב את שם הטיפול.")
  return putThread(data, thread)
}

export function pressClientButton(data: AppData, clientId: string, buttonId: string): AppData {
  const current = ensureThread(data, clientId)
  const source = current.messages.flatMap((message) => message.buttons ?? []).find((button) => button.id === buttonId)
  if (!source || source.used) return data
  let thread = push(current, "client", source.label)
  if (buttonId === "declare:approve" && thread.step === "await_declaration") {
    return handleDeclaration(data, thread, "מאשרת")
  }
  if (buttonId.startsWith("tx:")) {
    const chosen = chooseTreatment(data, thread, buttonId.slice(3))
    return putThread(chosen.data, chosen.thread)
  }
  if (buttonId === "screen:yes" || buttonId === "screen:no") {
    return putThread(data, answerScreening(data, thread, buttonId.endsWith("yes") ? "yes" : "no"))
  }
  if (buttonId === "photo:send") {
    const sent = sendPhoto(data, thread)
    return putThread(sent.data, sent.thread)
  }
  if (buttonId.startsWith("day:")) {
    const day = buttonId.slice(4)
    const treatmentId = thread.treatmentId
    if (!treatmentId) return putThread(data, thread)
    const slots = slotsForDay(data, treatmentId, parseYmd(day), new Date(), thread.clientId).slice(0, 8)
    if (slots.length === 0) {
      return putThread(data, push(thread, "bot", "היום הזה כבר מלא. בחרי יום אחר."))
    }
    thread = {
      ...push(
        { ...thread, day, step: "choose_slot" },
        "bot",
        "אלה השעות הפנויות. יומנים שונים יכולים לקבל תור באותה שעה.",
        slots.map((slot) => ({
          id: `slot:${slot.start}|${slot.staffId}`,
          label: `${calendarLabel(data, slot.staffId)} · ${formatTime(slot.start)}`,
        })),
      ),
      step: "choose_slot",
      day,
    }
    return putThread(data, thread)
  }
  if (buttonId.startsWith("slot:")) {
    const raw = buttonId.slice(5)
    const splitAt = raw.lastIndexOf("|")
    const start = raw.slice(0, splitAt)
    const staffId = raw.slice(splitAt + 1)
    const booked = bookSlot(data, thread, start, staffId)
    return putThread(booked.data, booked.thread)
  }
  if (buttonId.startsWith("arrive-yes~")) {
    const appointmentId = buttonId.slice("arrive-yes~".length)
    const appointment = data.appointments.find((item) => item.id === appointmentId)
    const treatment = appointment ? treatmentOf(data, appointment.treatmentId) : undefined
    thread = push(thread, "bot", "מצוין, נרשם שתגיעי.", [
      appointment && treatment
        ? {
            id: uid("b"),
            label: "הוספה ליומן",
            href: calendarLink(
              `${treatment.name} · ${data.settings.businessName}`,
              appointment.start,
              appointment.durationMin || treatment.durationMin,
              clientOf(data, clientId)?.name ?? "",
            ),
          }
        : { id: uid("b"), label: "הוספה ליומן" },
    ])
    return putThread(
      {
        ...data,
        appointments: data.appointments.map((item) =>
          item.id === appointmentId ? { ...item, status: item.status === "reserved" ? "confirmed" : item.status } : item,
        ),
      },
      thread,
    )
  }
  if (buttonId.startsWith("arrive-no~")) {
    const appointmentId = buttonId.slice("arrive-no~".length)
    return cancelAppointment(putThread(data, thread), appointmentId)
  }
  return putThread(data, thread)
}

export function resolveReview(data: AppData, reviewId: string, approved: boolean): AppData {
  const review = data.reviews.find((item) => item.id === reviewId)
  if (!review || review.status !== "pending") return data
  let next: AppData = {
    ...data,
    reviews: data.reviews.map((item) =>
      item.id === reviewId ? { ...item, status: approved ? "approved" : "rejected" } : item,
    ),
    alerts: data.alerts.map((item) => (item.reviewId === reviewId ? { ...item, resolved: true } : item)),
  }
  let thread = ensureThread(next, review.clientId)
  if (!approved) {
    thread = {
      ...push(thread, "bot", "בדקנו את התמונה והגבה לא מתאימה לטיפול כרגע. אם תרצי, כתבי לנו ונחשוב על טיפול אחר."),
      step: "stopped",
    }
    return putThread(next, thread)
  }
  thread = push(thread, "bot", "מצוין, בדקנו והגבה מתאימה. לפני קביעת התור יש לאשר את פרוטוקול האיסורים.")
  thread = sendProtocol(next, thread)
  return putThread(next, thread)
}

export function cancelAppointment(data: AppData, appointmentId: string): AppData {
  const appointment = data.appointments.find((item) => item.id === appointmentId)
  if (!appointment || appointment.status === "cancelled") return data
  const hoursUntil = (new Date(appointment.start).getTime() - Date.now()) / 3_600_000
  const client = clientOf(data, appointment.clientId)
  const treatment = treatmentOf(data, appointment.treatmentId)
  const policy = treatment
    ? cancellationPolicy(hoursUntil, treatment, appointment.depositDue)
    : "התור בוטל."
  let thread = ensureThread(data, appointment.clientId)
  thread = { ...push(thread, "bot", `התור בוטל.\n${policy}`), step: "idle" }
  return putThread(
    {
      ...data,
      appointments: data.appointments.map((item) =>
        item.id === appointmentId ? { ...item, status: "cancelled" } : item,
      ),
      alerts: [
        {
          id: uid("al"),
          kind: "cancel",
          title: "תור בוטל",
          body: `${client?.name ?? ""} · ${treatment?.name ?? ""} · ${formatWhen(appointment.start)}. ${policy}`,
          at: nowIso(),
          clientId: appointment.clientId,
          appointmentId,
        },
        ...data.alerts,
      ],
    },
    thread,
  )
}

export function markNoShow(data: AppData, appointmentId: string): AppData {
  const appointment = data.appointments.find((item) => item.id === appointmentId)
  if (!appointment || appointment.status === "cancelled" || appointment.status === "no_show") return data
  const client = clientOf(data, appointment.clientId)
  const treatment = treatmentOf(data, appointment.treatmentId)
  const thread = push(
    ensureThread(data, appointment.clientId),
    "bot",
    `סומנה אי הגעה לתור. לפי ההגדרות של הטיפול החיוב הוא ${formatMoney(treatment?.noShowFee ?? 0)}.`,
  )
  return putThread(
    {
      ...data,
      appointments: data.appointments.map((item) =>
        item.id === appointmentId ? { ...item, status: "no_show" } : item,
      ),
      alerts: [
        {
          id: uid("al"),
          kind: "cancel",
          title: "אי הגעה",
          body: `${client?.name ?? ""} · ${treatment?.name ?? ""} · חיוב ${formatMoney(treatment?.noShowFee ?? 0)}.`,
          at: nowIso(),
          clientId: appointment.clientId,
          appointmentId,
        },
        ...data.alerts,
      ],
    },
    thread,
  )
}

export function deliverClientReminder(data: AppData, appointmentId: string, kind: ReminderKind): AppData {
  const key = `${appointmentId}:client:${kind}`
  if (data.sentReminderIds.includes(key)) return data
  const appointment = data.appointments.find((item) => item.id === appointmentId)
  if (!appointment) return data
  const treatment = treatmentOf(data, appointment.treatmentId)
  let thread = ensureThread(data, appointment.clientId)
  if (kind === "week") {
    thread = push(
      thread,
      "bot",
      `תזכורת לתור: ${treatment?.name ?? "טיפול"} ב${calendarLabel(data, appointment.staffId)} ב${formatWhen(appointment.start)}.\nהאם תגיעי?`,
      [
        { id: `arrive-yes~${appointment.id}`, label: "כן, אני אגיע" },
        { id: `arrive-no~${appointment.id}`, label: "לא אגיע" },
      ],
    )
  } else if (kind === "day") {
    thread = push(
      thread,
      "bot",
      `תזכורת: ${treatment?.name ?? "הטיפול"} מחר בשעה ${formatTime(appointment.start)} ב${calendarLabel(data, appointment.staffId)}.`,
    )
  } else if (kind === "soon") {
    thread = push(
      thread,
      "bot",
      `עוד מעט נפגשים. ${treatment?.name ?? "הטיפול"} ב־${formatTime(appointment.start)}.\nאפשר לשלם עכשיו את יתרת הטיפול.`,
      [{ id: uid("b"), label: "לתשלום היתרה", href: `/pay/${appointment.id}?kind=balance` }],
    )
  } else if (kind === "healing") {
    if (!treatment?.sendHealingStages) return data
    const text = treatment.healingMessage.trim()
    if (!text) return data
    thread = push(thread, "bot", text)
  } else if (treatment) {
    if (!treatment.sendAftercare) return data
    const text = aftercareFor(data, treatment).trim()
    if (!text) return data
    thread = push(thread, "bot", text)
  }
  return putThread({ ...data, sentReminderIds: [...data.sentReminderIds, key] }, thread)
}

export function deliverStaffReminder(data: AppData, appointmentId: string, kind: "day" | "soon"): AppData {
  const key = `${appointmentId}:staff:${kind}`
  if (data.sentReminderIds.includes(key)) return data
  const appointment = data.appointments.find((item) => item.id === appointmentId)
  if (!appointment) return data
  const client = clientOf(data, appointment.clientId)
  const treatment = treatmentOf(data, appointment.treatmentId)
  return {
    ...data,
    sentReminderIds: [...data.sentReminderIds, key],
    alerts: [
      {
        id: uid("al"),
        kind: "reminder",
        title: kind === "day" ? "תזכורת ליום שלפני" : "תזכורת לפני הטיפול",
        body: `${calendarLabel(data, appointment.staffId)} · ${client?.name ?? ""} · ${treatment?.name ?? ""} · ${formatWhen(appointment.start)}`,
        at: nowIso(),
        clientId: appointment.clientId,
        appointmentId,
        href: treatment
          ? calendarLink(
              `${treatment.name} · ${client?.name ?? ""}`,
              appointment.start,
              appointment.durationMin || treatment.durationMin,
              calendarLabel(data, appointment.staffId),
            )
          : undefined,
      },
      ...data.alerts,
    ],
  }
}

export function deliverBirthday(data: AppData, clientId: string): AppData {
  const year = String(new Date().getFullYear())
  const key = `${clientId}:${year}`
  if (data.sentBirthdayIds.includes(key)) return data
  const thread = push(ensureThread(data, clientId), "bot", data.settings.birthdayMessage)
  return putThread({ ...data, sentBirthdayIds: [...data.sentBirthdayIds, key] }, thread)
}

export function deliverRetention(data: AppData, id: string, clientId: string, text: string): AppData {
  if (data.sentRetentionIds.includes(id)) return data
  const thread = push(
    ensureThread(data, clientId),
    "bot",
    `${text}\nאפשר לכתוב את שם הטיפול ונמשיך לקביעת תור.`,
  )
  return putThread({ ...data, sentRetentionIds: [...data.sentRetentionIds, id] }, { ...thread, step: "idle" })
}
