"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ArrowRight, Check, Play } from "lucide-react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { MEDIA_TONES, StatusBadge } from "@/components/badges"
import { BookDialog } from "@/components/book-dialog"
import { SocialIcon } from "@/components/social-icons"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { DAY_NAMES, formatDateOnly, formatMoney, formatTime, formatWhen, startOfDay } from "@/lib/format"
import { balanceDue, paymentLabel, treatmentOf } from "@/lib/rules"
import { useApp } from "@/lib/store"
import type { AppData, Appointment, MediaItem, SocialPlatform, SocialPost } from "@/lib/types"
import { receiptLabel, requestReceipt } from "@/lib/smartbee/browser"
import { isPublicMediaUrl, uploadPublicMedia } from "@/lib/upload-media"
import { cn } from "@/lib/utils"

const DEFAULT_POST_CAPTION =
  "#עיצובגבות #עיצובושיקוםגבותטבעיות #ראשוןלציון #מיקרובליידינג #גבותמושלמות #פריוישראל #סידורגבות #גבות"

const PHASES: Record<MediaItem["phase"], string> = {
  before: "לפני",
  after: "אחרי",
  brow: "אישור גבה",
  other: "כללי",
}

export function ClientFileView({ id }: { id: string }) {
  const { data, saveClient, addMedia, updateMedia, deleteMedia, publish, issueInvoice, markPaid, setAppointmentPrice } = useApp()
  const client = data.clients.find((item) => item.id === id)
  const [bookOpen, setBookOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [publishMediaId, setPublishMediaId] = useState<string | null>(null)
  const [acknowledgedId, setAcknowledgedId] = useState<string | null>(null)
  const [republishId, setRepublishId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [phase, setPhase] = useState<MediaItem["phase"]>("after")
  const [treatmentId, setTreatmentId] = useState("")
  const [uploading, setUploading] = useState(false)

  if (!client) {
    return (
      <>
        <PageHeader title="התיק לא נמצא" back={<Back />} />
        <PageBody>
          <Link href="/clients" className="text-sm text-primary">
            חזרה ללקוחות
          </Link>
        </PageBody>
      </>
    )
  }

  const appointments = data.appointments
    .filter((item) => item.clientId === client.id)
    .sort((a, b) => b.start.localeCompare(a.start))
  const media = data.media.filter((item) => item.clientId === client.id)
  const gallery = galleryGroups(data, client.id)
  const uploadTreatmentId = treatmentId || appointments[0]?.treatmentId || data.treatments.find((item) => item.active)?.id || ""
  const declarations = data.declarations.filter((item) => item.clientId === client.id)
  const posts = data.posts.filter((item) => item.clientId === client.id)
  const republish = media.find((item) => item.id === republishId) ?? null
  const deleteItem = media.find((item) => item.id === deleteId) ?? null
  function openPublish(itemId: string, acknowledged = false) {
    setAcknowledgedId(acknowledged ? itemId : null)
    setPublishMediaId(itemId)
    setPublishOpen(true)
  }
  function requestPublish(item: MediaItem) {
    if (publishedPlatforms(posts, item.id).length) {
      setRepublishId(item.id)
      return
    }
    openPublish(item.id)
  }

  async function onFile(file: File | undefined) {
    if (!file || !client) return
    setUploading(true)
    try {
      const uploaded = await uploadPublicMedia(file)
      const video = uploaded.kind === "video" || file.type.startsWith("video")
      addMedia({
        clientId: client.id,
        kind: video ? "video" : "image",
        phase,
        label: video ? file.name : PHASES[phase],
        tone: media.length % 6,
        src: uploaded.url,
        treatmentId: uploadTreatmentId || undefined,
        inPortfolio: false,
        portfolioTitle: video ? file.name.replace(/\.[^.]+$/, "") : PHASES[phase],
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ההעלאה נכשלה")
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <PageHeader
        title={client.name}
        subtitle={client.phone}
        back={<Back />}
        action={
          <Button type="button" onClick={() => setBookOpen(true)}>
            תור המשך
          </Button>
        }
      />
      <PageBody>
        <Tabs defaultValue="profile">
          <TabsList className="w-full max-w-full justify-start overflow-x-auto">
            <TabsTrigger value="profile">פרטים</TabsTrigger>
            <TabsTrigger value="care">טיפולים</TabsTrigger>
            <TabsTrigger value="health">הצהרות</TabsTrigger>
            <TabsTrigger value="pay">תשלומים</TabsTrigger>
            <TabsTrigger value="media">גלריה</TabsTrigger>
          </TabsList>
          <TabsContent value="profile" className="space-y-3 pt-3">
            <ProfileForm key={client.id} clientId={client.id} />
            {client.notes ? <p className="text-sm text-muted-foreground">{client.notes}</p> : null}
          </TabsContent>
          <TabsContent value="care" className="pt-4">
            <TreatmentTimeline appointments={appointments} treatmentName={(id) => treatmentOf(data, id)?.name ?? "טיפול"} />
          </TabsContent>
          <TabsContent value="health" className="space-y-2 pt-3">
            {declarations.length === 0 ? (
              <p className="text-sm text-muted-foreground">אין הצהרות חתומות. בטיפולי מיקרופיגמנטציה נדרשת חתימה לפני כל טיפול.</p>
            ) : null}
            {declarations.map((item) => (
              <article key={item.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                <p className="text-sm font-medium">נחתם {formatWhen(item.signedAt)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.fullName} · תאריך לידה {formatDateOnly(item.birthDate)}
                </p>
                <ul className="mt-2 space-y-1 text-xs">
                  {item.answers.map((answer) => (
                    <li key={answer.id}>
                      {answer.question} · {answer.value === "yes" ? "כן" : "לא"}
                    </li>
                  ))}
                </ul>
                {item.signature ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.signature} alt="חתימה" className="mt-3 h-16 rounded-lg border border-border bg-white" />
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">חתימה שמורה בתיק.</p>
                )}
              </article>
            ))}
          </TabsContent>
          <TabsContent value="pay" className="space-y-2 pt-3">
            {appointments.map((appointment) => {
              const treatment = treatmentOf(data, appointment.treatmentId)
              return (
                <article key={appointment.id} className="rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                  <p className="text-sm font-medium">{treatment?.name}</p>
                  <p className="text-xs text-muted-foreground">{formatWhen(appointment.start)}</p>
                  <p className="mt-2 text-sm">
                    מקדמה {formatMoney(appointment.depositDue)} · יתרה {formatMoney(balanceDue(appointment))}
                  </p>
                  <Field label="מחיר לתור הזה">
                    <Input
                      type="number"
                      value={appointment.price}
                      onChange={(event) => setAppointmentPrice(appointment.id, Number(event.target.value))}
                    />
                  </Field>
                  <p className="text-xs text-muted-foreground">{paymentLabel(appointment)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => markPaid(appointment.id, "deposit", !appointment.depositPaid)}>
                      {appointment.depositPaid ? "ביטול מקדמה" : "סימון מקדמה"}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => markPaid(appointment.id, "balance", !appointment.balancePaid)}>
                      {appointment.balancePaid ? "ביטול יתרה" : "סימון יתרה"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        if (!appointment.depositPaid && !appointment.balancePaid) {
                          toast.error("אפשר להפיק קבלה רק אחרי שסומן תשלום.")
                          return
                        }
                        const paidAmount =
                          (appointment.depositPaid ? appointment.depositDue : 0) + (appointment.balancePaid ? balanceDue(appointment) : 0)
                        void requestReceipt({
                          tenantId: data.settings.tenantId,
                          appointmentId: appointment.id,
                          clientId: client.id,
                          kind: "paid",
                          customerName: client.name,
                          customerPhone: client.phone,
                          description: treatment?.name || "טיפול",
                          amount: paidAmount,
                        })
                          .then((receipt) => issueInvoice(appointment.id, receiptLabel(receipt)))
                          .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "הפקת הקבלה נכשלה."))
                      }}
                    >
                      {appointment.invoiceIssued ? appointment.invoiceNumber : "הפק קבלה"}
                    </Button>
                  </div>
                </article>
              )
            })}
          </TabsContent>
          <TabsContent value="media" className="space-y-3 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                className="mt-6"
                onClick={() => {
                  const first = media[0]
                  if (!first) return
                  requestPublish(first)
                }}
                disabled={media.length === 0}
              >
                <span className="inline-flex items-center gap-1.5">
                  פרסום
                  <SocialIcon platform="instagram" className="size-4" />
                  <SocialIcon platform="facebook" className="size-4" />
                  <SocialIcon platform="tiktok" className="size-4" />
                </span>
              </Button>
              <Field label="טיפול">
                <select
                  value={uploadTreatmentId}
                  onChange={(event) => setTreatmentId(event.target.value)}
                  className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
                >
                  {data.treatments
                    .filter((item) => item.active)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="שיוך">
                <select
                  value={phase}
                  onChange={(event) => setPhase(event.target.value as MediaItem["phase"])}
                  className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
                >
                  <option value="before">לפני</option>
                  <option value="after">אחרי</option>
                  <option value="other">כללי</option>
                </select>
              </Field>
              <Button type="button" className="mt-6" variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? "מעלים..." : "העלאה"}
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(event) => {
                  void onFile(event.target.files?.[0])
                  event.target.value = ""
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">התמונה או הסרטון נשמרים בענן. סימון תמונה מכניס אותה לתיק העבודות בוואטסאפ, עם הכותרת שכותבים מתחתיה.</p>
            {gallery.map((group) => (
              <section key={group.key} className="space-y-2">
                <h2 className="text-sm font-semibold">{group.name}</h2>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {group.items.map((item) => (
                    <GalleryCard
                      key={item.id}
                      item={item}
                      published={publishedPlatforms(posts, item.id)}
                      onOpen={() => requestPublish(item)}
                      onDelete={() => setDeleteId(item.id)}
                      onPortfolio={(checked) =>
                        updateMedia(item.id, {
                          inPortfolio: checked,
                          portfolioTitle: item.portfolioTitle || item.label,
                        })
                      }
                      onTitle={(portfolioTitle) => updateMedia(item.id, { portfolioTitle })}
                    />
                  ))}
                </div>
              </section>
            ))}
            {posts.length > 0 ? (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold">פורסם לרשתות</h2>
                {posts.map((post) => (
                  <article key={post.id} className="rounded-xl bg-card p-3 text-sm ring-1 ring-foreground/10">
                    <p>{post.caption}</p>
                    <p className="mt-1 flex gap-1.5 text-muted-foreground">
                      {post.platforms.map((platform) => (
                        <SocialIcon key={platform} platform={platform} className="size-4" />
                      ))}
                    </p>
                  </article>
                ))}
              </div>
            ) : null}
          </TabsContent>
        </Tabs>
      </PageBody>
      <BookDialog open={bookOpen} onOpenChange={setBookOpen} preset={{ clientId: client.id }} />
      <PublishDialog
        open={publishOpen}
        media={media}
        mediaId={publishMediaId}
        posts={posts}
        acknowledgedId={acknowledgedId}
        clientId={client.id}
        tenantId={data.settings.tenantId || "clinic-lin"}
        onClose={() => {
          setPublishOpen(false)
          setAcknowledgedId(null)
        }}
        onSelect={setPublishMediaId}
        publish={publish}
      />
      <RepublishDialog
        open={!!republish}
        kind={republish?.kind || "image"}
        platforms={republish ? publishedPlatforms(posts, republish.id) : []}
        onCancel={() => setRepublishId(null)}
        onConfirm={() => {
          if (!republish) return
          const id = republish.id
          setRepublishId(null)
          openPublish(id, true)
        }}
      />
      <ConfirmDeleteDialog
        open={!!deleteItem}
        onOpenChange={(next) => {
          if (!next) setDeleteId(null)
        }}
        title="מחיקה מהגלריה"
        description={deleteItem?.kind === "video" ? "למחוק את הסרטון מהגלריה?" : "למחוק את התמונה מהגלריה?"}
        warning={deleteItem?.inPortfolio ? "היא גם תצא מתיק העבודות." : null}
        confirmLabel="כן, מחקי"
        onConfirm={() => {
          if (!deleteItem) return
          deleteMedia(deleteItem.id)
          setDeleteId(null)
        }}
      />
    </>
  )
}

function ProfileForm({ clientId }: { clientId: string }) {
  const { data, saveClient } = useApp()
  const client = data.clients.find((item) => item.id === clientId)!
  const [name, setName] = useState(client.name)
  const [phone, setPhone] = useState(client.phone)
  const [birthDate, setBirthDate] = useState(client.birthDate ?? "")
  const [notes, setNotes] = useState(client.notes)
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        saveClient({ ...client, name, phone, birthDate: birthDate || undefined, notes })
      }}
    >
      <Field label="שם מלא">
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="טלפון">
        <Input value={phone} onChange={(event) => setPhone(event.target.value)} dir="ltr" className="text-left" />
      </Field>
      <Field label="תאריך לידה" hint="נשמר גם מהצהרת הבריאות, ומשמש להטבת יום הולדת.">
        <Input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} />
      </Field>
      <Field label="הערות">
        <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
      <Button type="submit">שמירה</Button>
    </form>
  )
}

function galleryGroups(data: AppData, clientId: string) {
  const media = data.media.filter((item) => item.clientId === clientId)
  const buckets = new Map<string, MediaItem[]>()
  for (const item of media) {
    const linked = item.treatmentId || data.appointments.find((appointment) => appointment.id === item.appointmentId)?.treatmentId || ""
    const key = linked || "none"
    const list = buckets.get(key) || []
    list.push(item)
    buckets.set(key, list)
  }
  const ordered: { key: string; name: string; items: MediaItem[] }[] = []
  for (const treatment of data.treatments) {
    const items = buckets.get(treatment.id)
    if (items?.length) ordered.push({ key: treatment.id, name: treatment.name, items })
  }
  for (const [key, items] of buckets) {
    if (!ordered.some((group) => group.key === key)) {
      ordered.push({ key, name: key === "none" ? "בלי שיוך לטיפול" : treatmentOf(data, key)?.name || "טיפול", items })
    }
  }
  return ordered
}

function GalleryCard({
  item,
  published,
  onOpen,
  onDelete,
  onPortfolio,
  onTitle,
}: {
  item: MediaItem
  published: SocialPlatform[]
  onOpen: () => void
  onDelete: () => void
  onPortfolio: (checked: boolean) => void
  onTitle: (title: string) => void
}) {
  const timer = useRef<number | null>(null)
  const point = useRef<{ x: number; y: number } | null>(null)
  const armed = useRef(false)
  const suppressClick = useRef(false)
  const [holding, setHolding] = useState(false)

  function stopTimer() {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
  }
  function resetHold() {
    stopTimer()
    point.current = null
    armed.current = false
    setHolding(false)
  }
  useEffect(() => () => stopTimer(), [])

  return (
    <div className={cn("overflow-hidden rounded-xl ring-1 ring-foreground/10", holding && "ring-destructive")}>
      <button
        type="button"
        className="block w-full text-start select-none"
        style={{ WebkitTouchCallout: "none" }}
        onContextMenu={(event) => {
          event.preventDefault()
          suppressClick.current = true
          onDelete()
        }}
        onPointerDown={(event) => {
          if (event.pointerType === "mouse" && event.button !== 0) return
          armed.current = false
          point.current = { x: event.clientX, y: event.clientY }
          setHolding(true)
          stopTimer()
          timer.current = window.setTimeout(() => {
            armed.current = true
          }, 550)
        }}
        onPointerMove={(event) => {
          if (!point.current) return
          const dx = event.clientX - point.current.x
          const dy = event.clientY - point.current.y
          if (dx * dx + dy * dy > 64) resetHold()
        }}
        onPointerUp={() => {
          const remove = armed.current
          resetHold()
          if (!remove) return
          suppressClick.current = true
          onDelete()
        }}
        onPointerCancel={resetHold}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false
            return
          }
          onOpen()
        }}
      >
        <Tile item={item} />
      </button>
      <div className="space-y-2 px-2 py-2">
        <p className="text-[11px]">
          {PHASES[item.phase]} · {item.kind === "video" ? "סרטון" : "תמונה"}
        </p>
        {published.length > 0 ? (
          <p className="flex items-center gap-1" aria-label="פורסם ברשתות">
            {published.map((platform) => (
              <SocialIcon key={platform} platform={platform} className="size-4" />
            ))}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={onOpen}>
            פרסום
          </Button>
          {published.length > 0 ? (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-success">
              <Check className="size-3.5" />
              פורסם
            </span>
          ) : null}
        </div>
        {item.kind === "image" ? (
          <>
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={item.inPortfolio} onCheckedChange={(checked) => onPortfolio(checked === true)} />
              בתיק העבודות
            </label>
            {item.inPortfolio ? (
              <Input
                value={item.portfolioTitle}
                onChange={(event) => onTitle(event.target.value)}
                placeholder="כותרת שתישלח עם התמונה"
                className="h-8 text-xs"
              />
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  )
}

function Tile({ item }: { item: MediaItem }) {
  if (item.kind === "video" && item.src) {
    return <video src={item.src} className="aspect-[4/5] w-full object-cover" muted playsInline />
  }
  if (item.src && isPublicMediaUrl(item.src)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.src} alt={item.label} className="aspect-[4/5] w-full object-cover" />
  }
  if (item.src?.startsWith("data:image")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.src} alt={item.label} className="aspect-[4/5] w-full object-cover" />
  }
  return (
    <div className={cn("flex aspect-[4/5] items-center justify-center text-xs font-medium text-foreground/70", MEDIA_TONES[item.tone % MEDIA_TONES.length])}>
      {item.kind === "video" ? <Play className="size-6" /> : item.label}
    </div>
  )
}

function PublishDialog({
  open,
  media,
  mediaId,
  posts,
  acknowledgedId,
  clientId,
  tenantId,
  onClose,
  onSelect,
  publish,
}: {
  open: boolean
  media: MediaItem[]
  mediaId: string | null
  posts: SocialPost[]
  acknowledgedId: string | null
  clientId: string
  tenantId: string
  onClose: () => void
  onSelect: (id: string) => void
  publish: (input: { clientId: string; mediaId: string; caption: string; platforms: SocialPlatform[] }) => boolean
}) {
  const selected = media.find((item) => item.id === mediaId) ?? null
  const video = selected?.kind === "video"
  const [caption, setCaption] = useState(DEFAULT_POST_CAPTION)
  useEffect(() => {
    if (!open) return
    setCaption(DEFAULT_POST_CAPTION)
    setPlatforms(["instagram", "facebook", "tiktok"])
  }, [open])
  const [platforms, setPlatforms] = useState<SocialPlatform[]>(["instagram", "facebook", "tiktok"])
  const [sending, setSending] = useState(false)
  const [confirmPlatforms, setConfirmPlatforms] = useState<SocialPlatform[] | null>(null)
  const pendingChosen = useRef<SocialPlatform[] | null>(null)
  const already = selected ? publishedPlatforms(posts, selected.id) : []
  function toggle(platform: SocialPlatform, checked: boolean) {
    setPlatforms((current) => (checked ? [...new Set([...current, platform])] : current.filter((item) => item !== platform)))
  }
  function choose(item: MediaItem) {
    onSelect(item.id)
  }
  function beginSend(nextPlatforms: SocialPlatform[]) {
    if (!selected) return
    const overlap = publishedPlatforms(posts, selected.id).filter((platform) => nextPlatforms.includes(platform))
    if (overlap.length && selected.id !== acknowledgedId) {
      pendingChosen.current = nextPlatforms
      setConfirmPlatforms(overlap)
      return
    }
    void send(nextPlatforms)
  }
  async function send(nextPlatforms: SocialPlatform[]) {
    if (!selected) return
    if (!isPublicMediaUrl(selected.src)) {
      toast.error("לקובץ הזה אין קישור ציבורי. העלי אותו שוב לגלריה, ואז אפשר לשתף אותו.")
      return
    }
    const chosen = selected.kind === "video" ? nextPlatforms : nextPlatforms.filter((item) => item !== "tiktok")
    if (chosen.length === 0) {
      toast.error(selected.kind === "video" ? "בחרי לפחות רשת אחת." : "לתמונה צריך אינסטגרם או פייסבוק. טיקטוק מקבל סרטון.")
      return
    }
    setSending(true)
    try {
      const response = await fetch("/api/social/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          caption,
          mediaUrl: selected.src || "",
          mediaKind: selected.kind,
          platforms: chosen,
        }),
      })
      const body = (await response.json()) as {
        error?: string
        results?: { platform: string; status: string; error?: string | null }[]
      }
      const published = (body.results || []).filter((item) => item.status === "published").map((item) => item.platform)
      const failed = (body.results || []).filter((item) => item.status === "failed")
      if (!response.ok || published.length === 0) {
        toast.error(body.error || failed.map((item) => item.error).filter(Boolean).join(" ") || "הפוסט לא עלה.")
        return
      }
      const ok = publish({
        clientId,
        mediaId: selected.id,
        caption,
        platforms: chosen.filter((platform) => published.includes(platform)),
      })
      if (!ok) return
      const names = published.map((platform) => (platform === "instagram" ? "אינסטגרם" : platform === "facebook" ? "פייסבוק" : platform === "tiktok" ? "טיקטוק" : platform))
      toast.success(`הפוסט עלה ל${names.join(" ול")}.`)
      if (failed.length) toast.error(failed.map((item) => item.error).filter(Boolean).join(" ") || "חלק מהרשתות לא עלו.")
      setCaption(DEFAULT_POST_CAPTION)
      onClose()
    } catch {
      toast.error("הפוסט לא עלה. אין קשר לשרת.")
    } finally {
      setSending(false)
    }
  }
  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>פרסום ברשתות החברתיות</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="בחירת מדיה">
            <div className="grid grid-cols-3 gap-2">
              {media.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => choose(item)}
                  className={cn("overflow-hidden rounded-lg text-start ring-1", item.id === selected?.id ? "ring-primary" : "ring-foreground/10")}
                >
                  <Tile item={item} />
                </button>
              ))}
            </div>
          </Field>
          {selected ? <Tile item={selected} /> : <p className="text-sm text-muted-foreground">אין מדיה בגלריה.</p>}
          <Field label="מלל הפוסט">
            <Textarea value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="הטקסט שעולה לרשתות" />
          </Field>
          <div className="space-y-2">
            <PlatformRow platform="instagram" checked={platforms.includes("instagram")} onChange={(checked) => toggle("instagram", checked)} />
            <PlatformRow platform="facebook" checked={platforms.includes("facebook")} onChange={(checked) => toggle("facebook", checked)} />
            <PlatformRow
              platform="tiktok"
              checked={platforms.includes("tiktok")}
              onChange={(checked) => toggle("tiktok", checked)}
              hint={video ? (isPublicMediaUrl(selected?.src) ? "הסרטון יישלח מהקישור הציבורי." : "העלי את הסרטון שוב כדי לקבל קישור ציבורי.") : "לתמונה אפשר להסיר את הסימון. טיקטוק מקבל סרטון."}
            />
          </div>
        </div>
        <DialogFooter>
          {already.length ? (
            <span className="inline-flex items-center gap-0.5 text-sm font-medium text-success">
              <Check className="size-4" />
              פורסם
            </span>
          ) : null}
          <Button type="button" disabled={sending || !selected} onClick={() => beginSend(platforms)}>
            פרסום
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <RepublishDialog
      open={!!confirmPlatforms}
      kind={selected?.kind || "image"}
      platforms={confirmPlatforms || []}
      onCancel={() => {
        pendingChosen.current = null
        setConfirmPlatforms(null)
      }}
      onConfirm={() => {
        const chosen = pendingChosen.current
        pendingChosen.current = null
        setConfirmPlatforms(null)
        if (chosen) void send(chosen)
      }}
    />
    </>
  )
}

function RepublishDialog({
  open,
  kind,
  platforms,
  onCancel,
  onConfirm,
}: {
  open: boolean
  kind: MediaItem["kind"]
  platforms: SocialPlatform[]
  onCancel: () => void
  onConfirm: () => void
}) {
  const noun = kind === "video" ? "סרטון זה כבר פורסם" : "תמונה זו כבר פורסמה"
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>פרסום חוזר</DialogTitle>
          <DialogDescription>
            {noun} {inNetworks(platforms)}. האם לפרסם שוב?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            ביטול
          </Button>
          <Button type="button" onClick={onConfirm}>
            פרסום שוב
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function publishedPlatforms(posts: SocialPost[], mediaId: string) {
  const found = new Set<SocialPlatform>()
  for (const post of posts) {
    if (post.mediaId !== mediaId) continue
    for (const platform of post.platforms) found.add(platform)
  }
  return (["instagram", "facebook", "tiktok"] as SocialPlatform[]).filter((platform) => found.has(platform))
}

function inNetworks(platforms: SocialPlatform[]) {
  const names = platforms.map((platform) => (platform === "instagram" ? "באינסטגרם" : platform === "facebook" ? "בפייסבוק" : "בטיקטוק"))
  if (names.length <= 1) return names[0] || ""
  return `${names.slice(0, -1).join(", ")} ו${names[names.length - 1]}`
}

function PlatformRow({
  platform,
  checked,
  onChange,
  hint,
  disabled,
}: {
  platform: SocialPlatform
  checked: boolean
  onChange: (checked: boolean) => void
  hint?: string
  disabled?: boolean
}) {
  const name = platform === "instagram" ? "אינסטגרם" : platform === "facebook" ? "פייסבוק" : "טיקטוק"
  return (
    <label className={cn("flex items-start gap-2 text-sm", disabled && "opacity-60")}>
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={(value) => onChange(value === true)} className="mt-0.5" aria-label={name} />
      <span>
        <SocialIcon platform={platform} />
        {hint ? <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  )
}

function TreatmentTimeline({
  appointments,
  treatmentName,
}: {
  appointments: Appointment[]
  treatmentName: (id: string) => string
}) {
  const future = appointments.filter((item) => dayDiff(item.start) < 0).sort((a, b) => b.start.localeCompare(a.start))
  const history = appointments.filter((item) => dayDiff(item.start) >= 0).sort((a, b) => b.start.localeCompare(a.start))

  return (
    <div>
      <p className="mb-4 text-sm font-medium">{appointments.length} תורים</p>
      {appointments.length === 0 ? <p className="text-sm text-muted-foreground">עדיין אין טיפולים.</p> : null}
      {appointments.length > 0 ? (
        <div className="relative">
          <div className="absolute start-[5px] top-2 bottom-3 w-px bg-border" />
          <div>
            {future.map((appointment) => (
              <VisitRow key={appointment.id} appointment={appointment} name={treatmentName(appointment.treatmentId)} />
            ))}
            <div className="flex items-center gap-3 py-1">
              <span className="relative z-10 size-2.5 shrink-0 rounded-full bg-primary" />
              <span className="text-sm font-semibold">היום</span>
            </div>
            <div className="pt-3">
              {history.map((appointment) => (
                <VisitRow key={appointment.id} appointment={appointment} name={treatmentName(appointment.treatmentId)} />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function VisitRow({ appointment, name }: { appointment: Appointment; name: string }) {
  const when = new Date(appointment.start)
  const stamp = numericDate(when)
  return (
    <div className="pb-4">
      <div className="flex items-center gap-3">
        <span className="relative z-10 size-2.5 shrink-0 rounded-full border-2 border-primary/40 bg-background" />
        <span className="text-sm font-semibold">{relativeDay(dayDiff(appointment.start))}</span>
        <span className="text-xs text-muted-foreground">{stamp}</span>
      </div>
      <article className="ms-6 mt-2 rounded-2xl border border-border bg-card px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-semibold">{name}</p>
          {appointment.status === "completed" ? (
            <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-success/15 px-2.5 text-xs font-medium text-success">
              התקיים
            </span>
          ) : (
            <StatusBadge status={appointment.status} />
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {DAY_NAMES[when.getDay()]} · {stamp} · {formatTime(appointment.start)}
        </p>
      </article>
    </div>
  )
}

function dayDiff(iso: string) {
  const day = startOfDay(new Date(iso)).getTime()
  const today = startOfDay(new Date()).getTime()
  return Math.round((today - day) / 86_400_000)
}

function relativeDay(days: number) {
  if (days === 0) return "היום"
  if (days === 1) return "אתמול"
  if (days === -1) return "מחר"
  if (days > 1) return `לפני ${days} ימים`
  return `בעוד ${Math.abs(days)} ימים`
}

function numericDate(date: Date) {
  const day = String(date.getDate()).padStart(2, "0")
  const month = String(date.getMonth() + 1).padStart(2, "0")
  return `${day}/${month}/${date.getFullYear()}`
}

function Back() {
  return (
    <Link href="/clients" className="flex size-8 items-center justify-center rounded-lg text-foreground hover:bg-muted" aria-label="חזרה">
      <ArrowRight className="size-5" />
    </Link>
  )
}
