import { gatewayConfigured, zernioConfig } from "@/lib/zernio/config"

export async function gateway(pathname: string, { method = "GET", body }: { method?: string; body?: unknown } = {}) {
  if (!gatewayConfigured()) {
    const error = new Error("ZERNIO_API_KEY חסר. אי אפשר לחבר או לפרסם עד שהמפתח מוגדר בשרת.")
    throw error
  }
  const config = zernioConfig()
  const response = await fetch(`${config.baseUrl}${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  })
  const json = (await response.json().catch(() => ({}))) as {
    message?: string
    error?: string | { details?: { existingProfileId?: string } }
    details?: { existingProfileId?: string }
  }
  if (!response.ok && response.status !== 207) {
    const line = ["[zernio]", method, pathname, response.status, JSON.stringify(json).slice(0, 1500)]
    if (response.status === 409) console.warn(...line, "profile already exists")
    else console.error(...line)
    const error = new Error(json.message || (typeof json.error === "string" ? json.error : "") || `Zernio HTTP ${response.status}`) as Error & {
      status?: number
      body?: unknown
    }
    error.status = response.status
    error.body = json
    throw error
  }
  return json as Record<string, unknown>
}
