import { clinicFeed, saveSyncedAppointment, saveTreatmentCatalog, type AppointmentSync } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const tenantId = new URL(request.url).searchParams.get("tenantId") || "clinic-lin"
  try {
    return Response.json(await clinicFeed(tenantId))
  } catch (error) {
    console.error("[clinic:feed]", error)
    return Response.json({ appointments: [], notices: [] })
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as (AppointmentSync & {
    treatments?: AppointmentSync["treatment"][]
    calendars?: { id: string; name: string; phone?: string; treatmentIds: string[] }[]
  }) | null
  if (Array.isArray(body?.treatments) && !body.appointment?.id) {
    try {
      await saveTreatmentCatalog({
        tenantId: body.tenantId || "clinic-lin",
        studioName: body.studioName,
        hours: body.hours,
        treatments: body.treatments,
        calendars: body.calendars,
      })
      return Response.json({ ok: true })
    } catch (error) {
      console.error("[clinic:catalog]", error)
      return Response.json({ error: "מסד הנתונים לא זמין." }, { status: 500 })
    }
  }
  if (!body?.appointment?.id || !body.client?.id || !body.treatment?.id) {
    return Response.json({ error: "חסרים פרטי תור." }, { status: 400 })
  }
  try {
    const saved = await saveSyncedAppointment({ ...body, tenantId: body.tenantId || "clinic-lin" })
    return Response.json({ ok: true, id: saved?.id || body.appointment.id })
  } catch (error) {
    console.error("[clinic:sync]", error)
    return Response.json({ error: "מסד הנתונים לא זמין." }, { status: 500 })
  }
}
