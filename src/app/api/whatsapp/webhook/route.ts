import { openingTwiml } from "@/lib/whatsapp/twilio"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function field(form: FormData, name: string) {
  const value = form.get(name)
  return typeof value === "string" ? value : ""
}

export async function POST(request: Request) {
  let From = ""
  let To = ""
  let Body = ""
  let ButtonPayload = ""
  let MediaUrl0 = ""
  try {
    const form = await request.formData()
    From = field(form, "From")
    To = field(form, "To")
    Body = field(form, "Body")
    ButtonPayload = field(form, "ButtonPayload")
    MediaUrl0 = field(form, "MediaUrl0")
  } catch (error) {
    console.error("[whatsapp:webhook] formData failed", error)
  }
  console.log("[whatsapp:webhook]", { From, To, Body, ButtonPayload, MediaUrl0 })
  return new Response(openingTwiml(), {
    status: 200,
    headers: { "Content-Type": "text/xml" },
  })
}
