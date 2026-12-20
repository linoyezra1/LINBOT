import { bitPage } from "@/lib/bit-link"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  return bitPage("חסר מזהה קליניקה", "קישור התשלום צריך לכלול את מזהה הקליניקה, כדי לפתוח את הביט שלה.")
}
