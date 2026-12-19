import { calendarRecord } from "@/lib/whatsapp/clinic"
import { appointmentIcs } from "@/lib/whatsapp/ics"
import { formatDateIL, formatTimeIL, jerusalemWeekday } from "@/lib/whatsapp/time"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Params = { params: Promise<{ appointmentId: string }> }

const HEBREW_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"]

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function calendarFields(appointment: NonNullable<Awaited<ReturnType<typeof calendarRecord>>>) {
  const managerName = appointment.clinic.managerName || process.env.CLINIC_MANAGER_NAME || "אורטל"
  const managerPhone = appointment.clinic.managerPhone || appointment.clinic.phone || ""
  const title = `תור - ${appointment.treatment.name}`
  const location = appointment.clinic.address || process.env.CLINIC_ADDRESS || appointment.clinic.name
  const description = [
    `טיפול: ${appointment.treatment.name}`,
    `לקוחה: ${appointment.client.name}`,
    `תאריך: ${formatDateIL(appointment.start)} ${formatTimeIL(appointment.start)}`,
    `מנהלת: ${managerName}`,
    managerPhone ? `טלפון: ${managerPhone}` : "",
  ]
    .filter(Boolean)
    .join("\n")
  return { title, location, description, managerName, managerPhone }
}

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
  const fields = calendarFields(appointment)
  const url = new URL(request.url)
  if (url.searchParams.get("view") === "google") {
    const fmt = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")
    const end = new Date(appointment.start.getTime() + appointment.durationMin * 60000)
    const query = new URLSearchParams({
      action: "TEMPLATE",
      text: fields.title,
      dates: `${fmt(appointment.start)}/${fmt(end)}`,
      details: fields.description,
      location: fields.location,
    })
    return Response.redirect(`https://calendar.google.com/calendar/render?${query.toString()}`)
  }
  if (url.searchParams.get("file") === "1") {
    return new Response(
      appointmentIcs({
        id: appointment.id,
        title: fields.title,
        start: appointment.start,
        durationMin: appointment.durationMin,
        description: fields.description,
        location: fields.location,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `attachment; filename="appointment-${appointment.id}.ics"`,
        },
      },
    )
  }
  const day = HEBREW_DAYS[jerusalemWeekday(appointment.start)] || ""
  const fileUrl = `/api/calendar/${encodeURIComponent(appointment.id)}?file=1`
  const googleUrl = `/api/calendar/${encodeURIComponent(appointment.id)}?view=google`
  const html = `<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>הוספה ליומן</title>
  <style>
    body { margin: 0; font-family: Assistant, Arial, sans-serif; background: #f7f4f8; color: #2b2430; }
    main { max-width: 32rem; margin: 0 auto; padding: 1.5rem; }
    .card { background: white; border: 1px solid #e6deea; border-radius: 1.25rem; padding: 1.25rem; }
    h1 { font-size: 1.4rem; margin: 0 0 .75rem; }
    p { line-height: 1.6; }
    a.btn { display: block; text-align: center; text-decoration: none; border-radius: .9rem; padding: .85rem 1rem; margin-top: .75rem; font-weight: 600; }
    .primary { background: #8d79b0; color: white; }
    .secondary { background: #f3eff3; color: #6d4c6b; }
    ol { padding-inline-start: 1.2rem; }
  </style>
</head>
<body>
  <main>
    <div class="card">
      <h1>הוספה ליומן</h1>
      <p><strong>${escapeHtml(fields.title)}</strong><br />יום ${escapeHtml(day)}, ${escapeHtml(formatDateIL(appointment.start))} בשעה ${escapeHtml(formatTimeIL(appointment.start))}<br />${escapeHtml(fields.location)}</p>
      <a class="btn primary" href="${fileUrl}">הורדת קובץ היומן</a>
      <a class="btn secondary" href="${googleUrl}">פתיחה ביומן Google</a>
      <p>בנייד: אחרי ההורדה לחצי על הקובץ ובחרי להוסיף ליומן.</p>
      <p>במחשב: פתחי את הקובץ שהורד, או ייבאי אותו מתוך יומן Google, Outlook או יומן המחשב.</p>
      <ol>
        <li>לחצי על «הורדת קובץ היומן».</li>
        <li>פתחי את הקובץ מההורדות.</li>
        <li>אשרי שמירה ביומן.</li>
      </ol>
    </div>
  </main>
</body>
</html>`
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } })
}
