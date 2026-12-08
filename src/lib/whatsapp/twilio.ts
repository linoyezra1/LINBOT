const OPENING =
  "היי, כאן סטודיו לין. אפשר לשאול מה המחיר, או לכתוב את שם הטיפול שתרצי לקבוע."

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

export function openingTwiml() {
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(OPENING)}</Message></Response>`
}

export function emptyTwiml() {
  return `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`
}

export function twimlResponse(xml: string) {
  return new Response(xml, {
    status: 200,
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  })
}

export async function readTwilioFields(request: Request) {
  const contentType = request.headers.get("content-type") || ""
  try {
    if (contentType.includes("application/json")) {
      const json = (await request.json()) as Record<string, unknown>
      return Object.fromEntries(Object.entries(json).map(([key, value]) => [key, String(value ?? "")]))
    }
    const form = await request.formData()
    return Object.fromEntries([...form.entries()].map(([key, value]) => [key, String(value)]))
  } catch {
    return {}
  }
}
