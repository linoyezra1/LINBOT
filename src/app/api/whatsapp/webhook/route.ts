import { sweepReminders } from "@/lib/whatsapp/clinic"
import { twimlMessages } from "@/lib/whatsapp/content"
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
  let ListTitle = ""
  let InteractiveData = ""
  let MediaUrl0 = ""
  try {
    const form = await request.formData()
    From = field(form, "From")
    To = field(form, "To")
    Body = field(form, "Body")
    ButtonPayload = field(form, "ButtonPayload")
    ButtonText = field(form, "ButtonText")
    ListId = field(form, "ListId")
    ListTitle = field(form, "ListTitle")
    InteractiveData = field(form, "InteractiveData")
    MediaUrl0 = field(form, "MediaUrl0")
  } catch (error) {
    console.error("[whatsapp:webhook] formData failed", error)
  }
  console.log("[whatsapp:webhook]", { From, To, Body, ButtonPayload, ButtonText, ListId, ListTitle, InteractiveData, MediaUrl0 })
  let xml = twimlMessages(["משהו השתבש אצלי. כתבי תפריט ונמשיך."])
  try {
    xml = await replyToWhatsapp({
      from: From,
      to: To,
      body: Body,
      buttonPayload: ButtonPayload,
      buttonText: ButtonText,
      listId: ListId,
      listTitle: ListTitle,
      interactive: InteractiveData,
      mediaUrl: MediaUrl0,
    })
  } catch (error) {
    console.error("[whatsapp:webhook] reply failed", error)
    xml = twimlMessages(["משהו השתבש אצלי. כתבי תפריט ונמשיך."])
  }
  try {
    await sweepReminders()
  } catch (error) {
    console.error("[whatsapp:reminders] sweep failed", error)
  }
  return new Response(xml, {
    status: 200,
    headers: { "Content-Type": "text/xml" },
  })
}
