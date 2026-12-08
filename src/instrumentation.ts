export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { sweepReminders } = await import("@/lib/whatsapp/clinic")
  const globalForReminders = globalThis as unknown as { linbotReminders?: boolean }
  if (globalForReminders.linbotReminders) return
  globalForReminders.linbotReminders = true
  const run = () => {
    void sweepReminders().catch((error) => console.error("[whatsapp:reminders]", error))
  }
  setTimeout(run, 15000)
  setInterval(run, 15 * 60 * 1000)
}
