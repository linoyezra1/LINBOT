import type { DeclarationItem, ProtocolContent, ProtocolKind, ScreeningQuestion } from "@/lib/types"

export const DEFAULT_DECLARATION_INTRO = [
  "שלום,",
  "לפני קביעת התור, חשוב לעבור על הצהרת הבריאות הבאה. שימי לב: ניתן יהיה לקבוע את התור רק לאחר אישור ההצהרה.",
  "",
  "לצורך התאמת הטיפול ושמירה על בטיחותך, אנא השיבי האם אחד מהסעיפים הבאים רלוונטי עבורך:",
].join("\n")

export const PREVIOUS_DECLARATION_INTRO =
  "שלום,\nלצורך התאמת הטיפול ושמירה על בטיחותך, אנא השיבי האם אחד מהסעיפים הבאים רלוונטי עבורך:"

export const DEFAULT_DECLARATION_CLOSING =
  'אם אחד מהסעיפים רלוונטי אלייך, צייני אותו. אם אף סעיף לא רלוונטי — כתבי "מאשרת", ורק לאחר מכן נוכל להמשיך ולקבוע את התור.'

export const DEFAULT_DECLARATION_ITEMS: DeclarationItem[] = [
  { id: "d-preg", text: "הריון או הנקה", blocking: true, keywords: "הריון, הנקה, מניקה" },
  { id: "d-sugar", text: "סוכרת", blocking: true, keywords: "סוכרת" },
  { id: "d-auto", text: "מחלות אוטואימוניות", blocking: true, keywords: "אוטואימונ" },
  { id: "d-blood", text: "נטילת תרופות לדילול דם", blocking: true, keywords: "דילול, מדלל, קרישה, אספירין" },
  { id: "d-allergy", text: "אלרגיות לתרופות, חומרי הרדמה או פיגמנטים", blocking: true, keywords: "אלרגי, אלרגיה" },
  { id: "d-keloid", text: "נטייה להצטלקות קלואידית", blocking: true, keywords: "קלואיד, הצטלקות" },
  { id: "d-skin", text: "מחלות עור פעילות באזור הטיפול (פסוריאזיס, אקזמה, דרמטיטיס וכדומה)", blocking: true, keywords: "פסוריאזיס, אקזמה, דרמטיטיס" },
  { id: "d-wound", text: "פצעים, גירויים, דלקות או זיהומים באזור הגבות", blocking: true, keywords: "פצע, גירוי, דלקת, זיהום" },
  { id: "d-acc", text: "טיפול ברואקוטן במהלך 12 החודשים האחרונים", blocking: true, keywords: "רואקוטן, אקוטן" },
  { id: "d-onco", text: "טיפולים אונקולוגיים (כימותרפיה/הקרנות)", blocking: true, keywords: "כימותרפיה, הקרנות, אונקולוג" },
  { id: "d-epi", text: "אפילפסיה", blocking: true, keywords: "אפילפס" },
  { id: "d-heart", text: "מחלות לב או מצבים רפואיים משמעותיים אחרים", blocking: true, keywords: "מחלת לב, מחלות לב, בעיות לב" },
  { id: "d-inject", text: "בוטוקס, חומצה היאלורונית או טיפולים אסתטיים באזור הטיפול במהלך 4 השבועות האחרונים", blocking: true, keywords: "בוטוקס, היאלורונ" },
]

export type TreatmentProtocolFields = {
  screening: ScreeningQuestion[]
  screeningStopMessage: string
  declarationIntro: string
  declarationClosing: string
  declarationItems: DeclarationItem[]
  healingMessage: string
  aftercareMessage: string
}

function declarationIntroOf(existing: string | undefined, fallback: string) {
  const text = typeof existing === "string" ? existing.trim() : ""
  if (!text || text === PREVIOUS_DECLARATION_INTRO) return fallback
  return existing || fallback
}

export function protocolFieldsFromGlobal(
  kind: ProtocolKind,
  protocols: ProtocolContent,
  existing?: Partial<TreatmentProtocolFields> & { requiresHealthDeclaration?: boolean },
): TreatmentProtocolFields {
  const micro = kind === "micropigmentation"
  const needsDeclaration = micro || existing?.requiresHealthDeclaration === true
  const defaultIntro = protocols.declarationIntro || DEFAULT_DECLARATION_INTRO
  const defaultItems = protocols.declarationItems.length ? protocols.declarationItems : DEFAULT_DECLARATION_ITEMS
  return {
    screening: Array.isArray(existing?.screening) ? existing.screening : micro ? protocols.screening.map((item) => ({ ...item })) : [],
    screeningStopMessage: typeof existing?.screeningStopMessage === "string" ? existing.screeningStopMessage : micro ? protocols.screeningStopMessage : "",
    declarationIntro: declarationIntroOf(existing?.declarationIntro, needsDeclaration ? defaultIntro : ""),
    declarationClosing:
      typeof existing?.declarationClosing === "string" && existing.declarationClosing.trim()
        ? existing.declarationClosing
        : needsDeclaration
          ? DEFAULT_DECLARATION_CLOSING
          : "",
    declarationItems: Array.isArray(existing?.declarationItems) && existing.declarationItems.length
      ? existing.declarationItems
      : needsDeclaration
        ? defaultItems.map((item) => ({ ...item }))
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
