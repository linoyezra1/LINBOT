const ZONE = "Asia/Jerusalem"

export function formatDateIL(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date)
}

export function formatTimeIL(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date)
}

export function hoursUntil(start: Date, now = new Date()) {
  return (start.getTime() - now.getTime()) / 36e5
}

export function jerusalemParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date)
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || ""
  return {
    year: Number(pick("year")),
    month: Number(pick("month")),
    day: Number(pick("day")),
    hour: Number(pick("hour")),
    minute: Number(pick("minute")),
    weekday: pick("weekday"),
  }
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

export function jerusalemWeekday(date: Date) {
  return WEEKDAY_INDEX[jerusalemParts(date).weekday] ?? date.getDay()
}

export function zonedDate(year: number, month: number, day: number, hour: number, minute: number) {
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute))
  const parts = jerusalemParts(utcGuess)
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute)
  const wanted = Date.UTC(year, month - 1, day, hour, minute)
  return new Date(utcGuess.getTime() + (wanted - asUtc))
}
