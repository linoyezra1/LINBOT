export function defaultCancellationFeeText(hours: number, amount: number) {
  const windowHours = Number.isFinite(hours) && hours > 0 ? hours : 24
  const fee = Number.isFinite(amount) && amount > 0 ? amount : 0
  return `ביטול או שינוי תור פחות מ-${windowHours} שעות לפני המועד כרוך בדמי ביטול של ${fee} ש״ח`
}

export function cancellationFeeTextOf(input: { cancellationWindowHours?: number; noShowFee?: number; cancellationFeeText?: string }) {
  const text = String(input.cancellationFeeText || "").trim()
  if (text) return text
  return defaultCancellationFeeText(input.cancellationWindowHours ?? 24, input.noShowFee ?? 0)
}
