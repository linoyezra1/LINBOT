"use client"

import { useEffect, useRef, useState } from "react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { clientOf, priceReply } from "@/lib/rules"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"

export function BotView() {
  const { data, setActiveClient, sendText, press, review } = useApp()
  const [draft, setDraft] = useState("")
  const endRef = useRef<HTMLDivElement>(null)
  const clientId = data.clients.some((item) => item.id === data.activeThreadClientId)
    ? data.activeThreadClientId
    : data.clients[0]?.id
  const thread = data.threads.find((item) => item.clientId === clientId)
  const messages = thread?.messages ?? []

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [messages.length, clientId])

  function submit(text: string) {
    if (!clientId || !text.trim()) return
    sendText(clientId, text)
    setDraft("")
  }

  return (
    <>
      <PageHeader title="בוט וואטסאפ" subtitle="שיחת לקוחה והתראות למנהלת" />
      <PageBody className="md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-4">
        <section className="flex min-h-[70dvh] flex-col overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <div className="border-b border-border p-3">
            <Select value={clientId} onValueChange={(value) => value && setActiveClient(value)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.clients.map((client) => (
                  <SelectItem key={client.id} value={client.id}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {messages.map((message) => (
              <div key={message.id} className={cn("flex", message.role === "client" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap",
                    message.role === "client" ? "bg-primary/15 text-foreground" : "bg-secondary text-secondary-foreground",
                  )}
                >
                  {message.text}
                  {message.buttons && message.buttons.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {message.buttons.map((button) =>
                        button.href ? (
                          <a
                            key={button.id}
                            href={button.href}
                            className="rounded-full bg-card px-2.5 py-1 text-xs font-medium text-primary ring-1 ring-primary/30"
                          >
                            {button.label}
                          </a>
                        ) : (
                          <button
                            key={button.id}
                            type="button"
                            disabled={button.used}
                            onClick={() => clientId && press(clientId, button.id)}
                            className="rounded-full bg-card px-2.5 py-1 text-xs font-medium text-primary ring-1 ring-primary/30 disabled:opacity-40"
                          >
                            {button.label}
                          </button>
                        ),
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <div className="space-y-2 border-t border-border p-3">
            <div className="flex gap-1.5 overflow-x-auto">
              {["מה המחירון", "אני רוצה מיקרובליידינג", "אני רוצה עיצוב גבות"].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => submit(prompt)}
                  className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form
              className="flex items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                submit(draft)
              }}
            >
              <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="הודעה כלקוחה" className="min-h-10" />
              <Button type="submit">שליחה</Button>
            </form>
          </div>
        </section>

        <aside className="mt-4 space-y-2 md:mt-0">
          <h2 className="text-sm font-semibold">וואטסאפ המנהלת</h2>
          <p className="text-xs text-muted-foreground">דוגמה לתשובת מחיר מהקטלוג: {priceReply(data).split("\n")[0]}</p>
          {data.alerts.map((alert) => {
            const client = alert.clientId ? clientOf(data, alert.clientId) : undefined
            return (
              <article
                key={alert.id}
                className={cn(
                  "rounded-xl p-3 ring-1",
                  alert.kind === "health" ? "bg-destructive/10 ring-destructive/30" : "bg-card ring-foreground/10",
                )}
              >
                <p className={cn("text-sm font-medium", alert.kind === "health" && "text-destructive")}>{alert.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{client ? `${client.name} · ` : ""}{alert.body}</p>
                {alert.href ? (
                  <a href={alert.href} className="mt-2 inline-block text-xs font-medium text-primary">
                    הוספה ליומן
                  </a>
                ) : null}
                {alert.reviewId && !alert.resolved ? (
                  <div className="mt-3 flex gap-2">
                    <Button type="button" size="sm" onClick={() => review(alert.reviewId!, true)}>
                      אישור גבה
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => review(alert.reviewId!, false)}>
                      דחייה
                    </Button>
                  </div>
                ) : null}
              </article>
            )
          })}
        </aside>
      </PageBody>
    </>
  )
}
