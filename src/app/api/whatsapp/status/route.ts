import { emptyTwiml } from "@/lib/whatsapp/twilio"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function field(form: FormData, name: string) {
  const value = form.get(name)
  return typeof value === "string" ? value : ""
}

export async function POST(request: Request) {
  try {
    const form = await request.formData()
    console.log("[whatsapp:status]", {
      MessageSid: field(form, "MessageSid"),
      MessageStatus: field(form, "MessageStatus"),
      ErrorCode: field(form, "ErrorCode"),
      From: field(form, "From"),
      To: field(form, "To"),
    })
  } catch (error) {
    console.error("[whatsapp:status] formData failed", error)
  }
  return new Response(emptyTwiml(), {
    status: 200,
    headers: { "Content-Type": "text/xml" },
  })
}
