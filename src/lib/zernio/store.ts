import fs from "node:fs"
import path from "node:path"
import type { ConnectedAccount, SocialDb, SocialPlatform, TenantSocialRecord } from "@/lib/zernio/types"
import { SOCIAL_PLATFORMS } from "@/lib/zernio/types"

const file = path.join(process.cwd(), "data", "social-accounts.json")

function empty(): SocialDb {
  return { tenants: [], eventIds: [] }
}

function read(): SocialDb {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as SocialDb
    return {
      tenants: Array.isArray(parsed.tenants) ? parsed.tenants : [],
      eventIds: Array.isArray(parsed.eventIds) ? parsed.eventIds : [],
    }
  } catch {
    return empty()
  }
}

function write(db: SocialDb) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(db, null, 2))
}

export function listTenants() {
  return read().tenants
}

export function getTenant(tenantId: string) {
  return read().tenants.find((item) => item.tenantId === tenantId) ?? null
}

export function ensureTenant(tenantId: string, name: string) {
  const db = read()
  const current = db.tenants.find((item) => item.tenantId === tenantId)
  if (current) {
    if (name && current.name !== name) {
      current.name = name
      write(db)
    }
    return current
  }
  const created: TenantSocialRecord = { tenantId, name: name || tenantId, profileId: null, accounts: [] }
  db.tenants.push(created)
  write(db)
  return created
}

export function saveProfileId(tenantId: string, profileId: string) {
  const db = read()
  const current = db.tenants.find((item) => item.tenantId === tenantId)
  if (!current) return
  current.profileId = profileId
  write(db)
}

export function findTenant(filters: { tenantId?: string | null; profileId?: string | null }) {
  const db = read()
  return (
    db.tenants.find((item) => (filters.tenantId && item.tenantId === filters.tenantId) || (filters.profileId && item.profileId === filters.profileId)) ??
    null
  )
}

export function connectAccount(tenantId: string, account: ConnectedAccount, profileId?: string | null) {
  const db = read()
  const current = db.tenants.find((item) => item.tenantId === tenantId)
  if (!current) return null
  if (profileId) current.profileId = profileId
  current.accounts = [
    account,
    ...current.accounts.filter((item) => item.platform !== account.platform),
  ]
  write(db)
  return current
}

export function disconnectAccount(tenantId: string, platform: SocialPlatform) {
  const db = read()
  const current = db.tenants.find((item) => item.tenantId === tenantId)
  if (!current) return null
  current.accounts = current.accounts.filter((item) => item.platform !== platform)
  write(db)
  return current
}

export function rememberEvent(eventId: string) {
  if (!eventId) return true
  const db = read()
  if (db.eventIds.includes(eventId)) return false
  db.eventIds = [eventId, ...db.eventIds].slice(0, 200)
  write(db)
  return true
}

export function isPlatform(value: string): value is SocialPlatform {
  return (SOCIAL_PLATFORMS as readonly string[]).includes(value)
}
