import { sweepReminders } from "@/lib/whatsapp/clinic"
import { menuFallbackTwiml } from "@/lib/whatsapp/content"
import { replyToWhatsapp } from "@/lib/whatsapp/inbound"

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
  let ButtonText = ""
  let ListId = ""
  let MediaUrl0 = ""
  try {
    const form = await request.formData()
    From = field(form, "From")
    To = field(form, "To")
    Body = field(form, "Body")
    ButtonPayload = field(form, "ButtonPayload")
    ButtonText = field(form, "ButtonText")
    ListId = field(form, "ListId")
    MediaUrl0 = field(form, "MediaUrl0")
  } catch (error) {
    console.error("[whatsapp:webhook] formData failed", error)
  }
  console.log("[whatsapp:webhook]", { From, To, Body, ButtonPayload, ButtonText, ListId, MediaUrl0 })
  let xml = menuFallbackTwiml(process.env.CLINIC_MANAGER_NAME || "אורטל")
  try {
    xml = await replyToWhatsapp({
      from: From,
      to: To,
      body: Body,
      buttonPayload: ButtonPayload,
      buttonText: ButtonText,
      listId: ListId,
      mediaUrl: MediaUrl0,
    })
    await sweepReminders()
  } catch (error) {
    console.error("[whatsapp:webhook] reply failed", error)
  }
  return new Response(xml, {
    status: 200,
    headers: { "Content-Type": "text/xml" },
  })
}
