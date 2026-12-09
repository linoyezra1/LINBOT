export function isPublicMediaUrl(value: string | undefined) {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

export async function uploadPublicMedia(file: File) {
  const body = new FormData()
  body.append("file", file)
  const response = await fetch("/api/media/upload", { method: "POST", body })
  const json = (await response.json().catch(() => null)) as { url?: string; kind?: "image" | "video"; error?: string } | null
  if (!response.ok || !json?.url) throw new Error(json?.error || "ההעלאה נכשלה")
  return { url: json.url, kind: json.kind === "video" ? ("video" as const) : ("image" as const) }
}
