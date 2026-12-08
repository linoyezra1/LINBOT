import { gatewayConfigured } from "@/lib/zernio/config"
import { clinicTenantId, ensureTenant } from "@/lib/zernio/store"
import { SOCIAL_PLATFORMS } from "@/lib/zernio/types"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const tenantId = clinicTenantId(url.searchParams.get("tenantId"))
  const name = String(url.searchParams.get("name") || tenantId).trim()
  try {
    const tenant = await ensureTenant(tenantId, name)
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
  } catch {
    return Response.json({ error: "מסד הנתונים לא זמין. בדקי את DATABASE_URL." }, { status: 500 })
  }
}
