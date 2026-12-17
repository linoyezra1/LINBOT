import { gateway } from "@/lib/zernio/gateway"
import { ensureTenant, isPlatform, saveProfileId } from "@/lib/zernio/store"
import type { SocialPlatform } from "@/lib/zernio/types"

function profileIdFrom(json: Record<string, unknown>) {
  const profile = (json.profile || {}) as { _id?: string; id?: string }
  return profile._id || profile.id || (json.socialProfileId as string) || (json.profileId as string) || (json._id as string) || null
}

function existingProfileId(value: unknown): string {
  return nestedString(value, ["existingProfileId", "existing_profile_id"]) || nestedString(value, ["profileId", "socialProfileId"])
}

function nestedString(value: unknown, keys: string[]): string {
  if (!value || typeof value !== "object") return ""
  const record = value as Record<string, unknown>
  for (const key of keys) {
    if (typeof record[key] === "string" && record[key]) return record[key] as string
  }
  for (const nested of Object.values(record)) {
    const found = nestedString(nested, keys)
    if (found) return found
  }
  return ""
}

function firstListedProfile(listed: Record<string, unknown>) {
  const rows = [listed.profiles, listed.data, listed.items].find(Array.isArray) as unknown[] | undefined
  if (rows?.[0] && typeof rows[0] === "object") return rows[0]
  if (listed.profile && typeof listed.profile === "object") return listed.profile
  return null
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
    const body = (error as { status?: number; body?: unknown }).body
    const status = (error as { status?: number }).status
    const existing = existingProfileId(body)
    if (status === 409 && existing) {
      console.warn("[zernio] profile already exists, reusing", { tenantId, profileId: existing })
      json = { profile: { _id: existing } }
    } else if (status === 409) {
      const listed = await gateway(`/profiles?externalId=${encodeURIComponent(tenantId)}`)
      const found = firstListedProfile(listed)
      const listedId = found ? existingProfileId(found) || profileIdFrom({ profile: found }) : ""
      if (!listedId) throw error
      console.warn("[zernio] profile already exists, loaded by externalId", { tenantId, profileId: listedId })
      json = { profile: found as Record<string, unknown> }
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
