"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { ArrowRight } from "lucide-react"
import { toast } from "sonner"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Field } from "@/components/field"
import { TreatmentProtocolFields } from "@/components/treatment-protocol-fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { uid } from "@/lib/format"
import { useApp } from "@/lib/store"
import { defaultCancellationFeeText, protocolFieldsFromGlobal } from "@/lib/treatment-policy"
import type { ProtocolContent, ProtocolKind, Treatment } from "@/lib/types"

const TOPICS = [
  { href: "#price", label: "מחירון" },
  { href: "#reminders", label: "תזכורות" },
  { href: "#protocols", label: "פרוטוקולים" },
  { href: "#messages", label: "הודעות" },
]

function empty(protocols: ProtocolContent): Treatment {
  return {
    id: uid("t"),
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
    saveTreatment({ ...treatment, name: treatment.name.trim() })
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
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="מחיר לקוחה חוזרת">
              <Input type="number" value={draft.price} onChange={(event) => patch({ price: Number(event.target.value) })} />
            </Field>
            <Field label="זמן לקוחה חוזרת, בדקות">
              <Input type="number" value={draft.durationMin} onChange={(event) => patch({ durationMin: Number(event.target.value) })} />
            </Field>
            <Field label="מחיר לקוחה חדשה">
              <Input type="number" value={draft.newClientPrice} onChange={(event) => patch({ newClientPrice: Number(event.target.value) })} />
            </Field>
            <Field label="זמן לקוחה חדשה, בדקות">
              <Input
                type="number"
                value={draft.newClientDurationMin}
                onChange={(event) => patch({ newClientDurationMin: Number(event.target.value) })}
              />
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
            <Field label="עד כמה חודשים היא עדיין חוזרת" hint="גם אחרי זה, ועד טיפול חדש, נשארים מחיר וזמן של חוזרת.">
              <Input
                type="number"
                value={draft.returningWithinMonths}
                onChange={(event) => patch({ returningWithinMonths: Number(event.target.value) })}
              />
            </Field>
            <Field label="אחרי כמה חודשים זה טיפול חדש" hint="מחיר וזמן של לקוחה חדשה.">
              <Input
                type="number"
                value={draft.newClientAfterMonths}
                onChange={(event) => patch({ newClientAfterMonths: Number(event.target.value) })}
              />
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
          <Field label="סוג טיפול" hint="מיקרופיגמנטציה בטיפול ראשון דורשת סינון ותמונת גבות.">
            <Select
              value={draft.protocol}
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
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="micropigmentation">מיקרופיגמנטציה</SelectItem>
                <SelectItem value="regular">טיפול שוטף</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <label className="flex items-center justify-between gap-3 text-sm">
            חובה הצהרת בריאות לפני כל תור
            <Switch
              checked={draft.requiresHealthDeclaration}
              onCheckedChange={(checked) => patch({ requiresHealthDeclaration: checked })}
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
            onClick={() => {
              deleteTreatment(id)
              router.push("/treatments")
            }}
          >
            מחיקת טיפול
          </Button>
        ) : null}
      </PageBody>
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
