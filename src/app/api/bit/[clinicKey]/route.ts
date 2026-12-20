import { bitPage, clinicBitRedirect } from "@/lib/bit-link"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Params = { params: Promise<{ clinicKey: string }> }

export async function GET(_request: Request, { params }: Params) {
  const { clinicKey } = await params
  try {
    return await clinicBitRedirect(clinicKey)
  } catch (error) {
    console.error("[bit:redirect]", error)
    return bitPage("התשלום לא זמין כרגע", "נסי שוב בעוד כמה דקות, או פני לקליניקה.", 500)
  }
}
