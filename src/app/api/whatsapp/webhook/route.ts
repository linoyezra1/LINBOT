import { openingTwiml, readTwilioFields, twimlResponse } from "@/lib/whatsapp/twilio"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const fields = await readTwilioFields(request)
  const From = fields.From || ""
  const To = fields.To || ""
  const Body = fields.Body || ""
  const ButtonPayload = fields.ButtonPayload || ""
  const MediaUrl0 = fields.MediaUrl0 || ""
  console.log("[whatsapp:webhook]", { From, To, Body, ButtonPayload, MediaUrl0 })
  return twimlResponse(openingTwiml())
}
