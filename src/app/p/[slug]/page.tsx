import { ClinicSiteView } from "@/components/clinic-site"
import { publicClinicSite } from "@/lib/whatsapp/clinic"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Params = { params: Promise<{ slug: string }> }

export default async function Page({ params }: Params) {
  const { slug } = await params
  try {
    const site = await publicClinicSite(slug)
    if (!site) {
      return <p className="px-6 py-16 text-center text-sm text-muted-foreground">האתר הזה עדיין לא פורסם. שמרי את ההגדרות של הקליניקה.</p>
    }
    return <ClinicSiteView site={site} />
  } catch {
    return <p className="px-6 py-16 text-center text-sm text-muted-foreground">האתר לא זמין כרגע.</p>
  }
}
