"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { ArrowRight } from "lucide-react"
import { toast } from "sonner"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Field } from "@/components/field"
import { TreatmentProtocolFields } from "@/components/treatment-protocol-fields"
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { uid } from "@/lib/format"
import { useApp } from "@/lib/store"
import { defaultTreatmentColor, TREATMENT_SWATCHES } from "@/lib/treatment-color"
import { DEFAULT_DECLARATION_CLOSING, defaultCancellationFeeText, protocolFieldsFromGlobal } from "@/lib/treatment-policy"
import { cn } from "@/lib/utils"
import type { ProtocolContent, ProtocolKind, Treatment } from "@/lib/types"

const TOPICS = [
  { href: "#price", label: "מחירון" },
  { href: "#reminders", label: "תזכורות" },
  { href: "#protocols", label: "פרוטוקולים" },
  { href: "#messages", label: "הודעות" },
]

function protocolLabel(value: string) {
  if (value === "micropigmentation") return "מיקרופיגמנטציה"
  if (value === "regular") return "טיפול שוטף"
  return ""
}

function empty(protocols: ProtocolContent): Treatment {
  const id = uid("t")
  return {
    id,
    name: "",
    price: 0,
    durationMin: 60,
    newClientPrice: 0,
    newClientDurationMin: 60,
    bufferMin: 15,
    depositAmount: 150,
    noShowFee: 350,
    cancellationWindowHours: 24,
    cancellationFeeText: defaultCancellationFeeText(24, 350),
    requiresHealthDeclaration: false,
    depositOnlyHours: 3,
    returningWithinMonths: 12,
    newClientAfterMonths: 14,
    protocol: "regular",
    color: defaultTreatmentColor(id),
    touchupGapDays: 30,
    retentionDays: 21,
    retentionMonths: 11,
    sendHealingStages: false,
    sendAftercare: true,
    ...protocolFieldsFromGlobal("regular", protocols),
    active: true,
  }
}

export function TreatmentEditor({ id }: { id?: string }) {
  const router = useRouter()
  const { data, saveTreatment, deleteTreatment } = useApp()
  const [draft, setDraft] = useState<Treatment | null>(() => {
    if (!id) return empty(data.protocols)
    return data.treatments.find((item) => item.id === id) ?? null
  })
  const [typeMenuOpen, setTypeMenuOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const typeHold = useRef({ timer: 0, armed: false, x: 0, y: 0, suppress: false })

  function clearTypeHold() {
    window.clearTimeout(typeHold.current.timer)
    typeHold.current.timer = 0
    typeHold.current.armed = false
  }

  useEffect(() => () => window.clearTimeout(typeHold.current.timer), [])

  if (!draft) {
    return (
      <>
        <PageHeader title="הטיפול לא נמצא" back={<Back />} />
        <PageBody>
          <Link href="/treatments" className="text-sm text-primary">
            חזרה לטיפולים
          </Link>
        </PageBody>
      </>
    )
  }

  const treatment = draft
  const patch = (partial: Partial<Treatment>) => setDraft((current) => (current ? { ...current, ...partial } : current))

  function save() {
    if (!treatment.name.trim()) {
      toast.error("צריך שם לטיפול.")
      return
    }
    saveTreatment({
      ...treatment,
      name: treatment.name.trim(),
      newClientPrice: treatment.price,
      newClientDurationMin: treatment.durationMin,
    })
    router.push("/treatments")
  }

  return (
    <>
      <PageHeader
        title={draft.name.trim() || "טיפול חדש"}
        subtitle="הגדרות הטיפול"
        back={<Back />}
        action={
          <Button type="button" onClick={save}>
            שמירה
          </Button>
        }
      />
      <PageBody>
        <nav className="flex gap-2 overflow-x-auto">
          {TOPICS.map((topic) => (
            <a
              key={topic.href}
              href={topic.href}
              className="shrink-0 rounded-full bg-card px-3 py-1.5 text-sm font-medium ring-1 ring-foreground/10"
            >
              {topic.label}
            </a>
          ))}
        </nav>

        <Section id="price" title="מחירון">
          <Field label="שם הטיפול">
            <Input value={draft.name} onChange={(event) => patch({ name: event.target.value })} />
          </Field>
          <Field label="צבע ביומן" hint="התורים של הטיפול הזה יופיעו ביומן בצבע שנבחר.">
            <div className="flex flex-wrap items-center gap-2">
              {TREATMENT_SWATCHES.map((swatch) => {
                const selected = draft.color.toLowerCase() === swatch.value
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    aria-label={swatch.label}
                    aria-pressed={selected}
                    onClick={() => patch({ color: swatch.value })}
                    className={cn("size-8 rounded-full ring-2 ring-offset-2", selected ? "ring-foreground" : "ring-transparent")}
                    style={{ backgroundColor: swatch.value }}
                  />
                )
              })}
              <label className="ms-1 flex items-center gap-2 text-xs text-muted-foreground">
                אחר
                <input
                  type="color"
                  aria-label="צבע אחר"
                  value={draft.color}
                  onChange={(event) => patch({ color: event.target.value })}
                  className="size-8 cursor-pointer rounded-full border border-border bg-transparent p-0.5"
                />
              </label>
            </div>
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="מחיר">
              <Input type="number" value={draft.price} onChange={(event) => patch({ price: Number(event.target.value) })} />
            </Field>
            <Field label="זמן הטיפול, בדקות">
              <Input type="number" value={draft.durationMin} onChange={(event) => patch({ durationMin: Number(event.target.value) })} />
            </Field>
            <Field label="מקדמה לשריון" hint="התשלום לא חוסם את התור.">
              <Input type="number" value={draft.depositAmount} onChange={(event) => patch({ depositAmount: Number(event.target.value) })} />
            </Field>
            <Field label="אי הגעה לתור — סכום">
              <Input type="number" value={draft.noShowFee} onChange={(event) => patch({ noShowFee: Number(event.target.value) })} />
            </Field>
            <Field label="ללא דמי ביטול אם נותרו לפחות (שעות)" hint="זה גם המספר שנשלח באישור התור.">
              <Input
                type="number"
                value={draft.cancellationWindowHours}
                onChange={(event) => patch({ cancellationWindowHours: Number(event.target.value) })}
              />
            </Field>
            <Field label="עד כמה שעות לפני נשמרת רק המקדמה">
              <Input type="number" value={draft.depositOnlyHours} onChange={(event) => patch({ depositOnlyHours: Number(event.target.value) })} />
            </Field>
          </div>
          <Field label="זמן התארגנות וחיטוי, בדקות" hint="נוסף אחרי הטיפול וחוסם את היומן עד שהוא נגמר.">
            <Input type="number" value={draft.bufferMin} onChange={(event) => patch({ bufferMin: Number(event.target.value) })} />
          </Field>
          <label className="flex items-center justify-between gap-3 text-sm">
            פעיל במחירון ובבוט
            <Switch checked={draft.active} onCheckedChange={(checked) => patch({ active: checked })} />
          </label>
        </Section>

        <Section id="reminders" title="תזכורות">
          {draft.protocol === "micropigmentation" ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="ימים בין טיפול ראשון לטאץ׳-אפ">
                <Input type="number" value={draft.touchupGapDays} onChange={(event) => patch({ touchupGapDays: Number(event.target.value) })} />
              </Field>
              <Field label="חודשי שימור">
                <Input type="number" value={draft.retentionMonths} onChange={(event) => patch({ retentionMonths: Number(event.target.value) })} />
              </Field>
            </div>
          ) : (
            <Field label="ימי שימור">
              <Input type="number" value={draft.retentionDays} onChange={(event) => patch({ retentionDays: Number(event.target.value) })} />
            </Field>
          )}
        </Section>

        <Section id="protocols" title="פרוטוקולים">
          <Field label="סוג טיפול" hint="מיקרופיגמנטציה בטיפול ראשון דורשת סינון ותמונת גבות. לחיצה ארוכה מוחקת את הטיפול.">
            <div
              className="select-none"
              style={{ WebkitTouchCallout: "none" }}
              onContextMenu={(event) => {
                if (!id) return
                event.preventDefault()
                setTypeMenuOpen(false)
                setDeleteOpen(true)
              }}
              onPointerDown={(event) => {
                if (!id || (event.pointerType === "mouse" && event.button !== 0)) return
                typeHold.current.armed = false
                typeHold.current.x = event.clientX
                typeHold.current.y = event.clientY
                window.clearTimeout(typeHold.current.timer)
                typeHold.current.timer = window.setTimeout(() => {
                  typeHold.current.armed = true
                  typeHold.current.suppress = true
                  setTypeMenuOpen(false)
                  setDeleteOpen(true)
                }, 550)
              }}
              onPointerMove={(event) => {
                if (typeHold.current.armed || !typeHold.current.timer) return
                const dx = event.clientX - typeHold.current.x
                const dy = event.clientY - typeHold.current.y
                if (dx * dx + dy * dy > 64) clearTypeHold()
              }}
              onPointerUp={(event) => {
                const armed = typeHold.current.armed
                clearTypeHold()
                if (!armed) return
                typeHold.current.suppress = true
                event.preventDefault()
                event.stopPropagation()
                window.setTimeout(() => {
                  typeHold.current.suppress = false
                }, 400)
              }}
              onPointerCancel={clearTypeHold}
            >
            <Select
              value={draft.protocol}
              open={typeMenuOpen}
              onOpenChange={(next) => {
                if (typeHold.current.armed || typeHold.current.suppress) {
                  setTypeMenuOpen(false)
                  return
                }
                setTypeMenuOpen(next)
              }}
              onValueChange={(value) => {
                const protocol = (value as ProtocolKind) || "regular"
                const stillDefault =
                  protocol === "micropigmentation" &&
                  draft.screening.length === 0 &&
                  draft.declarationItems.length === 0 &&
                  !draft.healingMessage.trim() &&
                  draft.aftercareMessage === data.protocols.aftercareRegular
                patch({
                  protocol,
                  requiresHealthDeclaration: protocol === "micropigmentation" ? true : draft.requiresHealthDeclaration,
                  sendHealingStages: protocol === "micropigmentation" ? true : draft.sendHealingStages,
                  ...(stillDefault ? protocolFieldsFromGlobal("micropigmentation", data.protocols) : {}),
                })
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue className="text-start">{(value) => protocolLabel(String(value ?? ""))}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="micropigmentation" label="מיקרופיגמנטציה">
                  מיקרופיגמנטציה
                </SelectItem>
                <SelectItem value="regular" label="טיפול שוטף">
                  טיפול שוטף
                </SelectItem>
              </SelectContent>
            </Select>
            </div>
          </Field>
          <label className="flex items-center justify-between gap-3 text-sm">
            חובה הצהרת בריאות לפני כל תור
            <Switch
              checked={draft.requiresHealthDeclaration}
              onCheckedChange={(checked) =>
                patch({
                  requiresHealthDeclaration: checked,
                  ...(checked && draft.declarationItems.length === 0
                    ? {
                        declarationIntro: draft.declarationIntro || data.protocols.declarationIntro,
                        declarationClosing: draft.declarationClosing || data.protocols.declarationClosing || DEFAULT_DECLARATION_CLOSING,
                        declarationItems: data.protocols.declarationItems.map((item) => ({ ...item })),
                      }
                    : {}),
                })
              }
            />
          </label>
          <TreatmentProtocolFields treatment={draft} onChange={patch} />
        </Section>

        <Section id="messages" title="הודעות">
          <label className="flex items-center justify-between gap-3 text-sm">
            שליחת הודעת החלמה בשעת סיום הטיפול
            <Switch checked={draft.sendHealingStages} onCheckedChange={(checked) => patch({ sendHealingStages: checked })} />
          </label>
          <Field label="הודעת החלמה" hint="נשלחת בשעת הסיום אם המתג דלוק.">
            <Textarea value={draft.healingMessage} onChange={(event) => patch({ healingMessage: event.target.value })} />
          </Field>
          <label className="flex items-center justify-between gap-3 text-sm">
            שליחת הנחיות לאחר הטיפול
            <Switch checked={draft.sendAftercare} onCheckedChange={(checked) => patch({ sendAftercare: checked })} />
          </label>
          <Field label="הנחיות אחרי הטיפול" hint="שדה ריק לא נשלח.">
            <Textarea value={draft.aftercareMessage} onChange={(event) => patch({ aftercareMessage: event.target.value })} />
          </Field>
          <Field label="טקסט דמי ביטול" hint="נשלח אם מבקשים לשנות או לבטל בתוך חלון השעות.">
            <Textarea value={draft.cancellationFeeText} onChange={(event) => patch({ cancellationFeeText: event.target.value })} />
          </Field>
        </Section>

        {id ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setDeleteOpen(true)}
          >
            מחיקת טיפול
          </Button>
        ) : null}
      </PageBody>
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="מחיקת טיפול"
        description={`למחוק את ${treatment.name || "הטיפול"}?`}
        confirmLabel="כן, מחקי"
        onConfirm={() => {
          if (!id) return
          if (deleteTreatment(id)) {
            setDeleteOpen(false)
            router.push("/treatments")
          }
        }}
      />
    </>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Back() {
  return (
    <Link href="/treatments" className="flex size-8 items-center justify-center rounded-lg text-foreground hover:bg-muted" aria-label="חזרה">
      <ArrowRight className="size-5" />
    </Link>
  )
}
