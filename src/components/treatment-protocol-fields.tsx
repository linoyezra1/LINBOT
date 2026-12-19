"use client"

import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { uid } from "@/lib/format"
import type { Treatment } from "@/lib/types"

export function TreatmentProtocolFields({
  treatment,
  onChange,
}: {
  treatment: Treatment
  onChange: (partial: Partial<Treatment>) => void
}) {
  return (
    <div className="space-y-4">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold">איסורים</h3>
        <p className="text-xs text-muted-foreground">שאלון לפני קביעת התור. תשובה חוסמת עוצרת את הקביעה.</p>
        {treatment.screening.map((question) => (
          <div key={question.id} className="grid gap-2 rounded-lg border border-border p-3 md:grid-cols-[1fr_8rem_auto]">
            <Input
              value={question.question}
              onChange={(event) =>
                onChange({
                  screening: treatment.screening.map((item) =>
                    item.id === question.id ? { ...item, question: event.target.value } : item,
                  ),
                })
              }
            />
            <select
              value={question.blockingAnswer}
              onChange={(event) =>
                onChange({
                  screening: treatment.screening.map((item) =>
                    item.id === question.id ? { ...item, blockingAnswer: event.target.value as "yes" | "no" } : item,
                  ),
                })
              }
              className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            >
              <option value="yes">כן עוצר</option>
              <option value="no">לא עוצר</option>
            </select>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onChange({ screening: treatment.screening.filter((item) => item.id !== question.id) })}
            >
              הסרה
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => onChange({ screening: [...treatment.screening, { id: uid("q"), question: "", blockingAnswer: "yes" }] })}
        >
          שאלה חדשה
        </Button>
        <Field label="הודעה כשיש איסור">
          <Textarea value={treatment.screeningStopMessage} onChange={(event) => onChange({ screeningStopMessage: event.target.value })} />
        </Field>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">הצהרת בריאות</h3>
        <p className="text-xs text-muted-foreground">הנוסח והסעיפים של הטיפול הזה. אפשר לשנות אותם, וכל טיפול יכול לקבל הצהרה אחרת. סעיף חוסם עוצר את הקביעה.</p>
        <Field label="פתיח">
          <Textarea value={treatment.declarationIntro} onChange={(event) => onChange({ declarationIntro: event.target.value })} />
        </Field>
        {treatment.declarationItems.map((item) => (
          <div key={item.id} className="space-y-2 rounded-lg border border-border p-3">
            <Field label="ניסוח שמופיע בהודעה">
              <Input
                value={item.text}
                onChange={(event) =>
                  onChange({
                    declarationItems: treatment.declarationItems.map((row) =>
                      row.id === item.id ? { ...row, text: event.target.value } : row,
                    ),
                  })
                }
              />
            </Field>
            <Field label="מילות זיהוי, מופרדות בפסיק">
              <Input
                value={item.keywords}
                onChange={(event) =>
                  onChange({
                    declarationItems: treatment.declarationItems.map((row) =>
                      row.id === item.id ? { ...row, keywords: event.target.value } : row,
                    ),
                  })
                }
              />
            </Field>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={item.blocking}
                  onCheckedChange={(checked) =>
                    onChange({
                      declarationItems: treatment.declarationItems.map((row) =>
                        row.id === item.id ? { ...row, blocking: checked } : row,
                      ),
                    })
                  }
                />
                תשובה שחוסמת טיפול
              </label>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onChange({ declarationItems: treatment.declarationItems.filter((row) => row.id !== item.id) })}
              >
                הסרה
              </Button>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            onChange({
              declarationItems: [...treatment.declarationItems, { id: uid("d"), text: "", blocking: true, keywords: "" }],
            })
          }
        >
          סעיף חדש
        </Button>
        <Field label="סיום ההודעה">
          <Textarea value={treatment.declarationClosing} onChange={(event) => onChange({ declarationClosing: event.target.value })} />
        </Field>
      </section>
    </div>
  )
}
