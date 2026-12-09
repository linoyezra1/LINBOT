import { createHash } from "node:crypto"

export function cloudinaryConfig() {
  return {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
    apiKey: process.env.CLOUDINARY_API_KEY || "",
    apiSecret: process.env.CLOUDINARY_API_SECRET || "",
  }
}

export async function uploadToCloudinary(file: File) {
  const { cloudName, apiKey, apiSecret } = cloudinaryConfig()
  if (!cloudName || !apiKey || !apiSecret) {
    const error = new Error("חסרים פרטי Cloudinary בשרת.") as Error & { status?: number }
    error.status = 500
    throw error
  }
  const timestamp = String(Math.floor(Date.now() / 1000))
  const folder = "LINBOT"
  const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`).digest("hex")
  const body = new FormData()
  body.append("file", file, file.name || "upload")
  body.append("api_key", apiKey)
  body.append("timestamp", timestamp)
  body.append("signature", signature)
  body.append("folder", folder)
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, { method: "POST", body })
  const json = (await response.json().catch(() => null)) as { secure_url?: string; resource_type?: string; error?: { message?: string } } | null
  if (!response.ok || !json?.secure_url) {
    const error = new Error(json?.error?.message || "Cloudinary לא קיבל את הקובץ.") as Error & { status?: number }
    error.status = 502
    throw error
  }
  return {
    url: json.secure_url,
    kind: json.resource_type === "video" ? ("video" as const) : ("image" as const),
  }
}
