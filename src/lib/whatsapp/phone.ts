export function phoneKey(value: string) {
  let digits = String(value || "").replace(/\D/g, "")
  if (digits.startsWith("00")) digits = digits.slice(2)
  if (digits.startsWith("972")) return digits
  if (digits.startsWith("0")) return `972${digits.slice(1)}`
  if (digits.length === 9) return `972${digits}`
  return digits
}

export function whatsappAddress(value: string) {
  const key = phoneKey(value)
  return key ? `whatsapp:+${key}` : ""
}
