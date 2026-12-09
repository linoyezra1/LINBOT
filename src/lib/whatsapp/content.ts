import { whatsappAddress } from "@/lib/whatsapp/phone"
import { noteOutbound } from "@/lib/whatsapp/transcript"

export function publicOrigin() {
  return (process.env.PUBLIC_BASE_URL || "https://linbot.up.railway.app").replace(/\/$/, "")
}

// main_actions_menu: Hebrew list picker, user-initiated (no business approval).
export const MAIN_MENU_CONTENT_SID = process.env.TWILIO_MAIN_MENU_CONTENT_SID || "HX48a34d7f5f4b582bc79094e82476f924"

// appointment_booked_confirmation: approved Utility WhatsApp card, business-initiated.
export const BOOKED_CONTENT_SID = process.env.TWILIO_CONTENT_APPOINTMENT_BOOKED || "HX713abde7d39e23fd78e4f8fe91ce8ca5"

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

export type ContentSendResult = { ok: boolean; detail: string }

export function variablesRejected(detail: string) {
  return /21656|content variable|variables parameter/i.test(detail)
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
    From: from.startsWith("whatsapp:") ? from : whatsappAddress(from),
    To: to,
    ContentSid: input.contentSid,
  }
  if (Object.keys(input.variables).length) fields.ContentVariables = JSON.stringify(input.variables)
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
    console.error("[whatsapp:template] failed", response.status, detail.slice(0, 500))
    return { ok: false, detail }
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

function twilioAuth() {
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
  return response.ok
}

export async function sendListPicker(input: { to: string; body: string; button: string; items: ListItem[] }) {
  const auth = twilioAuth()
  if (!auth) return false
  const items = input.items.slice(0, 10).map((item) => ({
    id: item.id.slice(0, 200),
    item: item.title.slice(0, 24),
    description: item.description.slice(0, 72),
  }))
  if (!items.length) return false
  const created = await fetch("https://content.twilio.com/v1/Content", {
    method: "POST",
    headers: { Authorization: auth.basic, "Content-Type": "application/json" },
    body: JSON.stringify({
      friendly_name: `linbot_list_${Date.now()}`,
      language: "he",
      types: {
        "twilio/list-picker": {
          body: input.body.slice(0, 1024),
          button: input.button.slice(0, 20),
          items,
        },
      },
    }),
  })
  if (!created.ok) {
    console.error("[whatsapp:list] create failed", created.status, (await created.text()).slice(0, 400))
    return false
  }
  const json = (await created.json()) as { sid?: string }
  if (!json.sid) return false
  const sent = (await sendContentTemplate({ to: input.to, contentSid: json.sid, variables: {} })).ok
  if (sent) {
    noteOutbound(
      input.to,
      [input.body, ...items.map((item) => `• ${item.item}${item.description ? ` — ${item.description}` : ""}`)].join("\n"),
    )
  }
  return sent
}
