import { STUDIO_LEGAL_NAME } from "@/lib/studio"
import { publicBusinessNumber } from "@/lib/whatsapp/clinic"

export async function SiteFooter() {
  let businessNumber = ""
  try {
    businessNumber = await publicBusinessNumber()
  } catch {
    businessNumber = ""
  }
  return (
    <footer className="mb-24 border-t border-border bg-card px-4 py-4 text-center text-sm text-foreground md:mb-0">
      <p>{STUDIO_LEGAL_NAME}</p>
      {businessNumber ? <p>מספר עוסק: {businessNumber}</p> : null}
    </footer>
  )
}
