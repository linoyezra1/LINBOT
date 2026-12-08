import { zernioConfig } from "@/lib/zernio/config"
import { platformAuthUrl } from "@/lib/zernio/connect"
import { clinicTenantId } from "@/lib/zernio/store"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const tenantId = clinicTenantId(url.searchParams.get("tenantId"))
  const platform = String(url.searchParams.get("platform") || "").trim().toLowerCase()
  const name = String(url.searchParams.get("name") || tenantId).trim()
  if (!platform) return Response.json({ error: "חסרה רשת." }, { status: 400 })
  try {
    const origin = zernioConfig().publicBaseUrl || url.origin
    const authUrl = await platformAuthUrl({ tenantId, name, platform, origin })
    return Response.json({ authUrl })
  } catch (error) {
    const status = (error as { status?: number }).status || 500
    return Response.json({ error: error instanceof Error ? error.message : "החיבור נכשל" }, { status })
  }
}
