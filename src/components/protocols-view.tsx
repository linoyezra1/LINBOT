"use client"

import { useState } from "react"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { uid } from "@/lib/format"
import { useApp } from "@/lib/store"
import type { ProtocolContent } from "@/lib/types"

export function ProtocolsView() {
  const { data, saveProtocols } = useApp()
  const [draft, setDraft] = useState<ProtocolContent>(data.protocols)

  return (
    <>
      <PageHeader
        title="פרוטוקולים"
        subtitle="השאלון, ההצהרה וההנחיות שהבוט שולח"
        action={
          <Button type="button" onClick={() => saveProtocols(draft)}>
            שמירה
          </Button>
        }
      />
      <PageBody>
        <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-sm font-semibold">איסורים במיקרופיגמנטציה</h2>
          <p className="text-xs text-muted-foreground">תשובה חוסמת עוצרת את קביעת התור ומסבירה ללקוחה.</p>
          {draft.screening.map((question, index) => (
            <div key={question.id} className="grid gap-2 rounded-lg border border-border p-3 md:grid-cols-[1fr_8rem_auto]">
              <Input
                value={question.question}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    screening: draft.screening.map((item) =>
                      item.id === question.id ? { ...item, question: event.target.value } : item,
                    ),
                  })
                }
              />
              <select
                value={question.blockingAnswer}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    screening: draft.screening.map((item) =>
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
                onClick={() =>
                  setDraft({ ...draft, screening: draft.screening.filter((item) => item.id !== question.id) })
                }
              >
                הסרה
              </Button>
              <span className="sr-only">{index + 1}</span>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setDraft({
                ...draft,
                screening: [...draft.screening, { id: uid("q"), question: "", blockingAnswer: "yes" }],
              })
            }
          >
            שאלה חדשה
          </Button>
          <Field label="הודעה כשיש איסור">
            <Textarea
              value={draft.screeningStopMessage}
              onChange={(event) => setDraft({ ...draft, screeningStopMessage: event.target.value })}
            />
          </Field>
        </section>

        <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-sm font-semibold">פרוטוקול איסורים</h2>
          <p className="text-xs text-muted-foreground">
            נשלח לפני כל טיפול מיקרובליידינג. התור נקבע רק אחרי שהמטופלת מאשרת את ההודעה. סעיף שמסומן כחוסם עוצר את הקביעה ומקפיץ התראה.
          </p>
          <Field label="פתיח">
            <Textarea
              value={draft.declarationIntro}
              onChange={(event) => setDraft({ ...draft, declarationIntro: event.target.value })}
            />
          </Field>
          {draft.declarationItems.map((item) => (
            <div key={item.id} className="space-y-2 rounded-lg border border-border p-3">
              <Field label="ניסוח שמופיע בהודעה">
                <Input
                  value={item.text}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      declarationItems: draft.declarationItems.map((row) =>
                        row.id === item.id ? { ...row, text: event.target.value } : row,
                      ),
                    })
                  }
                />
              </Field>
              <Field label="מילות זיהוי, מופרדות בפסיק" hint="אם הלקוחה כותבת אחת מהן, המערכת מזהה את הסעיף.">
                <Input
                  value={item.keywords}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      declarationItems: draft.declarationItems.map((row) =>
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
                      setDraft({
                        ...draft,
                        declarationItems: draft.declarationItems.map((row) =>
                          row.id === item.id ? { ...row, blocking: checked } : row,
                        ),
                      })
                    }
                  />
                  תשובה שחוסמת טיפול וצובעת התראה
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    setDraft({ ...draft, declarationItems: draft.declarationItems.filter((row) => row.id !== item.id) })
                  }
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
              setDraft({
                ...draft,
                declarationItems: [...draft.declarationItems, { id: uid("d"), text: "", blocking: true, keywords: "" }],
              })
            }
          >
            סעיף חדש
          </Button>
        </section>

        <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="text-sm font-semibold">הודעות אחרי מיקרובליידינג</h2>
          <Field label="שלבי החלמה" hint="נשלחת בשעת סיום הטיפול, אם המתג דלוק בהגדרות.">
            <Textarea
              value={draft.healingStages}
              onChange={(event) => setDraft({ ...draft, healingStages: event.target.value })}
            />
          </Field>
          <Field label="הנחיות לאחר הטיפול" hint="נשלחת אחרי הטיפול, אם המתג דלוק בהגדרות. אפשר לאחר אותה בשעות מהגדרות.">
            <Textarea value={draft.aftercareMicro} onChange={(event) => setDraft({ ...draft, aftercareMicro: event.target.value })} />
          </Field>
          <Field label="אחרי טיפול שוטף" hint="אם השדה ריק, לא נשלחת הודעה.">
            <Textarea
              value={draft.aftercareRegular}
              onChange={(event) => setDraft({ ...draft, aftercareRegular: event.target.value })}
            />
          </Field>
        </section>
      </PageBody>
    </>
  )
}
