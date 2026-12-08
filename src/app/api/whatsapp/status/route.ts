import { emptyTwiml, readTwilioFields, twimlResponse } from "@/lib/whatsapp/twilio"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const fields = await readTwilioFields(request)
  console.log("[whatsapp:status]", {
    MessageSid: fields.MessageSid || "",
    MessageStatus: fields.MessageStatus || "",
    ErrorCode: fields.ErrorCode || "",
    From: fields.From || "",
    To: fields.To || "",
  })
  return twimlResponse(emptyTwiml())
}
