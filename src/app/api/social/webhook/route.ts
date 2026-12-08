import { zernioConfig } from "@/lib/zernio/config"
import { acceptsWebhook, applyConnection, takeEvent } from "@/lib/zernio/webhook"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const raw = await request.text()
  const signature = request.headers.get("x-zernio-signature") || request.headers.get("x-late-signature") || ""
  if (!acceptsWebhook(zernioConfig().webhookSecret, raw, signature)) {
    return new Response("invalid signature", { status: 401 })
  }
  let body: { id?: string; event?: string } = {}
  try {
    body = raw ? JSON.parse(raw) : {}
  } catch {
    return new Response("invalid json", { status: 400 })
  }
  const eventId = body.id || request.headers.get("x-zernio-event-id") || request.headers.get("x-late-event-id") || ""
  if (!(await takeEvent(eventId || `${body.event || "event"}:${raw.slice(0, 80)}`))) {
    return new Response(null, { status: 200 })
  }
  if (body.event === "profile.connected" || body.event === "account.connected" || body.event === "account.disconnected") {
    await applyConnection(body)
  }
  return new Response(null, { status: 200 })
}
