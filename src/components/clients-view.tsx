"use client"

import Link from "next/link"
import { Phone } from "lucide-react"
import { useMemo, useState } from "react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { BookDialog } from "@/components/book-dialog"
import { Field } from "@/components/field"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { uid } from "@/lib/format"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"

export function ClientsView() {
  const { data, saveClient } = useApp()
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [bookFor, setBookFor] = useState<string>()
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const clients = useMemo(() => {
    const q = query.trim()
    return data.clients
      .filter((client) => !q || client.name.includes(q) || client.phone.includes(q))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, "he"))
  }, [data.clients, query])

  return (
    <>
      <PageHeader
        title="לקוחות"
        subtitle={`${data.clients.length} תיקים`}
        action={
          <Button type="button" onClick={() => setOpen(true)}>
            לקוחה חדשה
          </Button>
        }
      />
      <PageBody>
        <Field label="חיפוש">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="שם או טלפון" />
        </Field>
        <div className="space-y-2">
          {clients.map((client) => {
            const count = data.appointments.filter((item) => item.clientId === client.id && item.status !== "cancelled").length
            return (
              <article key={client.id} className="flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                <Link href={`/clients/${client.id}`} className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{client.name}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{count} תורים בתיק</p>
                </Link>
                <a
                  href={whatsappHref(client.phone)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`וואטסאפ אל ${client.name}`}
                  className={cn(buttonVariants({ variant: "outline", size: "icon" }), "text-[#128C7E]")}
                >
                  <WhatsAppIcon />
                </a>
                <a
                  href={phoneHref(client.phone)}
                  aria-label={`חיוג אל ${client.name}`}
                  className={cn(buttonVariants({ variant: "outline", size: "icon" }))}
                >
                  <Phone className="size-4" />
                </a>
                <Button type="button" size="sm" variant="outline" onClick={() => setBookFor(client.id)}>
                  תור
                </Button>
              </article>
            )
          })}
          {clients.length === 0 ? <p className="text-sm text-muted-foreground">אין לקוחות שמתאימות לחיפוש.</p> : null}
        </div>
      </PageBody>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>לקוחה חדשה</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="שם מלא">
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="טלפון">
              <Input value={phone} onChange={(event) => setPhone(event.target.value)} dir="ltr" className="text-left" />
            </Field>
          </div>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                if (!name.trim() || !phone.trim()) return
                saveClient({ id: uid("c"), name: name.trim(), phone: phone.trim(), notes: "" })
                setName("")
                setPhone("")
                setOpen(false)
              }}
            >
              שמירה
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <BookDialog
        open={!!bookFor}
        onOpenChange={(next) => !next && setBookFor(undefined)}
        preset={bookFor ? { clientId: bookFor } : undefined}
      />
    </>
  )
}

function internationalDigits(phone: string) {
  let digits = phone.replace(/\D/g, "")
  if (digits.startsWith("972")) digits = digits.slice(3)
  if (digits.startsWith("0")) digits = digits.slice(1)
  return `972${digits}`
}

function phoneHref(phone: string) {
  return `tel:+${internationalDigits(phone)}`
}

function whatsappHref(phone: string) {
  return `https://wa.me/${internationalDigits(phone)}`
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 fill-current">
      <path d="M20.5 3.5A11 11 0 0 0 2.1 17.2L1 23l5.9-1.1A11 11 0 0 0 20.5 3.5Zm-8.5 17a9.1 9.1 0 0 1-4.6-1.3l-.3-.2-3.5.7.7-3.4-.2-.3A9.1 9.1 0 1 1 12 20.5Zm5-6.8c-.3-.1-1.6-.8-1.8-.9s-.4-.1-.6.1-.7.9-.8 1-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.2-.3a.5.5 0 0 0 0-.5c0-.1-.6-1.4-.8-1.9s-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 12 12 0 0 0 4.5 4 15 15 0 0 0 1.5.5 3.6 3.6 0 0 0 1.7.1 2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.1-.3-.2-.6-.3Z" />
    </svg>
  )
}
