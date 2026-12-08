import { Prisma } from "@prisma/client"
import type { ConnectedAccount, SocialPlatform, TenantSocialRecord } from "@/lib/zernio/types"
import { SOCIAL_PLATFORMS } from "@/lib/zernio/types"
import { prisma } from "@/lib/prisma"

const clinicInclude = { accounts: true } as const

type ClinicRow = Prisma.ClinicSocialIntegrationGetPayload<{ include: typeof clinicInclude }>

function toTenant(row: ClinicRow): TenantSocialRecord {
  return {
    tenantId: row.tenantId,
    name: row.name,
    profileId: row.zernioProfileId,
    accounts: row.accounts
      .filter((item) => item.status === "connected")
      .map((item) => ({
        platform: item.platform as SocialPlatform,
        accountId: item.accountId,
        username: item.username,
        connectedAt: (item.connectedAt ?? item.updatedAt).toISOString(),
      })),
  }
}

export async function getTenant(tenantId: string) {
  const row = await prisma.clinicSocialIntegration.findUnique({
    where: { tenantId },
    include: clinicInclude,
  })
  return row ? toTenant(row) : null
}

export async function ensureTenant(tenantId: string, name: string) {
  const row = await prisma.clinicSocialIntegration.upsert({
    where: { tenantId },
    create: { tenantId, name: name || tenantId },
    update: name ? { name } : {},
    include: clinicInclude,
  })
  return toTenant(row)
}

export async function saveProfileId(tenantId: string, profileId: string) {
  await prisma.clinicSocialIntegration.update({
    where: { tenantId },
    data: { zernioProfileId: profileId },
  })
}

export async function findTenant(filters: { tenantId?: string | null; profileId?: string | null }) {
  if (filters.tenantId) {
    const byId = await getTenant(filters.tenantId)
    if (byId) return byId
  }
  if (!filters.profileId) return null
  const row = await prisma.clinicSocialIntegration.findFirst({
    where: { zernioProfileId: filters.profileId },
    include: clinicInclude,
  })
  return row ? toTenant(row) : null
}

export async function connectAccount(tenantId: string, account: ConnectedAccount, profileId?: string | null) {
  await prisma.clinicSocialIntegration.upsert({
    where: { tenantId },
    create: { tenantId, name: tenantId, zernioProfileId: profileId || null },
    update: profileId ? { zernioProfileId: profileId } : {},
  })
  await prisma.socialAccount.upsert({
    where: { tenantId_platform: { tenantId, platform: account.platform } },
    create: {
      tenantId,
      platform: account.platform,
      accountId: account.accountId,
      username: account.username,
      status: "connected",
      connectedAt: new Date(account.connectedAt),
    },
    update: {
      accountId: account.accountId,
      username: account.username,
      status: "connected",
      connectedAt: new Date(account.connectedAt),
    },
  })
  return getTenant(tenantId)
}

export async function disconnectAccount(tenantId: string, platform: SocialPlatform) {
  await prisma.socialAccount.upsert({
    where: { tenantId_platform: { tenantId, platform } },
    create: { tenantId, platform, status: "disconnected" },
    update: { status: "disconnected" },
  })
  return getTenant(tenantId)
}

export async function rememberEvent(eventId: string) {
  if (!eventId) return true
  try {
    await prisma.socialWebhookEvent.create({ data: { id: eventId } })
    return true
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false
    throw error
  }
}

export function isPlatform(value: string): value is SocialPlatform {
  return (SOCIAL_PLATFORMS as readonly string[]).includes(value)
}

export const DEFAULT_TENANT_ID = "clinic-lin"

export function clinicTenantId(value?: string | null) {
  const id = String(value || "").trim()
  return id || DEFAULT_TENANT_ID
}
