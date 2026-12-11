"use client"

import { useRouter } from "next/navigation"
import { Menu } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { PageBody, PageHeader } from "@/components/app-shell"
import { MEDIA_TONES } from "@/components/badges"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { useApp } from "@/lib/store"
import { uploadPublicMedia } from "@/lib/upload-media"
import type { MediaItem } from "@/lib/types"
import { cn } from "@/lib/utils"

export function GalleryView() {
  const router = useRouter()
  const { data, updateMedia, addMedia } = useApp()
  const images = data.media.filter((item) => item.kind === "image" && item.inPortfolio)
  const [editing, setEditing] = useState<MediaItem | null>(null)
  const [title, setTitle] = useState("")
  const [addOpen, setAddOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [description, setDescription] = useState("")
  const [preview, setPreview] = useState("")
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (!file) {
      setPreview("")
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function closeAdd() {
    setAddOpen(false)
    setFile(null)
    setDescription("")
  }

  async function addImage() {
    if (!file) {
      toast.error("צריך לבחור תמונה.")
      return
    }
    const caption = description.trim()
    if (!caption) {
      toast.error("צריך תיאור לתמונה.")
      return
    }
    setUploading(true)
    try {
      const uploaded = await uploadPublicMedia(file)
      addMedia({
        clientId: "",
        kind: "image",
        phase: "other",
        label: caption,
        tone: images.length % 6,
        src: uploaded.url,
        inPortfolio: true,
        portfolioTitle: caption,
      })
      closeAdd()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ההעלאה נכשלה")
    } finally {
      setUploading(false)
    }
  }

  function openTitle(item: MediaItem) {
    setEditing(item)
    setTitle(item.portfolioTitle || item.label)
  }

  return (
    <>
      <PageHeader
        title="גלריה"
        subtitle="תיק העבודות"
        action={
          <Button type="button" onClick={() => setAddOpen(true)}>
            הוספת תמונה
          </Button>
        }
      />
      <PageBody>
        <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <div className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center border-b border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            <span>תמונה</span>
            <span>תיאור</span>
            <span />
          </div>
          {images.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">עדיין אין תמונות בתיק העבודות.</p>
          ) : (
            images.map((item) => (
              <div key={item.id} className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 border-b border-border px-3 py-3 last:border-b-0">
                <Thumb item={item} />
                <p className="min-w-0 text-sm">{item.portfolioTitle || item.label}</p>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`פעולות עבור ${item.portfolioTitle || item.label}`}
                    className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
                  >
                    <Menu className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => openTitle(item)}>עריכת כותרת</DropdownMenuItem>
                    {item.clientId ? (
                      <DropdownMenuItem onClick={() => router.push(`/clients/${item.clientId}`)}>תיק הלקוחה</DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem variant="destructive" onClick={() => updateMedia(item.id, { inPortfolio: false })}>
                      הסרה מתיק העבודות
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))
          )}
        </div>
      </PageBody>
      <Dialog open={addOpen} onOpenChange={(next) => !next && !uploading && closeAdd()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>הוספת תמונה</DialogTitle>
          </DialogHeader>
          <Field label="תמונה">
            <Input type="file" accept="image/*" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </Field>
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-40 w-full rounded-lg object-cover" />
          ) : null}
          <Field label="תיאור">
            <Input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="עיצוב גבות טבעיות" />
          </Field>
          <DialogFooter>
            <Button type="button" onClick={() => void addImage()} disabled={uploading}>
              {uploading ? "מעלה…" : "הוספה"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!editing} onOpenChange={(next) => !next && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>כותרת התמונה</DialogTitle>
          </DialogHeader>
          <Field label="תיאור">
            <Input value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                if (!editing) return
                updateMedia(editing.id, { portfolioTitle: title.trim() || editing.label })
                setEditing(null)
              }}
            >
              שמירה
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function Thumb({ item }: { item: MediaItem }) {
  if (item.src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={item.src} alt={item.portfolioTitle || item.label} className="size-11 rounded-lg object-cover" />
    )
  }
  return (
    <div className={cn("flex size-11 items-center justify-center rounded-lg text-[10px] text-foreground/70", MEDIA_TONES[item.tone % MEDIA_TONES.length])}>
      תמונה
    </div>
  )
}
