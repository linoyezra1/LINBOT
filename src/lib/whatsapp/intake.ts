import {
  DEFAULT_DECLARATION_CLOSING,
  DEFAULT_DECLARATION_INTRO,
  DEFAULT_DECLARATION_ITEMS,
} from "@/lib/treatment-policy"

export type ScreeningQuestion = { id?: string; question: string; blockingAnswer: "yes" | "no" }
export type DeclarationItem = { id?: string; text: string; blocking: boolean; keywords: string }

export type TreatmentProtocol = {
  protocol: string
  screening: ScreeningQuestion[]
  screeningStopMessage: string
  declarationIntro: string
  declarationClosing: string
  declarationItems: DeclarationItem[]
}

export function parseProtocol(raw: string | null | undefined): TreatmentProtocol {
  try {
    const json = JSON.parse(raw || "{}") as Partial<TreatmentProtocol>
    return {
      protocol: json.protocol === "micropigmentation" ? "micropigmentation" : "regular",
      screening: Array.isArray(json.screening) ? json.screening.filter((item) => item?.question?.trim()) : [],
      screeningStopMessage: String(json.screeningStopMessage || ""),
      declarationIntro: String(json.declarationIntro || ""),
      declarationClosing: String(json.declarationClosing || ""),
      declarationItems: Array.isArray(json.declarationItems) ? json.declarationItems.filter((item) => item?.text?.trim()) : [],
    }
  } catch {
    return { protocol: "regular", screening: [], screeningStopMessage: "", declarationIntro: "", declarationClosing: "", declarationItems: [] }
  }
}

export function withDefaultDeclaration(protocol: TreatmentProtocol, required: boolean): TreatmentProtocol {
  if (!required && !protocol.declarationItems.length && !protocol.declarationIntro.trim()) return protocol
  return {
    ...protocol,
    declarationIntro: protocol.declarationIntro.trim() || DEFAULT_DECLARATION_INTRO,
    declarationClosing: protocol.declarationClosing.trim() || DEFAULT_DECLARATION_CLOSING,
    declarationItems: protocol.declarationItems.length ? protocol.declarationItems : DEFAULT_DECLARATION_ITEMS.map((item) => ({ ...item })),
  }
}

export function declarationMessage(name: string, protocol: TreatmentProtocol) {
  const filled = withDefaultDeclaration(protocol, true)
  const items = filled.declarationItems.map((item) => `□ ${item.text}`).join("\n")
  return [filled.declarationIntro.trim(), items, filled.declarationClosing.trim() || DEFAULT_DECLARATION_CLOSING]
    .filter(Boolean)
    .join("\n")
}

function keywordMentioned(text: string, key: string) {
  let from = 0
  while (from < text.length) {
    const index = text.indexOf(key, from)
    if (index < 0) return false
    const before = text.slice(Math.max(0, index - 14), index)
    if (!/(?:אין|לא|בלי|ללא)(?:\s+\S{1,10}){0,2}\s*$/.test(before)) return true
    from = index + key.length
  }
  return false
}

export function blockingDeclarations(text: string, items: DeclarationItem[]) {
  return items.filter((item) => {
    if (!item.blocking) return false
    const keys = item.keywords.split(",").map((part) => part.trim()).filter(Boolean)
    return keys.some((key) => keywordMentioned(text, key)) || (item.text.length > 1 && keywordMentioned(text, item.text))
  })
}

export function protocolJsonOf(input: {
  protocol?: string
  screening?: ScreeningQuestion[]
  screeningStopMessage?: string
  declarationIntro?: string
  declarationClosing?: string
  declarationItems?: DeclarationItem[]
}) {
  if (!input.protocol && !input.screening && !input.declarationItems && !input.declarationIntro && !input.declarationClosing) return ""
  return JSON.stringify({
    protocol: input.protocol === "micropigmentation" ? "micropigmentation" : "regular",
    screening: input.screening || [],
    screeningStopMessage: input.screeningStopMessage || "",
    declarationIntro: input.declarationIntro || "",
    declarationClosing: input.declarationClosing || "",
    declarationItems: input.declarationItems || [],
  })
}
