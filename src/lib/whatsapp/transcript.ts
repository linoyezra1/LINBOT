import { AsyncLocalStorage } from "node:async_hooks"
import { prisma } from "@/lib/prisma"
import { phoneKey } from "@/lib/whatsapp/phone"

type Line = { direction: "in" | "out"; body: string }
type Turn = { clientId: string; tenantId: string; phoneKey: string; lines: Line[] }

const turns = new AsyncLocalStorage<Turn>()

const CHOICES: Record<string, string> = {
  MENU_BOOK_APPOINTMENT: "קביעת תור חדש",
  MENU_MY_APPOINTMENTS: "התורים הקרובים שלי",
  MENU_CANCEL_RESCHEDULE: "ביטול או שינוי תור",
  MENU_ASK_MANAGER: "שאלה למנהלת",
  MENU_PORTFOLIO: "אשמח לראות תיק עבודות",
  CONFIRM_APPOINTMENT: "מאשרת הגעה",
  CONFIRM_APPOINTMEN: "מאשרת הגעה",
  RESCHEDULE_APPOINTMENT: "מבקשת להזיז / לבטל",
  KEEP_APPOINTMENT: "להשאיר",
  ACCEPT_CANCELLATION_FEE: "להמשיך",
}

export function customerLine(input: { body: string; buttonPayload: string; buttonText: string; listId: string; mediaUrl?: string }) {
  const choice = input.listId || input.buttonPayload
  const label = input.buttonText || CHOICES[choice] || ""
  const text = label || input.body
  const parts = [text.trim()]
  if (input.mediaUrl) parts.push("נשלחה מדיה")
  return parts.filter(Boolean).join("\n")
}

export function twimlBodies(xml: string) {
  const bodies: string[] = []
  const messages = xml.matchAll(/<Message>([\s\S]*?)<\/Message>/g)
  for (const message of messages) {
    const chunk = message[1]
    const body = chunk.match(/<Body>([\s\S]*?)<\/Body>/)
    const media = chunk.match(/<Media>([\s\S]*?)<\/Media>/)
    const text = unescapeXml(body ? body[1] : chunk.replace(/<[^>]+>/g, ""))
    const url = media ? unescapeXml(media[1]) : ""
    const line = [text.trim(), url.trim()].filter(Boolean).join("\n")
    if (line) bodies.push(line)
  }
  return bodies
}

function unescapeXml(value: string) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&")
}

export async function withTranscript<T>(client: { id: string; tenantId: string; phone: string }, run: () => Promise<T>) {
  const turn: Turn = { clientId: client.id, tenantId: client.tenantId, phoneKey: phoneKey(client.phone), lines: [] }
  try {
    return await turns.run(turn, run)
  } finally {
    if (turn.lines.length) {
      const start = Date.now()
      await prisma.clinicMessage
        .createMany({
          data: turn.lines.map((line, index) => ({
            tenantId: turn.tenantId,
            clientId: turn.clientId,
            direction: line.direction,
            body: line.body.slice(0, 4000),
            createdAt: new Date(start + index),
          })),
        })
        .catch((error) => console.error("[whatsapp:transcript]", error))
    }
  }
}

export function noteInbound(body: string) {
  const turn = turns.getStore()
  const text = body.trim()
  if (turn && text) turn.lines.push({ direction: "in", body: text })
}

export function noteOutbound(to: string, body: string) {
  const turn = turns.getStore()
  const text = body.trim()
  if (!turn || !text) return
  const target = phoneKey(to)
  if (target && target !== turn.phoneKey) return
  turn.lines.push({ direction: "out", body: text })
}

export async function saveOutbound(client: { id: string; tenantId: string }, body: string) {
  const text = body.trim()
  if (!text) return
  await prisma.clinicMessage
    .create({
      data: { tenantId: client.tenantId, clientId: client.id, direction: "out", body: text.slice(0, 4000) },
    })
    .catch((error) => console.error("[whatsapp:transcript]", error))
}

export async function conversationThreads(tenantId: string) {
  const [clients, messages] = await Promise.all([
    prisma.clinicClient.findMany({ where: { tenantId }, orderBy: { updatedAt: "desc" } }),
    prisma.clinicMessage.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" }, take: 4000 }),
  ])
  const grouped = new Map<string, typeof messages>()
  for (const message of messages) {
    const rows = grouped.get(message.clientId) || []
    rows.push(message)
    grouped.set(message.clientId, rows)
  }
  return clients
    .filter((client) => grouped.has(client.id))
    .map((client) => ({
      clientId: client.id,
      name: client.name,
      phone: client.phone,
      messages: (grouped.get(client.id) || []).map((message) => ({
        id: message.id,
        direction: message.direction,
        body: message.body,
        at: message.createdAt.toISOString(),
      })),
    }))
    .sort((a, b) => (b.messages.at(-1)?.at || "").localeCompare(a.messages.at(-1)?.at || ""))
}
