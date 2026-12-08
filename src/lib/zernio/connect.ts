import { gateway } from "@/lib/zernio/gateway"
import { ensureTenant, isPlatform, saveProfileId } from "@/lib/zernio/store"
import type { SocialPlatform } from "@/lib/zernio/types"

function profileIdFrom(json: Record<string, unknown>) {
  const profile = (json.profile || {}) as { _id?: string; id?: string }
  return profile._id || profile.id || (json.socialProfileId as string) || (json.profileId as string) || (json._id as string) || null
}

export async function ensureSocialProfile(tenantId: string, name: string) {
  const tenant = await ensureTenant(tenantId, name)
  if (tenant.profileId) return tenant.profileId
  let json: Record<string, unknown>
  try {
    json = await gateway("/profiles", {
      method: "POST",
      body: { name: name || tenantId, externalId: tenantId },
    })
  } catch (error) {
    const body = (error as { status?: number; body?: { details?: { existingProfileId?: string }; error?: { details?: { existingProfileId?: string } } } }).body
    const status = (error as { status?: number }).status
    const existing = body?.details?.existingProfileId || body?.error?.details?.existingProfileId
    if (status === 409 && existing) {
      json = { profile: { _id: existing } }
    } else if (status === 409) {
      const listed = await gateway(`/profiles?externalId=${encodeURIComponent(tenantId)}`)
      const found = ((listed.profiles as unknown[]) || [])[0]
      if (!found) throw error
      json = { profile: found }
    } else {
      throw error
    }
  }
  const profileId = profileIdFrom(json)
  if (!profileId) throw new Error("Zernio לא החזיר מזהה פרופיל")
  await saveProfileId(tenantId, profileId)
  return profileId
}

export async function platformAuthUrl(input: { tenantId: string; name: string; platform: string; origin: string }) {
  if (!isPlatform(input.platform)) {
    const error = new Error("הרשת לא נתמכת") as Error & { status?: number }
    error.status = 404
    throw error
  }
  const profileId = await ensureSocialProfile(input.tenantId, input.name)
  const redirectUrl = `${input.origin}/api/social/callback/${input.platform}/${encodeURIComponent(input.tenantId)}`
  const query = new URLSearchParams({ profileId, redirect_url: redirectUrl })
  const json = await gateway(`/connect/${input.platform}?${query}`)
  const authUrl = String(json.authUrl || "")
  if (!authUrl) throw new Error(`אין קישור חיבור ל-${input.platform}`)
  return authUrl
}

export function platformOf(value: string): SocialPlatform | null {
  return isPlatform(value) ? value : null
}
