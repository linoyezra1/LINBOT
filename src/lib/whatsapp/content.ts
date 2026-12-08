import { whatsappAddress } from "@/lib/whatsapp/phone"

export function publicOrigin() {
  return (process.env.PUBLIC_BASE_URL || "https://linbot.up.railway.app").replace(/\/$/, "")
}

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

const OPENING =
  "היי, כאן סטודיו לין. אפשר לשאול מה המחיר, או לכתוב את שם הטיפול שתרצי לקבוע."

export function openingTwiml() {
  return twimlMessages([OPENING])
}

export async function sendContentTemplate(input: {
  to: string
  contentSid: string
  variables: Record<string, string>
}) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID || ""
  const token = process.env.TWILIO_AUTH_TOKEN || ""
  const from = process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+972552636703"
  const to = whatsappAddress(input.to)
  if (!accountSid || !token || !input.contentSid || !to) {
    console.log("[whatsapp:template] skipped", {
      to,
      contentSid: input.contentSid || "",
      reason: !input.contentSid ? "missing content sid" : "missing twilio credentials",
    })
    return false
  }
  const body = new URLSearchParams({
    From: from.startsWith("whatsapp:") ? from : whatsappAddress(from),
    To: to,
    ContentSid: input.contentSid,
    ContentVariables: JSON.stringify(input.variables),
  })
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${accountSid}:${token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  })
  if (!response.ok) {
    const detail = await response.text()
    console.error("[whatsapp:template] failed", response.status, detail.slice(0, 500))
    return false
  }
  return true
}
