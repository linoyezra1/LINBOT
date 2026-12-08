import { sweepReminders } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET || ""
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 })
  }
  try {
    await sweepReminders()
    return Response.json({ ok: true })
  } catch (error) {
    console.error("[whatsapp:reminders]", error)
    return Response.json({ error: "reminders failed" }, { status: 500 })
  }
}
