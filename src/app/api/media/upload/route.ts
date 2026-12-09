import { uploadToCloudinary } from "@/lib/cloudinary"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  try {
    const form = await request.formData()
    const file = form.get("file")
    if (!(file instanceof File) || file.size === 0) {
      return Response.json({ error: "לא נבחר קובץ." }, { status: 400 })
    }
    const uploaded = await uploadToCloudinary(file)
    return Response.json(uploaded)
  } catch (error) {
    const status = (error as { status?: number }).status || 500
    console.error("[media:upload]", error)
    return Response.json({ error: error instanceof Error ? error.message : "ההעלאה נכשלה" }, { status })
  }
}
