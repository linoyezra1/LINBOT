import fs from "node:fs"
import path from "node:path"
import { PrismaClient } from "@prisma/client"

const file = path.join(process.cwd(), "data", "social-accounts.json")

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Skipping social import.")
  process.exit(0)
}

if (!fs.existsSync(file)) {
  process.exit(0)
}

const parsed = JSON.parse(fs.readFileSync(file, "utf8"))
const tenants = Array.isArray(parsed.tenants) ? parsed.tenants : []
const eventIds = Array.isArray(parsed.eventIds) ? parsed.eventIds : []
const prisma = new PrismaClient()

try {
  for (const tenant of tenants) {
    if (!tenant?.tenantId) continue
    await prisma.clinicSocialIntegration.upsert({
      where: { tenantId: tenant.tenantId },
      create: {
        tenantId: tenant.tenantId,
        name: tenant.name || tenant.tenantId,
        zernioProfileId: tenant.profileId || null,
      },
      update: {
        name: tenant.name || tenant.tenantId,
        ...(tenant.profileId ? { zernioProfileId: tenant.profileId } : {}),
      },
    })
    for (const account of tenant.accounts || []) {
      if (!account?.platform) continue
      await prisma.socialAccount.upsert({
        where: { tenantId_platform: { tenantId: tenant.tenantId, platform: account.platform } },
        create: {
          tenantId: tenant.tenantId,
          platform: account.platform,
          accountId: account.accountId || "",
          username: account.username || "",
          status: "connected",
          connectedAt: account.connectedAt ? new Date(account.connectedAt) : new Date(),
        },
        update: {
          accountId: account.accountId || "",
          username: account.username || "",
          status: "connected",
          connectedAt: account.connectedAt ? new Date(account.connectedAt) : new Date(),
        },
      })
    }
  }
  for (const id of eventIds) {
    if (!id) continue
    await prisma.socialWebhookEvent.upsert({
      where: { id: String(id) },
      create: { id: String(id) },
      update: {},
    })
  }
  fs.rmSync(file, { force: true })
  console.log(`Imported ${tenants.length} clinic social records from data/social-accounts.json`)
} finally {
  await prisma.$disconnect()
}
