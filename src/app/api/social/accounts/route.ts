import { gatewayConfigured } from "@/lib/zernio/config"
import { ensureTenant } from "@/lib/zernio/store"
import { SOCIAL_PLATFORMS } from "@/lib/zernio/types"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const tenantId = String(url.searchParams.get("tenantId") || "").trim()
  const name = String(url.searchParams.get("name") || tenantId).trim()
  if (!tenantId) return Response.json({ error: "חסרה קליניקה." }, { status: 400 })
  const tenant = ensureTenant(tenantId, name)
  return Response.json({
    configured: gatewayConfigured(),
    tenantId: tenant.tenantId,
    profileId: tenant.profileId,
    accounts: SOCIAL_PLATFORMS.map((platform) => {
      const account = tenant.accounts.find((item) => item.platform === platform)
      return {
        platform,
        connected: Boolean(account),
        accountId: account?.accountId ?? "",
        username: account?.username ?? "",
      }
    }),
  })
}
