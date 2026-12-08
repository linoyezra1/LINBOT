import { calendarRecord } from "@/lib/whatsapp/clinic"
import { appointmentIcs } from "@/lib/whatsapp/ics"
import { formatDateIL, formatTimeIL } from "@/lib/whatsapp/time"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Params = { params: Promise<{ appointmentId: string }> }

export async function GET(request: Request, { params }: Params) {
  const { appointmentId } = await params
  let appointment: Awaited<ReturnType<typeof calendarRecord>> = null
  try {
    appointment = await calendarRecord(appointmentId)
  } catch (error) {
    console.error("[calendar]", error)
    return new Response("היומן לא זמין כרגע", { status: 500 })
  }
  if (!appointment) return new Response("התור לא נמצא", { status: 404 })
  const title = `${appointment.treatment.name} · ${appointment.clinic.name}`
  const description = `${appointment.client.name} · ${formatDateIL(appointment.start)} ${formatTimeIL(appointment.start)}`
  const location = appointment.clinic.address || appointment.clinic.name
  const url = new URL(request.url)
  if (url.searchParams.get("view") === "google") {
    const fmt = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")
    const end = new Date(appointment.start.getTime() + appointment.durationMin * 60000)
    const query = new URLSearchParams({
      action: "TEMPLATE",
      text: title,
      dates: `${fmt(appointment.start)}/${fmt(end)}`,
      details: description,
      location,
    })
    return Response.redirect(`https://calendar.google.com/calendar/render?${query.toString()}`)
  }
  return new Response(
    appointmentIcs({
      id: appointment.id,
      title,
      start: appointment.start,
      durationMin: appointment.durationMin,
      description,
      location,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `inline; filename="appointment-${appointment.id}.ics"`,
      },
    },
  )
}
