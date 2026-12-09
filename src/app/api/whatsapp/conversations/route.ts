import { conversationThreads } from "@/lib/whatsapp/transcript"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const tenantId = new URL(request.url).searchParams.get("tenantId") || "clinic-lin"
  try {
    const threads = await conversationThreads(tenantId)
    return Response.json({ threads })
  } catch (error) {
    console.error("[whatsapp:conversations]", error)
    return Response.json({ error: "השיחות לא זמינות כרגע.", threads: [] }, { status: 500 })
  }
}
