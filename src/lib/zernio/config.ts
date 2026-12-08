export function zernioApiRoot(value?: string | null) {
  const base = String(value || "https://api.zernio.com").trim().replace(/\/$/, "")
  if (/\/v1$/i.test(base)) return base
  if (/\/api$/i.test(base)) return `${base}/v1`
  return `${base}/v1`
}

export function zernioConfig() {
  return {
    apiKey: String(process.env.ZERNIO_API_KEY || "").trim(),
    baseUrl: zernioApiRoot(process.env.ZERNIO_BASE_URL),
    webhookSecret: String(process.env.ZERNIO_WEBHOOK_SECRET || "").trim(),
    publicBaseUrl: String(process.env.PUBLIC_BASE_URL || "").trim().replace(/\/$/, ""),
  }
}

export function gatewayConfigured() {
  const config = zernioConfig()
  return Boolean(config.apiKey && config.baseUrl)
}
