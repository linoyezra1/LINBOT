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
