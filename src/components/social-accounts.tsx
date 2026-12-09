"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { SocialIcon } from "@/components/social-icons"
import { Button } from "@/components/ui/button"
import type { SocialPlatform } from "@/lib/types"

const LABELS: Record<SocialPlatform, string> = {
  instagram: "אינסטגרם",
  facebook: "פייסבוק",
  tiktok: "טיקטוק",
}

type AccountRow = {
  platform: SocialPlatform
  connected: boolean
  username: string
}

export function SocialAccounts({ tenantId, clinicName }: { tenantId: string; clinicName: string }) {
  const [accounts, setAccounts] = useState<AccountRow[]>([])
  const [configured, setConfigured] = useState(true)
  const [busy, setBusy] = useState<SocialPlatform | null>(null)

  async function load() {
    const query = new URLSearchParams({ tenantId, name: clinicName })
    const response = await fetch(`/api/social/accounts?${query}`)
    const body = (await response.json()) as { configured?: boolean; accounts?: AccountRow[]; error?: string }
    if (!response.ok) {
      toast.error(body.error || "לא הצלחתי לקרוא את חיבורי הרשתות")
      return
    }
    setConfigured(Boolean(body.configured))
    setAccounts(body.accounts || [])
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [tenantId, clinicName])

  async function connect(platform: SocialPlatform) {
    setBusy(platform)
    try {
      const query = new URLSearchParams({ tenantId, name: clinicName, platform })
      const response = await fetch(`/api/social/connect?${query}`)
      const body = (await response.json()) as { authUrl?: string; error?: string }
      if (!response.ok || !body.authUrl) {
        toast.error(body.error || "לא נפתח קישור חיבור")
        return
      }
      window.location.href = body.authUrl
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        החיבור נפתח מול Zernio. הסטטוס מתעדכן ל״מחובר״ אחרי ש-Zernio שולח את אירוע account.connected.
        {!configured ? " מפתח ZERNIO_API_KEY עדיין לא מוגדר בשרת." : ""}
      </p>
      <div className="grid gap-2">
        {(["instagram", "facebook", "tiktok"] as SocialPlatform[]).map((platform) => {
          const account = accounts.find((item) => item.platform === platform)
          return (
            <div key={platform} className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
              <div className="flex items-center gap-2">
                <SocialIcon platform={platform} />
                <div>
                <p className="text-sm font-medium">{LABELS[platform]}</p>
                <p className="text-xs text-muted-foreground">
                  {account?.connected ? `מחובר${account.username ? ` · ${account.username}` : ""}` : "לא מחובר"}
                </p>
                </div>
              </div>
              <Button type="button" size="sm" variant={account?.connected ? "secondary" : "default"} disabled={busy === platform} onClick={() => connect(platform)}>
                {account?.connected ? "חיבור מחדש" : "חבר חשבון"}
              </Button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
