import type { DeclarationItem, ProtocolContent, ProtocolKind, ScreeningQuestion } from "@/lib/types"

export type TreatmentProtocolFields = {
  screening: ScreeningQuestion[]
  screeningStopMessage: string
  declarationIntro: string
  declarationItems: DeclarationItem[]
  healingMessage: string
  aftercareMessage: string
}

export function protocolFieldsFromGlobal(
  kind: ProtocolKind,
  protocols: ProtocolContent,
  existing?: Partial<TreatmentProtocolFields>,
): TreatmentProtocolFields {
  const micro = kind === "micropigmentation"
  return {
    screening: Array.isArray(existing?.screening) ? existing.screening : micro ? protocols.screening.map((item) => ({ ...item })) : [],
    screeningStopMessage: typeof existing?.screeningStopMessage === "string" ? existing.screeningStopMessage : micro ? protocols.screeningStopMessage : "",
    declarationIntro: typeof existing?.declarationIntro === "string" ? existing.declarationIntro : micro ? protocols.declarationIntro : "",
    declarationItems: Array.isArray(existing?.declarationItems)
      ? existing.declarationItems
      : micro
        ? protocols.declarationItems.map((item) => ({ ...item }))
        : [],
    healingMessage: typeof existing?.healingMessage === "string" ? existing.healingMessage : micro ? protocols.healingStages : "",
    aftercareMessage:
      typeof existing?.aftercareMessage === "string" ? existing.aftercareMessage : micro ? protocols.aftercareMicro : protocols.aftercareRegular,
  }
}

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
