import { whatsappAddress } from "@/lib/whatsapp/phone"
import { noteOutbound } from "@/lib/whatsapp/transcript"

export function publicOrigin() {
  return (process.env.PUBLIC_BASE_URL || "https://linbot.up.railway.app").replace(/\/$/, "")
}

// main_actions_menu: Hebrew list picker, user-initiated (no business approval).
export const MAIN_MENU_CONTENT_SID =
  process.env.TWILIO_MAIN_MENU_CONTENT_SID || "HXbd3f6d000c703c7331f8a2dda4720ef8"

const STALE_BOOKED_SIDS = new Set([
  "HX713abde7d39e23fd78e4f8fe91ce8ca5",
  "HX2680d6298bd8557f74d8e5619beccd10",
])

function contentSid(envValue: string | undefined, fallback: string, stale: Set<string> = new Set()) {
  const value = (envValue || "").trim()
  if (!value || stale.has(value)) {
    if (value && stale.has(value)) {
      console.warn("[whatsapp:template] stale content sid replaced", { stale: value, using: fallback })
    }
    return fallback
  }
  return value
}

// appointment_booked_confirmation: WhatsApp card, Hebrew, variables {{1}}..{{7}}.
export const BOOKED_CONTENT_SID = contentSid(
  process.env.TWILIO_CONTENT_APPOINTMENT_BOOKED,
  "HX4643ed474bddc7cbdfff385daaa9d2a5",
  STALE_BOOKED_SIDS,
)

// twilio_content_reminder_24h: Quick reply, Hebrew, variables {{1}}..{{5}}.
export const REMINDER_24H_CONTENT_SID = contentSid(
  process.env.TWILIO_CONTENT_REMINDER_24H,
  "HX0f62da9328dba17f45af964aa074f096",
)

// 2h reminder stays on the default text until TWILIO_CONTENT_REMINDER_2H is an approved SID.
export const REMINDER_2H_CONTENT_SID = (process.env.TWILIO_CONTENT_REMINDER_2H || "").trim()

// LINBOT Messaging Service SID
export const MESSAGING_SERVICE_SID =
  process.env.TWILIO_MESSAGING_SERVICE_SID || "MGebe24d2128702658c2e261eac46431c6"

export function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

export function twimlMessages(messages: string[]) {
  const body = messages
    .map((message) => `<Message>${escapeXml(message)}</Message>`)
    .join("")
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`
}

export function portfolioTwiml(intro: string, images: { title: string; url: string }[]) {
  const messages = [`<Message><Body>${escapeXml(intro)}</Body></Message>`]
  for (const image of images.slice(0, 8)) {
    if (!image.url) continue
    messages.push(`<Message><Body>${escapeXml(image.title || "תיק עבודות")}</Body><Media>${escapeXml(image.url)}</Media></Message>`)
  }
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${messages.join("")}</Response>`
}

export function emptyTwiml() {
  return `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`
}

export function menuFallbackTwiml(managerName: string) {
  return twimlMessages([
    `אפשר לבחור: קביעת תור חדש, התורים הקרובים שלי, ביטול או שינוי תור, תיק עבודות, או שאלה ל${managerName}. כתבי תפריט כדי לראות את האפשרויות שוב.`,
  ])
}

export type ContentSendResult = { ok: boolean; detail: string; status?: number; errorCode?: string }

export function twilioErrorParts(detail: string) {
  try {
    const json = JSON.parse(detail) as { code?: number; message?: string }
    return { errorCode: json.code ? String(json.code) : "", message: json.message || detail }
  } catch {
    const match = detail.match(/"code"\s*:\s*(\d+)/)
    return { errorCode: match?.[1] || "", message: detail }
  }
}

export function variablesRejected(detail: string) {
  return /21656|content variable|variables parameter/i.test(detail)
}

export function templateUnavailable(result: ContentSendResult) {
  return !result.ok && /63027|63016|21656|not approved|does not exist|missing content sid/i.test(`${result.errorCode || ""} ${result.detail}`)
}

export async function sendContentTemplate(input: {
  to: string
  contentSid: string
  variables: Record<string, string>
}): Promise<ContentSendResult> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID || ""
  const token = process.env.TWILIO_AUTH_TOKEN || ""
  const from = process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+972552636703"
  const to = whatsappAddress(input.to)
  if (!accountSid || !token || !input.contentSid || !to) {
    const detail = !input.contentSid ? "missing content sid" : "missing twilio credentials"
    console.log("[whatsapp:template] skipped", { to, contentSid: input.contentSid || "", reason: detail })
    return { ok: false, detail }
  }

  const fields: Record<string, string> = {
    To: to,
    From: from.startsWith("whatsapp:") ? from : whatsappAddress(from),
    ContentSid: input.contentSid,
  }
  if (MESSAGING_SERVICE_SID) fields.MessagingServiceSid = MESSAGING_SERVICE_SID

  if (Object.keys(input.variables).length) {
    fields.ContentVariables = JSON.stringify(input.variables)
  }

  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${accountSid}:${token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
  })
  if (!response.ok) {
    const detail = await response.text()
    const parts = twilioErrorParts(detail)
    console.error("[whatsapp:template] failed", {
      status: response.status,
      errorCode: parts.errorCode,
      contentSid: input.contentSid,
      from: fields.From,
      messagingServiceSid: fields.MessagingServiceSid || "",
      variables: input.variables,
      detail: parts.message.slice(0, 500),
    })
    return { ok: false, detail, status: response.status, errorCode: parts.errorCode }
  }
  return { ok: true, detail: "" }
}

export async function sendContentAttempts(input: {
  to: string
  contentSid: string
  attempts: Record<string, string>[]
}) {
  let last: ContentSendResult = { ok: false, detail: "" }
  for (const variables of input.attempts) {
    last = await sendContentTemplate({ to: input.to, contentSid: input.contentSid, variables })
    if (last.ok || !variablesRejected(last.detail)) return last
  }
  return last
}

export type ListItem = { id: string; title: string; description: string }

export function twilioAuth() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID || ""
  const token = process.env.TWILIO_AUTH_TOKEN || ""
  if (!accountSid || !token) return null
  return { accountSid, token, basic: `Basic ${Buffer.from(`${accountSid}:${token}`).toString("base64")}` }
}

export async function sendTextMessage(to: string, text: string) {
  const auth = twilioAuth()
  const address = whatsappAddress(to)
  const from = process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+972552636703"
  if (!auth || !address) return false
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${auth.accountSid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: auth.basic, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      From: from.startsWith("whatsapp:") ? from : whatsappAddress(from),
      To: address,
      Body: text,
    }),
  })
  if (!response.ok) {
    const detail = await response.text()
    const parts = twilioErrorParts(detail)
    console.error("[whatsapp:text] failed", {
      status: response.status,
      errorCode: parts.errorCode,
      to: address,
      detail: parts.message.slice(0, 500),
    })
  }
  return response.ok
}

export async function sendMediaMessage(to: string, text: string, mediaUrl: string) {
  const auth = twilioAuth()
  const address = whatsappAddress(to)
  const from = process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+972552636703"
  if (!auth || !address || !mediaUrl) return false
  const body = new URLSearchParams({
    From: from.startsWith("whatsapp:") ? from : whatsappAddress(from),
    To: address,
    Body: text,
    MediaUrl: mediaUrl,
  })
  const service = MESSAGING_SERVICE_SID
  if (service) body.set("MessagingServiceSid", service)
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${auth.accountSid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: auth.basic, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  })
  if (!response.ok) {
    const detail = await response.text()
    const parts = twilioErrorParts(detail)
    console.error("[whatsapp:media] failed", {
      status: response.status,
      errorCode: parts.errorCode,
      to: address,
      mediaUrl,
      detail: parts.message.slice(0, 500),
    })
  } else {
    console.log("[whatsapp:media] sent", { to: address, mediaUrl })
  }
  return response.ok
}

export async function sendListPicker(input: {
  to: string
  body: string
  button: string
  items: ListItem[]
  contentSid?: string
}) {
  const auth = twilioAuth()
  if (!auth) return false
  const items = input.items.slice(0, 10).map((item) => ({
    id: item.id.slice(0, 200),
    item: item.title.slice(0, 24),
    description: item.description.slice(0, 72),
  }))
  if (!items.length) return false

  // רשימה דינמית לא נשלחת כתפריט הראשי. בלי תבנית ייעודית הקורא שולח רשימה ממוספרת.
  if (!input.contentSid) return false
  const sent = (await sendContentTemplate({ to: input.to, contentSid: input.contentSid, variables: {} })).ok

  if (sent) {
    noteOutbound(
      input.to,
      [input.body, ...items.map((item) => `• ${item.item}${item.description ? ` — ${item.description}` : ""}`)].join("\n"),
    )
  }
  return sent
}