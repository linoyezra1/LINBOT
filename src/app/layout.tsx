import type { Metadata, Viewport } from "next"
import { Assistant } from "next/font/google"
import { AppShell } from "@/components/app-shell"
import { SiteFooter } from "@/components/site-footer"
import { Toaster } from "@/components/ui/sonner"
import { StoreProvider } from "@/lib/store"
import "./globals.css"

const assistant = Assistant({
  subsets: ["hebrew", "latin"],
  variable: "--font-assistant",
})

export const metadata: Metadata = {
  title: "סטודיו לין | יומן, בוט ו-CRM",
  description: "ניהול תורים, אישורי הגעה, תיקי לקוחות ופרסום לקליניקת גבות ומיקרופיגמנטציה",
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
