export const SOCIAL_PLATFORMS = ["instagram", "facebook", "tiktok"] as const

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]

export type ConnectedAccount = {
  platform: SocialPlatform
  accountId: string
  username: string
  connectedAt: string
}

export type TenantSocialRecord = {
  tenantId: string
  name: string
  profileId: string | null
  accounts: ConnectedAccount[]
}

export type SocialDb = {
  tenants: TenantSocialRecord[]
  eventIds: string[]
}

export type PublishResult = {
  platform: SocialPlatform | string
  status: "published" | "skipped" | "failed"
  postId?: string | null
  postUrl?: string | null
  error?: string | null
}

export const TIKTOK_IMAGE_NOTE = "העלאה לטיקטוק זמינה עבור סרטונים בלבד"
