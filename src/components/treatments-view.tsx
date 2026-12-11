"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Pencil, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatMoney } from "@/lib/format"
import { treatmentColor } from "@/lib/treatment-color"
import { useApp } from "@/lib/store"
import type { Treatment } from "@/lib/types"
import { cn } from "@/lib/utils"

export function TreatmentsView() {
  const router = useRouter()
  const { data, deleteTreatment, duplicateTreatment } = useApp()
  const [copyId, setCopyId] = useState<string | null>(null)
  const copy = data.treatments.find((item) => item.id === copyId)

  return (
    <>
      <PageHeader
        title="טיפולים ומחירון"
        subtitle="לכל טיפול דף הגדרות משלו"
        action={
          <Link href="/treatments/new" className={buttonVariants()}>
            טיפול חדש
          </Link>
        }
      />
      <PageBody>
        <div className="space-y-2">
          {data.treatments.map((treatment) => (
            <TreatmentRow key={treatment.id} treatment={treatment} onDelete={() => deleteTreatment(treatment.id)} onCopy={() => setCopyId(treatment.id)} />
          ))}
        </div>
      </PageBody>
      <Dialog open={!!copy} onOpenChange={(next) => !next && setCopyId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>שכפול טיפול</DialogTitle>
            <DialogDescription>
              {copy ? `לשכפל את ${copy.name} עם כל ההגדרות? אחר כך אפשר לשנות רק מה שצריך.` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCopyId(null)}>
              ביטול
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!copy) return
                const id = duplicateTreatment(copy.id)
                setCopyId(null)
                if (id) router.push(`/treatments/${id}`)
              }}
            >
              שכפול
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function TreatmentRow({ treatment, onDelete, onCopy }: { treatment: Treatment; onDelete: () => void; onCopy: () => void }) {
  const timer = useRef<number | null>(null)
  const point = useRef<{ x: number; y: number } | null>(null)
  const armed = useRef(false)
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
    <article
      className={cn("flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10 select-none", holding && "bg-muted")}
      style={{ WebkitTouchCallout: "none" }}
      onContextMenu={(event) => {
        if ((event.target as HTMLElement).closest("[data-treatment-action]")) return
        event.preventDefault()
        onCopy()
      }}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return
        if ((event.target as HTMLElement).closest("[data-treatment-action]")) return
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
        const copy = armed.current
        resetHold()
        if (copy) onCopy()
      }}
      onPointerCancel={resetHold}
    >
      <span
        aria-hidden
        className="size-3 shrink-0 rounded-full"
        style={{ backgroundColor: treatmentColor(treatment.color, treatment.id) }}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{treatment.name}</p>
        <p className="text-xs text-muted-foreground">
          {formatMoney(treatment.price)} / {treatment.durationMin} דק׳ · התארגנות {treatment.bufferMin} דק׳
          {treatment.active ? "" : " · לא פעיל"}
        </p>
        <p className="text-xs text-muted-foreground">
          מקדמה {formatMoney(treatment.depositAmount)} · אי הגעה {formatMoney(treatment.noShowFee)} · ביטול חופשי מ-{treatment.cancellationWindowHours} שעות
        </p>
      </div>
      <Link
        data-treatment-action
        href={`/treatments/${treatment.id}`}
        aria-label={`עריכת ${treatment.name}`}
        className={buttonVariants({ variant: "outline", size: "icon" })}
      >
        <Pencil />
      </Link>
      <Button data-treatment-action type="button" size="icon" variant="ghost" className="text-destructive" aria-label={`מחיקת ${treatment.name}`} onClick={onDelete}>
        <Trash2 />
      </Button>
    </article>
  )
}
