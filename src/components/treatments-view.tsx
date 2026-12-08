"use client"

import { useState } from "react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { formatMoney, uid } from "@/lib/format"
import { useApp } from "@/lib/store"
import { defaultCancellationFeeText } from "@/lib/treatment-policy"
import type { ProtocolKind, Treatment } from "@/lib/types"

const empty = (): Treatment => ({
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
  active: true,
})

export function TreatmentsView() {
  const { data, saveTreatment, deleteTreatment } = useApp()
  const [editing, setEditing] = useState<Treatment | null>(null)

  return (
    <>
      <PageHeader
        title="טיפולים ומחירון"
        subtitle="הבוט עונה על שאלות מחיר מהרשימה הזו"
        action={
          <Button type="button" onClick={() => setEditing(empty())}>
            טיפול חדש
          </Button>
        }
      />
      <PageBody>
        <div className="space-y-2">
          {data.treatments.map((treatment) => (
            <article key={treatment.id} className="flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{treatment.name}</p>
                <p className="text-xs text-muted-foreground">
                  חוזרת {formatMoney(treatment.price)} / {treatment.durationMin} דק׳ · חדשה {formatMoney(treatment.newClientPrice)} / {treatment.newClientDurationMin} דק׳ · התארגנות {treatment.bufferMin} דק׳
                  {treatment.active ? "" : " · לא פעיל"}
                </p>
                <p className="text-xs text-muted-foreground">
                  מקדמה {formatMoney(treatment.depositAmount)} · אי הגעה {formatMoney(treatment.noShowFee)} · ביטול חופשי מ-{treatment.cancellationWindowHours} שעות
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => setEditing(treatment)}>
                עריכה
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => deleteTreatment(treatment.id)}>
                מחיקה
              </Button>
            </article>
          ))}
        </div>
      </PageBody>
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.name ? "עריכת טיפול" : "טיפול חדש"}</DialogTitle>
          </DialogHeader>
          {editing ? (
            <div className="space-y-3">
              <Field label="שם">
                <Input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="מחיר לקוחה חוזרת">
                  <Input
                    type="number"
                    value={editing.price}
                    onChange={(event) => setEditing({ ...editing, price: Number(event.target.value) })}
                  />
                </Field>
                <Field label="זמן לקוחה חוזרת, בדקות">
                  <Input
                    type="number"
                    value={editing.durationMin}
                    onChange={(event) => setEditing({ ...editing, durationMin: Number(event.target.value) })}
                  />
                </Field>
                <Field label="מחיר לקוחה חדשה">
                  <Input
                    type="number"
                    value={editing.newClientPrice}
                    onChange={(event) => setEditing({ ...editing, newClientPrice: Number(event.target.value) })}
                  />
                </Field>
                <Field label="זמן לקוחה חדשה, בדקות">
                  <Input
                    type="number"
                    value={editing.newClientDurationMin}
                    onChange={(event) => setEditing({ ...editing, newClientDurationMin: Number(event.target.value) })}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="מקדמה לשריון" hint="התשלום לא חוסם את התור.">
                  <Input
                    type="number"
                    value={editing.depositAmount}
                    onChange={(event) => setEditing({ ...editing, depositAmount: Number(event.target.value) })}
                  />
                </Field>
                <Field label="אי הגעה לתור — סכום">
                  <Input
                    type="number"
                    value={editing.noShowFee}
                    onChange={(event) => setEditing({ ...editing, noShowFee: Number(event.target.value) })}
                  />
                </Field>
                <Field label="ללא דמי ביטול אם נותרו לפחות (שעות)" hint="ברירת מחדל 24. זה גם המספר שנשלח באישור התור.">
                  <Input
                    type="number"
                    value={editing.cancellationWindowHours}
                    onChange={(event) => setEditing({ ...editing, cancellationWindowHours: Number(event.target.value) })}
                  />
                </Field>
                <Field label="עד כמה שעות לפני נשמרת רק המקדמה" hint="לדוגמה 3.">
                  <Input
                    type="number"
                    value={editing.depositOnlyHours}
                    onChange={(event) => setEditing({ ...editing, depositOnlyHours: Number(event.target.value) })}
                  />
                </Field>
                <Field label="עד כמה חודשים היא עדיין חוזרת" hint="גם אחרי זה, ועד טיפול חדש, נשארים מחיר וזמן של חוזרת.">
                  <Input
                    type="number"
                    value={editing.returningWithinMonths}
                    onChange={(event) => setEditing({ ...editing, returningWithinMonths: Number(event.target.value) })}
                  />
                </Field>
                <Field label="אחרי כמה חודשים זה טיפול חדש" hint="מחיר וזמן של לקוחה חדשה.">
                  <Input
                    type="number"
                    value={editing.newClientAfterMonths}
                    onChange={(event) => setEditing({ ...editing, newClientAfterMonths: Number(event.target.value) })}
                  />
                </Field>
              </div>
              <Field label="זמן התארגנות וחיטוי, בדקות" hint="נוסף אחרי הטיפול וחוסם את היומן עד שהוא נגמר.">
                <Input
                  type="number"
                  value={editing.bufferMin}
                  onChange={(event) => setEditing({ ...editing, bufferMin: Number(event.target.value) })}
                />
              </Field>
              <Field label="טקסט דמי ביטול" hint="נשלח אם מבקשים לשנות או לבטל בתוך חלון השעות.">
                <Textarea
                  value={editing.cancellationFeeText}
                  onChange={(event) => setEditing({ ...editing, cancellationFeeText: event.target.value })}
                />
              </Field>
              <label className="flex items-center justify-between gap-3 text-sm">
                חובה הצהרת בריאות לפני כל תור
                <Switch
                  checked={editing.requiresHealthDeclaration}
                  onCheckedChange={(checked) => setEditing({ ...editing, requiresHealthDeclaration: checked })}
                />
              </label>
              <Field label="פרוטוקול" hint="מיקרופיגמנטציה בטיפול ראשון דורשת סינון ותמונת גבות. הצהרת בריאות נשלחת בוואטסאפ רק אחרי אישור הגעה.">
                <Select
                  value={editing.protocol}
                  onValueChange={(value) => {
                    const protocol = (value as ProtocolKind) || "regular"
                    setEditing({
                      ...editing,
                      protocol,
                      requiresHealthDeclaration: protocol === "micropigmentation" ? true : editing.requiresHealthDeclaration,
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
                פעיל במחירון ובבוט
                <Switch checked={editing.active} onCheckedChange={(checked) => setEditing({ ...editing, active: checked })} />
              </label>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                if (!editing?.name.trim()) return
                saveTreatment({ ...editing, name: editing.name.trim() })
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
