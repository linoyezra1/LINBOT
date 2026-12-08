import type { AppointmentStatus, ProtocolKind } from "@/lib/types"
import { cn } from "@/lib/utils"

const STATUS: Record<AppointmentStatus, { label: string; className: string }> = {
  pending_declaration: { label: "ממתין להצהרה", className: "bg-warning/20 text-warning-foreground" },
  reserved: { label: "נשמר", className: "bg-primary/10 text-primary" },
  confirmed: { label: "אושרה הגעה", className: "bg-success/15 text-success" },
  completed: { label: "הושלם", className: "bg-secondary text-secondary-foreground" },
  cancelled: { label: "בוטל", className: "bg-destructive/10 text-destructive" },
  no_show: { label: "לא הגיעה", className: "bg-warning/20 text-warning-foreground" },
}

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  const item = STATUS[status]
  return (
    <span className={cn("inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium", item.className)}>
      {item.label}
    </span>
  )
}

export function seriesLabel(index: number, protocol: ProtocolKind) {
  if (protocol !== "micropigmentation") return "טיפול שוטף"
  if (index <= 1) return "טיפול ראשון"
  if (index === 2) return "טאץ׳-אפ"
  return "תיקון נוסף"
}

export const MEDIA_TONES = [
  "bg-[oklch(0.88_0.035_306)]",
  "bg-[oklch(0.82_0.045_306)]",
  "bg-[oklch(0.9_0.03_80)]",
  "bg-[oklch(0.84_0.04_30)]",
  "bg-[oklch(0.86_0.03_210)]",
  "bg-[oklch(0.8_0.04_320)]",
]
