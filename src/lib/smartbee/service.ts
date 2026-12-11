const TOKEN_REFRESH_WINDOW_MS = 60 * 60 * 1000
const REQUEST_TIMEOUT_MS = 20_000
const POLL_LIMIT_MS = 120_000
const POLL_MAX_WAIT_MS = 30_000

type CachedToken = { token: string; expirationUtcDate: string }

const globalCache = globalThis as unknown as {
  smartbeeToken?: CachedToken | null
  smartbeeLogin?: Promise<string> | null
}

export class SmartBeeError extends Error {
  status: number
  resultCodeId?: number
  validationErrors?: unknown
  retrySameId: boolean

  constructor(
    message: string,
    options: { status: number; resultCodeId?: number; validationErrors?: unknown; retrySameId: boolean },
  ) {
    super(message)
    this.name = "SmartBeeError"
    this.status = options.status
    this.resultCodeId = options.resultCodeId
    this.validationErrors = options.validationErrors
    this.retrySameId = options.retrySameId
  }
}

export type ReceiptDocType = "Receipt" | "ReceiptRefund"

export type ReceiptCustomer = {
  name: string
  mainPhone?: string
  email?: string
  providerCustomerId?: string
  seconderyPhone?: string
}

export type ReceiptPayment =
  | { method: "credit"; creditCardType?: string; cardNumber: string; sum: number; installmentsNumber?: number; creditDealType?: string }
  | { method: "cash"; sum: number }
  | { method: "wire"; sum: number; accountNumber: string; branchName: string; referenceNum: string }
  | { method: "check"; sum: number; checkId: string; accountNumber: string }
  | { method: "other"; sum: number; description: string }

export type ReceiptDraft = {
  providerMsgId: string
  providerMsgReferenceId?: string
  docType?: ReceiptDocType
  customer: ReceiptCustomer
  description: string
  quantity?: number
  pricePerUnit: number
  payment: ReceiptPayment
  comments?: string
}

export type IssuedDocument = {
  resultCodeId: number
  apiMessageId: string
  documentId: string
  documentIndex: number | null
  linkToOriginal: string
  linkToCopy: string
  draftDocumentId: string
  validationErrors: unknown
}

type Envelope = {
  resultCodeId?: number
  result?: unknown
  validationErrors?: unknown
  message?: string
}

export function smartbeeConfig() {
  return {
    baseUrl: (process.env.SMARTBEE_BASE_URL || "https://test.smartbee.co.il/api/v1").replace(/\/$/, ""),
    clientId: process.env.SMARTBEE_CLIENT_ID || "",
    password: process.env.SMARTBEE_PASSWORD || "",
    providerUserToken: process.env.SMARTBEE_PROVIDER_USER_TOKEN || "",
  }
}

export function smartbeeReady() {
  const config = smartbeeConfig()
  return Boolean(config.clientId && config.password && config.providerUserToken)
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function tokenIsFresh(expirationUtcDate: string) {
  const expires = new Date(expirationUtcDate).getTime()
  return Number.isFinite(expires) && expires - Date.now() > TOKEN_REFRESH_WINDOW_MS
}

async function login() {
  const { baseUrl, clientId, password } = smartbeeConfig()
  if (!clientId || !password) {
    throw new SmartBeeError("חסרים פרטי SmartBee בשרת.", { status: 500, retrySameId: false })
  }
  let response: Response
  try {
    response = await fetch(`${baseUrl}/login/authenticate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, password }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch {
    throw new SmartBeeError("אין כרגע קשר ל-SmartBee.", { status: 503, retrySameId: true })
  }
  if (response.status === 400) {
    throw new SmartBeeError("פרטי ההתחברות ל-SmartBee שגויים.", { status: 400, retrySameId: false })
  }
  if (!response.ok) {
    throw new SmartBeeError("ההתחברות ל-SmartBee נכשלה.", { status: response.status, retrySameId: response.status === 503 })
  }
  const body = (await response.json()) as { token?: string; expirationUtcDate?: string }
  if (!body.token || !body.expirationUtcDate) {
    throw new SmartBeeError("תשובת ההתחברות ל-SmartBee לא תקינה.", { status: 502, retrySameId: false })
  }
  globalCache.smartbeeToken = { token: body.token, expirationUtcDate: body.expirationUtcDate }
  return body.token
}

export async function getSmartBeeToken(force = false) {
  const cached = globalCache.smartbeeToken
  if (!force && cached && tokenIsFresh(cached.expirationUtcDate)) return cached.token
  if (!force && globalCache.smartbeeLogin) return globalCache.smartbeeLogin
  const pending = login().finally(() => {
    globalCache.smartbeeLogin = null
  })
  globalCache.smartbeeLogin = pending
  return pending
}

async function readEnvelope(response: Response): Promise<Envelope> {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text) as Envelope
  } catch {
    return { message: text.slice(0, 500) }
  }
}

async function smartbeeFetch(path: string, init: { method: string; body?: unknown }, allowReauth = true): Promise<Envelope> {
  const { baseUrl } = smartbeeConfig()
  const token = await getSmartBeeToken()
  let response: Response
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch {
    throw new SmartBeeError("אין כרגע קשר ל-SmartBee.", { status: 503, retrySameId: true })
  }
  if (response.status === 401 && allowReauth) {
    await getSmartBeeToken(true)
    return smartbeeFetch(path, init, false)
  }
  if (response.status === 429 && allowReauth) {
    const retryAfter = Number(response.headers.get("retry-after"))
    await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 30) : 2) * 1000)
    return smartbeeFetch(path, init, false)
  }
  const body = await readEnvelope(response)
  if (response.status === 400) {
    throw new SmartBeeError("SmartBee דחה את מבנה הבקשה.", {
      status: 400,
      resultCodeId: body.resultCodeId,
      validationErrors: body.validationErrors || body.message,
      retrySameId: false,
    })
  }
  if (response.status === 503) {
    throw new SmartBeeError("SmartBee לא זמין כרגע.", { status: 503, resultCodeId: body.resultCodeId, retrySameId: true })
  }
  if (!response.ok) {
    throw new SmartBeeError("הקריאה ל-SmartBee נכשלה.", {
      status: response.status,
      resultCodeId: body.resultCodeId,
      validationErrors: body.validationErrors || body.message,
      retrySameId: response.status >= 500,
    })
  }
  if (body.resultCodeId === 98) {
    throw new SmartBeeError("טוקן העסק ב-SmartBee לא תקין.", { status: 200, resultCodeId: 98, retrySameId: false })
  }
  return body
}

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function messageIdOf(result: unknown) {
  if (typeof result === "string") return result
  const record = asRecord(result)
  const id = record.apiMessageId || record.id
  return typeof id === "string" ? id : ""
}

function textOf(value: unknown) {
  return typeof value === "string" ? value : ""
}

function numberOrNull(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

export function assertReceiptDraft(draft: ReceiptDraft) {
  const docType = draft.docType || "Receipt"
  if (docType !== "Receipt" && docType !== "ReceiptRefund") {
    throw new SmartBeeError("עוסק פטור מפיק רק קבלה או קבלת זיכוי.", { status: 400, retrySameId: false })
  }
  const name = draft.customer.name.trim()
  if (name.length < 2 || name.length > 100) {
    throw new SmartBeeError("שם הלקוחה חייב להיות בין 2 ל-100 תווים.", { status: 400, retrySameId: false })
  }
  if (!draft.providerMsgId.trim()) {
    throw new SmartBeeError("חסר מזהה קבוע לקבלה.", { status: 400, retrySameId: false })
  }
  if (!draft.description.trim()) {
    throw new SmartBeeError("חסר תיאור לטיפול.", { status: 400, retrySameId: false })
  }
  if (!(draft.pricePerUnit > 0) || !(draft.payment.sum > 0)) {
    throw new SmartBeeError("סכום הקבלה חייב להיות חיובי.", { status: 400, retrySameId: false })
  }
  if (draft.payment.method === "credit") {
    const installments = draft.payment.installmentsNumber ?? 1
    const digits = draft.payment.cardNumber.replace(/\D/g, "")
    if (!digits || installments < 1 || installments > 99) {
      throw new SmartBeeError("בעסקת אשראי חסרות ספרות הכרטיס או שמספר התשלומים לא בין 1 ל-99.", { status: 400, retrySameId: false })
    }
  }
  if (draft.payment.method === "wire" && (!draft.payment.accountNumber || !draft.payment.branchName || !draft.payment.referenceNum)) {
    throw new SmartBeeError("בהעברה בנקאית חסרים פרטי חשבון, סניף או אסמכתא.", { status: 400, retrySameId: false })
  }
  if (draft.payment.method === "check" && (!draft.payment.checkId || !draft.payment.accountNumber)) {
    throw new SmartBeeError("בצ'ק חסרים מספר הצ'ק או מספר החשבון.", { status: 400, retrySameId: false })
  }
  if (draft.payment.method === "other" && !draft.payment.description.trim()) {
    throw new SmartBeeError("חסר תיאור לאמצעי התשלום.", { status: 400, retrySameId: false })
  }
}

function receiptDetails(payment: ReceiptPayment) {
  if (payment.method === "credit") {
    const digits = payment.cardNumber.replace(/\D/g, "")
    return {
      creditCardItems: [
        {
          creditCardType: payment.creditCardType || "Visa",
          cardNumber: digits.slice(-4),
          creditDealType: payment.creditDealType || "Regular",
          installmentsNumber: payment.installmentsNumber ?? 1,
          sum: payment.sum,
        },
      ],
    }
  }
  if (payment.method === "cash") return { cashItems: [{ sum: payment.sum }] }
  if (payment.method === "wire") {
    return {
      wireTransferItems: [
        {
          sum: payment.sum,
          accountNumber: payment.accountNumber,
          branchName: payment.branchName,
          referenceNum: payment.referenceNum,
        },
      ],
    }
  }
  if (payment.method === "check") {
    return {
      checkItems: [{ sum: payment.sum, checkId: payment.checkId, accountNumber: payment.accountNumber }],
    }
  }
  return { otherItems: [{ description: payment.description, sum: payment.sum }] }
}

export function buildReceiptPayload(draft: ReceiptDraft) {
  assertReceiptDraft(draft)
  const { providerUserToken } = smartbeeConfig()
  if (!providerUserToken) {
    throw new SmartBeeError("חסרים פרטי SmartBee בשרת.", { status: 500, retrySameId: false })
  }
  const customer: Record<string, string> = { name: draft.customer.name.trim() }
  if (draft.customer.providerCustomerId) customer.providerCustomerId = draft.customer.providerCustomerId
  if (draft.customer.mainPhone) customer.mainPhone = draft.customer.mainPhone
  if (draft.customer.email) customer.email = draft.customer.email
  if (draft.customer.seconderyPhone) customer.seconderyPhone = draft.customer.seconderyPhone
  return {
    providerUserToken,
    providerMsgId: draft.providerMsgId,
    providerMsgReferenceId: draft.providerMsgReferenceId || "",
    docType: draft.docType || "Receipt",
    customer,
    currency: { currencyType: "ILS" },
    comments: draft.comments || undefined,
    documentItems: {
      paymentItems: [
        {
          description: draft.description.trim(),
          quantity: draft.quantity && draft.quantity > 0 ? draft.quantity : 1,
          pricePerUnit: draft.pricePerUnit,
          vatOption: "Free",
        },
      ],
      roundTotalSum: false,
    },
    receiptDetails: receiptDetails(draft.payment),
    creationMetadata: {
      language: "HEB",
      sendOriginalToCustomer: true,
    },
  }
}

function issuedFrom(envelope: Envelope, apiMessageId = ""): IssuedDocument {
  const result = asRecord(envelope.result)
  return {
    resultCodeId: envelope.resultCodeId || 0,
    apiMessageId: apiMessageId || messageIdOf(envelope.result),
    documentId: textOf(result.documentId),
    documentIndex: numberOrNull(result.index),
    linkToOriginal: textOf(result.linkToOriginal),
    linkToCopy: textOf(result.linkToCopy),
    draftDocumentId: textOf(result.draftDocumentId),
    validationErrors: envelope.validationErrors || null,
  }
}

function terminalMessage(code: number) {
  if (code === 94) return "אין חבילת API פעילה ב-SmartBee."
  if (code === 98) return "טוקן העסק ב-SmartBee לא תקין."
  if (code === 104) return "הפקת מסמכים דרך API כבויה בחשבון SmartBee."
  if (code === 96) return "SmartBee דחה את פרטי הקבלה."
  if (code === 103) return "נוצרה טיוטת קבלה ב-SmartBee."
  return "הפקת הקבלה נכשלה ב-SmartBee."
}

function throwForCode(envelope: Envelope, apiMessageId: string): never {
  const code = envelope.resultCodeId || 0
  console.error("[smartbee] terminal", { apiMessageId, resultCodeId: code, validationErrors: envelope.validationErrors || null })
  throw new SmartBeeError(terminalMessage(code), {
    status: code === 96 ? 422 : 502,
    resultCodeId: code,
    validationErrors: envelope.validationErrors,
    retrySameId: code === 99 || code === 97 || code === 199,
  })
}

async function postCreate(payload: ReturnType<typeof buildReceiptPayload>) {
  let lastError: SmartBeeError | null = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const envelope = await smartbeeFetch("/documents/create", { method: "POST", body: payload })
      const code = envelope.resultCodeId || 0
      if ((code === 99 || code === 97 || code === 199) && attempt < 2) {
        console.error("[smartbee] create retry", { providerMsgId: payload.providerMsgId, resultCodeId: code })
        await sleep(1000 * 2 ** attempt)
        continue
      }
      return envelope
    } catch (error) {
      if (error instanceof SmartBeeError && error.retrySameId && attempt < 2) {
        lastError = error
        await sleep(1000 * 2 ** attempt)
        continue
      }
      throw error
    }
  }
  throw lastError || new SmartBeeError("הפקת הקבלה נכשלה ב-SmartBee.", { status: 502, retrySameId: true })
}

export async function getDocument(apiMessageId: string) {
  return smartbeeFetch(`/documents/${encodeURIComponent(apiMessageId)}`, { method: "GET" })
}

export async function pollDocument(apiMessageId: string): Promise<IssuedDocument> {
  const started = Date.now()
  let wait = 1000
  while (Date.now() - started < POLL_LIMIT_MS) {
    await sleep(wait)
    const envelope = await getDocument(apiMessageId)
    const code = envelope.resultCodeId || 0
    if (code === 1) {
      wait = Math.min(wait * 2, POLL_MAX_WAIT_MS)
      continue
    }
    if (code === 102 || code === 103) return issuedFrom(envelope, apiMessageId)
    throwForCode(envelope, apiMessageId)
  }
  throw new SmartBeeError("הפקת הקבלה לא הסתיימה בזמן. אפשר לנסות שוב.", {
    status: 504,
    retrySameId: true,
  })
}

export async function createReceipt(draft: ReceiptDraft): Promise<IssuedDocument> {
  const payload = buildReceiptPayload({ ...draft, docType: draft.docType || "Receipt" })
  const created = await postCreate(payload)
  const code = created.resultCodeId || 0
  const apiMessageId = messageIdOf(created.result)
  if (code === 102 || code === 103) return issuedFrom(created, apiMessageId)
  if (code === 101 || code === 95) {
    if (!apiMessageId) {
      throw new SmartBeeError("SmartBee לא החזיר מזהה למעקב אחרי הקבלה.", { status: 502, resultCodeId: code, retrySameId: true })
    }
    return pollDocument(apiMessageId)
  }
  throwForCode(created, apiMessageId)
}

export async function searchDocuments(filters: {
  page?: number
  amountPerPage?: number
  fromDate?: string
  toDate?: string
  documentIndex?: number
}) {
  const amountPerPage = Math.min(Math.max(filters.amountPerPage || 20, 1), 100)
  return smartbeeFetch("/documents/search", {
    method: "POST",
    body: {
      providerUserToken: smartbeeConfig().providerUserToken,
      page: filters.page && filters.page > 0 ? filters.page : 1,
      amountPerPage,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      documentIndex: filters.documentIndex,
    },
  })
}

export async function issueReceiptRefund(input: {
  providerMsgId: string
  originalReceiptIndex: number
  customer: ReceiptCustomer
  description: string
  payment: ReceiptPayment
  providerMsgReferenceId?: string
}) {
  if (!(input.originalReceiptIndex > 0)) {
    throw new SmartBeeError("חסר מספר הקבלה המקורית לזיכוי.", { status: 400, retrySameId: false })
  }
  return createReceipt({
    providerMsgId: input.providerMsgId,
    providerMsgReferenceId: input.providerMsgReferenceId,
    docType: "ReceiptRefund",
    customer: input.customer,
    description: input.description,
    pricePerUnit: input.payment.sum,
    payment: input.payment,
    comments: `החזר כספי עבור קבלה מספר ${input.originalReceiptIndex}`,
  })
}
