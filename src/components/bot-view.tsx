"use client"

import { useEffect, useRef, useState } from "react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"

type ChatMessage = { id: string; direction: string; body: string; at: string }
type Thread = { clientId: string; name: string; phone: string; messages: ChatMessage[] }

export function BotView() {
  const { data } = useApp()
  const tenantId = data.settings.tenantId || "clinic-lin"
  const [threads, setThreads] = useState<Thread[]>([])
  const [clientId, setClientId] = useState("")
  const [unavailable, setUnavailable] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const selected = threads.find((thread) => thread.clientId === clientId) || threads[0]
  const messages = selected?.messages ?? []

  useEffect(() => {
    let stopped = false
    async function load() {
      try {
        const response = await fetch(`/api/whatsapp/conversations?tenantId=${encodeURIComponent(tenantId)}`)
        const body = (await response.json()) as { threads?: Thread[] }
        if (stopped) return
        setUnavailable(!response.ok)
        setThreads(body.threads || [])
      } catch {
        if (!stopped) setUnavailable(true)
      }
    }
    void load()
    const timer = window.setInterval(() => void load(), 5000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [tenantId])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [messages.length, selected?.clientId])

  return (
    <>
      <PageHeader title="בוט וואטסאפ" subtitle="השיחות האמיתיות עם הלקוחות" />
      <PageBody className="md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-4">
        <section className="flex min-h-[70dvh] flex-col overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <div className="border-b border-border p-3">
            {threads.length ? (
              <Select value={selected?.clientId} onValueChange={(value) => value && setClientId(value)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="בחרי שיחה" />
                </SelectTrigger>
                <SelectContent>
                  {threads.map((thread) => (
                    <SelectItem key={thread.clientId} value={thread.clientId}>
                      {thread.name} · {displayPhone(thread.phone)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-sm text-muted-foreground">{unavailable ? "השיחות לא זמינות כרגע." : "עדיין אין שיחות."}</p>
            )}
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {!messages.length ? (
              <p className="text-sm text-muted-foreground">
                כאן יופיעו ההודעות שהלקוחה שלחה וההודעות שהבוט החזיר, לפי הסדר שבו הן נשלחו בוואטסאפ.
              </p>
            ) : null}
            {messages.map((message) => {
              const incoming = message.direction === "in"
              return (
                <div key={message.id} className={cn("flex", incoming ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap",
                      incoming ? "bg-primary/15 text-foreground" : "bg-secondary text-secondary-foreground",
                    )}
                  >
                    <p className="mb-1 text-[10px] font-medium text-muted-foreground">{incoming ? "לקוחה" : "בוט"}</p>
                    {message.body}
                    <p className="mt-1 text-[10px] text-muted-foreground">{formatWhen(message.at)}</p>
                  </div>
                </div>
              )
            })}
            <div ref={endRef} />
          </div>
        </section>

        <aside className="mt-4 space-y-2 md:mt-0">
          <h2 className="text-sm font-semibold">שיחות</h2>
          <p className="text-xs text-muted-foreground">המסך מתעדכן לבד כל כמה שניות.</p>
          {threads.map((thread) => {
            const last = thread.messages.at(-1)
            return (
              <button
                key={thread.clientId}
                type="button"
                onClick={() => setClientId(thread.clientId)}
                className={cn(
                  "block w-full rounded-xl p-3 text-start ring-1",
                  thread.clientId === selected?.clientId ? "bg-primary/10 ring-primary/30" : "bg-card ring-foreground/10",
                )}
              >
                <p className="text-sm font-medium">{thread.name}</p>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{last?.body}</p>
              </button>
            )
          })}
        </aside>
      </PageBody>
    </>
  )
}

function displayPhone(value: string) {
  return value.replace(/^whatsapp:/, "")
}

function formatWhen(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("he-IL", {
    timeZone: "Asia/Jerusalem",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}
