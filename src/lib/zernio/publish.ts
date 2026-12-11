import { gateway } from "@/lib/zernio/gateway"
import { getTenant, isPlatform } from "@/lib/zernio/store"
import { TIKTOK_IMAGE_NOTE, type PublishResult, type SocialPlatform } from "@/lib/zernio/types"

function isPublicHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

function accountIdOf(account: { _id?: string; accountId?: string; id?: string }) {
  return account._id || account.accountId || account.id || ""
}

const PLATFORM_LABELS: Record<string, string> = {
  instagram: "אינסטגרם",
  facebook: "פייסבוק",
  tiktok: "טיקטוק",
}

function platformLabel(platform: string) {
  return PLATFORM_LABELS[platform] || platform
}

function isLiveStatus(status: string) {
  return ["published", "success", "posted", "live"].includes(status.toLowerCase())
}

export async function publishClinicPost(input: {
  tenantId: string
  caption: string
  mediaUrl: string
  mediaKind: "image" | "video"
  platforms: string[]
}) {
  const wanted = [...new Set(input.platforms.filter(isPlatform))]
  if (!wanted.length) {
    const error = new Error("בחרי לפחות רשת אחת.") as Error & { status?: number }
    error.status = 400
    throw error
  }
  if (!input.caption.trim()) {
    const error = new Error("צריך מלל לפוסט לפני הפרסום.") as Error & { status?: number }
    error.status = 400
    throw error
  }
  if (!isPublicHttpUrl(input.mediaUrl)) {
    const error = new Error("Zernio מקבל רק קישור ציבורי. העלי את הקובץ שוב לגלריה כדי שיישמר בענן, ואז שתפי.") as Error & { status?: number }
    error.status = 400
    throw error
  }
  const tenant = await getTenant(input.tenantId)
  if (!tenant?.profileId) {
    const error = new Error("הקליניקה עדיין לא חיברה חשבון רשתות.") as Error & { status?: number }
    error.status = 400
    throw error
  }
  const listed = await gateway(`/accounts?profileId=${encodeURIComponent(tenant.profileId)}`)
  const accounts = ((listed.accounts as { isActive?: boolean; platform?: string; _id?: string; accountId?: string; id?: string }[]) || []).filter(
    (account) => account.isActive !== false && account.platform && wanted.includes(account.platform as SocialPlatform),
  )
  const results: PublishResult[] = []
  const platforms: { platform: SocialPlatform; accountId: string }[] = []
  for (const name of wanted) {
    if (name === "tiktok" && input.mediaKind !== "video") {
      results.push({ platform: "tiktok", status: "skipped", error: TIKTOK_IMAGE_NOTE })
      continue
    }
    const account = accounts.find((item) => item.platform === name)
    const id = account ? accountIdOf(account) : ""
    if (!id) {
      results.push({ platform: name, status: "failed", error: `הפוסט לא עלה ל${platformLabel(name)}. החשבון לא מחובר.` })
      continue
    }
    platforms.push({ platform: name, accountId: id })
  }
  if (!platforms.length) {
    const error = new Error(results[0]?.error || "אין חשבון מחובר לרשתות שנבחרו") as Error & { status?: number }
    error.status = 400
    throw error
  }
  console.log("[social:publish] sending", {
    tenantId: input.tenantId,
    platforms: platforms.map((item) => item.platform),
    mediaKind: input.mediaKind,
    mediaUrl: input.mediaUrl,
  })
  const json = await gateway("/posts", {
    method: "POST",
    body: {
      content: input.caption.trim(),
      publishNow: true,
      mediaItems: [{ url: input.mediaUrl, type: input.mediaKind === "video" ? "video" : "image" }],
      platforms,
    },
  })
  const post = (json.post || json.data || {}) as {
    _id?: string
    status?: string
    platforms?: { platform?: string; status?: string; platformPostUrl?: string; platformPostId?: string; error?: string }[]
  }
  const rows = Array.isArray(post.platforms) ? post.platforms : []
  console.log("[social:publish] zernio response", {
    postId: post._id || null,
    status: post.status || "",
    platforms: rows.map((row) => ({ platform: row.platform, status: row.status, error: row.error || "", url: row.platformPostUrl || "" })),
    body: JSON.stringify(json).slice(0, 1500),
  })
  if (!rows.length) {
    const live = isLiveStatus(post.status || "")
    for (const item of platforms) {
      results.push({
        platform: item.platform,
        status: live ? "published" : "failed",
        postId: post._id || null,
        error: live ? null : `הפוסט לא עלה ל${platformLabel(item.platform)}. זרינו החזיר סטטוס ${post.status || "בלי אישור"}.`,
      })
    }
  }
  for (const row of rows) {
    const live = Boolean(row.platformPostUrl || row.platformPostId) || isLiveStatus(row.status || "")
    results.push({
      platform: row.platform || "",
      status: row.error || !live ? "failed" : "published",
      postId: row.platformPostId || post._id || null,
      postUrl: row.platformPostUrl || null,
      error: row.error || (live ? null : `הפוסט לא עלה ל${platformLabel(row.platform || "")}.`),
    })
  }
  const failed = results.filter((item) => item.status === "failed")
  const published = results.filter((item) => item.status === "published")
  if (failed.length) {
    console.error("[social:publish] failed", {
      postId: post._id || null,
      failed: failed.map((item) => ({ platform: item.platform, error: item.error })),
      published: published.map((item) => item.platform),
    })
  } else {
    console.log("[social:publish] success", {
      postId: post._id || null,
      platforms: published.map((item) => item.platform),
    })
  }
  return { postId: post._id || null, results }
}
