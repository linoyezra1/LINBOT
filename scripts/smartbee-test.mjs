import { existsSync, readFileSync } from "node:fs"

function loadEnv(file) {
  if (!existsSync(file)) return
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (!match || process.env[match[1]]) continue
    process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "")
  }
}

loadEnv(".env")
loadEnv(".env.local")

const baseUrl = (process.env.SMARTBEE_BASE_URL || "https://test.smartbee.co.il/api/v1").replace(/\/$/, "")
const clientId = process.env.SMARTBEE_CLIENT_ID || ""
const password = process.env.SMARTBEE_PASSWORD || ""
const providerUserToken = process.env.SMARTBEE_PROVIDER_USER_TOKEN || ""

if (!clientId || !password || !providerUserToken) {
  console.error("חסרים SMARTBEE_CLIENT_ID, SMARTBEE_PASSWORD או SMARTBEE_PROVIDER_USER_TOKEN.")
  console.error("אחרי הרשמה ב-test.smartbee.co.il שולחים מייל אל support-api@smartbee.co.il עם מספר העוסק, המייל, שם העסק ותיאור העסק.")
  process.exit(1)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function login() {
  const response = await fetch(`${baseUrl}/login/authenticate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId, password }),
  })
  if (response.status === 400) throw new Error("פרטי ההתחברות ל-SmartBee שגויים.")
  if (!response.ok) throw new Error(`ההתחברות נכשלה (${response.status}).`)
  const body = await response.json()
  if (!body.token) throw new Error("לא התקבל JWT.")
  return body.token
}

async function request(token, path, init, allowReauth = true) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
  })
  if (response.status === 401 && allowReauth) return request(await login(), path, init, false)
  const text = await response.text()
  const body = text ? JSON.parse(text) : {}
  return { status: response.status, body }
}

const providerMsgId = `clinic-test-${Date.now()}`
const token = await login()
const created = await request(token, "/documents/create", {
  method: "POST",
  body: JSON.stringify({
    providerUserToken,
    providerMsgId,
    providerMsgReferenceId: providerMsgId,
    docType: "Receipt",
    customer: { name: "לקוחת בדיקה", mainPhone: "0500000000" },
    currency: { currencyType: "ILS" },
    documentItems: {
      paymentItems: [{ description: "בדיקת קבלה", quantity: 1, pricePerUnit: 1, vatOption: "Free" }],
      roundTotalSum: false,
    },
    receiptDetails: { otherItems: [{ description: "בדיקת תשלום", sum: 1 }] },
    creationMetadata: { language: "HEB", sendOriginalToCustomer: false },
  }),
})

console.log("create", created.status, created.body.resultCodeId || "")
const apiMessageId = typeof created.body.result === "string" ? created.body.result : created.body.result?.apiMessageId
if (!apiMessageId) {
  console.error("לא התקבל מזהה למעקב.", JSON.stringify(created.body).slice(0, 800))
  process.exit(1)
}

let wait = 1000
const started = Date.now()
while (Date.now() - started < 120000) {
  await sleep(wait)
  const polled = await request(token, `/documents/${encodeURIComponent(apiMessageId)}`, { method: "GET" })
  const code = polled.body.resultCodeId
  console.log("poll", code || polled.status)
  if (code === 1) {
    wait = Math.min(wait * 2, 30000)
    continue
  }
  if (code === 102) {
    console.log("קבלה", polled.body.result?.index || "", polled.body.result?.linkToOriginal || "")
    process.exit(0)
  }
  console.error(JSON.stringify(polled.body).slice(0, 800))
  process.exit(1)
}

console.error("הבדיקה לא הסתיימה בתוך שתי דקות.")
process.exit(1)
