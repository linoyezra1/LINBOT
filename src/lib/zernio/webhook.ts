import crypto from "node:crypto"
import { connectAccount, disconnectAccount, ensureTenant, findTenant, isPlatform, rememberEvent } from "@/lib/zernio/store"

export function signaturesMatch(secret: string, rawBody: string, header: string) {
  if (!secret || !header || rawBody == null) return false
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex")
  const actual = Buffer.from(String(header))
  const exp = Buffer.from(expected)
  if (actual.length !== exp.length) return false
  return crypto.timingSafeEqual(exp, actual)
}

export function acceptsWebhook(secret: string, rawBody: string, signature: string) {
  const header = String(signature || "").replace(/^sha256=/i, "")
  if (!secret || !header) return true
  return signaturesMatch(secret, rawBody, header)
}

type WebhookBody = {
  id?: string
  event?: string
  brokerId?: string
  externalUserId?: string
  externalId?: string
  socialProfileId?: string
  returnedProfileId?: string
  profileId?: string
  platform?: string
  account?: { platform?: string; profileId?: string; _id?: string; accountId?: string; id?: string; username?: string; name?: string }
  profile?: { _id?: string; id?: string; externalId?: string }
  profiles?: { id?: string; externalId?: string }[]
}

export function connectionIds(body: WebhookBody) {
  const account = body.account || {}
  const profile = body.profile || {}
  const wrapped = (body.profiles || [])[0] || {}
  return {
    tenantId: body.brokerId || body.externalUserId || body.externalId || profile.externalId || wrapped.externalId || null,
    profileId: body.socialProfileId || body.returnedProfileId || body.profileId || profile._id || profile.id || account.profileId || wrapped.id || null,
    platform: account.platform || body.platform || null,
    accountId: account._id || account.accountId || account.id || null,
    username: account.username || account.name || "",
  }
}

export async function applyConnection(body: WebhookBody) {
  const event = body.event
  const ids = connectionIds(body)
  const tenant =
    (await findTenant({ tenantId: ids.tenantId, profileId: ids.profileId })) ||
    (ids.tenantId ? await ensureTenant(ids.tenantId, ids.tenantId) : null)
  if (!tenant) return null
  const platform = ids.platform && isPlatform(ids.platform) ? ids.platform : null
  const profileEvent = event === "profile.connected" || event === "account.connected"
  if (event === "account.disconnected" && platform) {
    return disconnectAccount(tenant.tenantId, platform)
  }
  if (!profileEvent) return tenant
  if (!platform) return tenant
  return connectAccount(
    tenant.tenantId,
    {
      platform,
      accountId: ids.accountId || platform,
      username: ids.username,
      connectedAt: new Date().toISOString(),
    },
    ids.profileId,
  )
}

export function takeEvent(eventId: string) {
  return rememberEvent(eventId)
}
