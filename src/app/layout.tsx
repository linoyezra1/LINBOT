import type { Metadata, Viewport } from "next"
import { Assistant } from "next/font/google"
import { AppShell } from "@/components/app-shell"
import { SiteFooter } from "@/components/site-footer"
import { Toaster } from "@/components/ui/sonner"
import { prisma } from "@/lib/prisma"
import { StoreProvider } from "@/lib/store"
import { STUDIO_LEGAL_NAME } from "@/lib/studio"
import "./globals.css"

const assistant = Assistant({
  subsets: ["hebrew", "latin"],
  variable: "--font-assistant",
})

function studioTitle(name?: string | null) {
  const trimmed = name?.trim()
  if (!trimmed || trimmed === "סטודיו לין") return STUDIO_LEGAL_NAME
  return trimmed
}

export async function generateMetadata(): Promise<Metadata> {
  let title = STUDIO_LEGAL_NAME
  try {
    const clinic = await prisma.clinicProfile.findUnique({ where: { tenantId: "clinic-lin" }, select: { name: true } })
    title = studioTitle(clinic?.name)
  } catch {
    title = STUDIO_LEGAL_NAME
  }
  return {
    title,
    applicationName: title,
    description: "ניהול תורים, אישורי הגעה, תיקי לקוחות ופרסום לקליניקת גבות ומיקרופיגמנטציה",
    openGraph: { title, siteName: title },
  }
}

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#8d79b0",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="he" dir="rtl" className="light bg-background">
      <body className={`${assistant.variable} font-sans antialiased`}>
        <StoreProvider>
          <AppShell>{children}</AppShell>
        </StoreProvider>
        <SiteFooter />
        <Toaster position="top-center" richColors />
      </body>
    </html>
  )
}
