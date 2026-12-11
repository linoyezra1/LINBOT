export const TREATMENT_SWATCHES = [
  { label: "ורוד", value: "#c45c7a" },
  { label: "סגול", value: "#7a5ea8" },
  { label: "אפרסק", value: "#d4844a" },
  { label: "ירוק", value: "#3d8f6e" },
  { label: "תכלת", value: "#3d78b4" },
  { label: "צהוב", value: "#c4962a" },
  { label: "לילך", value: "#a85a9a" },
  { label: "מנטה", value: "#2f8f86" },
] as const

const KNOWN: Record<string, string> = {
  "t-micro": "#c45c7a",
  "t-combo": "#7a5ea8",
  "t-powder": "#d4844a",
  "t-brows": "#3d8f6e",
  "t-lash": "#3d78b4",
}

export function defaultTreatmentColor(id: string) {
  if (KNOWN[id]) return KNOWN[id]
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return TREATMENT_SWATCHES[hash % TREATMENT_SWATCHES.length].value
}

export function treatmentColor(color: string | undefined, id: string) {
  const value = (color || "").trim()
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value.toLowerCase()
  return defaultTreatmentColor(id)
}

function channel(hex: string, index: number) {
  return Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16)
}

function mix(hex: string, toward: string, amount: number) {
  const parts = [0, 1, 2].map((index) => {
    const from = channel(hex, index)
    const to = channel(toward, index)
    return Math.round(from * amount + to * (1 - amount))
  })
  return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`
}

export function calendarPaint(color: string | undefined, id: string) {
  const ink = treatmentColor(color, id)
  return {
    ink,
    bg: mix(ink, "#ffffff", 0.28),
    soft: mix(ink, "#ffffff", 0.12),
    ring: mix(ink, "#ffffff", 0.5),
  }
}
