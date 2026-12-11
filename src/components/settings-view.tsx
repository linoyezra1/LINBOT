"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Field } from "@/components/field"
import { SocialAccounts } from "@/components/social-accounts"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { DAY_NAMES, uid } from "@/lib/format"
import { useApp } from "@/lib/store"
import { publishBusinessNumber } from "@/lib/whatsapp/publish-client"
import { uploadPublicMedia } from "@/lib/upload-media"
import type { Member, Settings, Staff } from "@/lib/types"

export function SettingsView() {
  const router = useRouter()
  const { data, saveSettings, saveStaff, deleteStaff, saveMember, deleteMember, resetDemo, updateMedia, addMedia } = useApp()
  const [settings, setSettings] = useState<Settings>(data.settings)
  const patch = (partial: Partial<Settings>) => setSettings((current) => ({ ...current, ...partial }))

  useEffect(() => {
    setSettings(data.settings)
  }, [data.settings])

  return (
    <>
      <PageHeader
        title="הגדרות"
        subtitle={settings.businessName}
        action={
          <Button
            type="button"
            onClick={() => {
              saveSettings(settings)
              void publishBusinessNumber(settings).finally(() => router.refresh())
            }}
          >
            שמירה
          </Button>
        }
      />
      <PageBody>
        <section className="space-y-2 rounded-xl bg-primary/10 p-4 text-sm text-foreground">
          <p className="font-medium">שלושה פרטים שנשארים לאישור מול הקליניקה</p>
          <p>ספק הסליקה והחשבוניות, הנוסח הסופי של שלושת הפרוטוקולים, ושעות הפעילות של שני היומנים. כולם ניתנים לעריכה כאן ובמסך הפרוטוקולים, עם ברירות מחדל שאפשר לעבוד איתן.</p>
        </section>

        <Card title="העסק">
          <Field label="שם העסק">
            <Input value={settings.businessName} onChange={(event) => patch({ businessName: event.target.value })} />
          </Field>
          <Field label="מספר עוסק" hint="9 ספרות. נשמר בפוטר כדי שטוויליו יוכל לקרוא אותו.">
            <Input
              value={settings.businessNumber}
              onChange={(event) => patch({ businessNumber: event.target.value.replace(/\D/g, "").slice(0, 9) })}
              inputMode="numeric"
              dir="ltr"
              className="text-left"
              maxLength={9}
              placeholder="000000000"
            />
          </Field>
          <Field label="קישור לתיק עבודות" hint="אינסטגרם או גלריה. נשלח יחד עם התמונות שסומנו.">
            <Input value={settings.portfolioUrl} onChange={(event) => patch({ portfolioUrl: event.target.value })} dir="ltr" className="text-left" placeholder="https://" />
          </Field>
        </Card>

        <Card title="תיק עבודות לוואטסאפ">
          <p className="text-xs text-muted-foreground">כל תמונה מסומנת נשלחת ללקוחה עם הכותרת שכותבים כאן, למשל מיקרובליידינג אחרי או הרמת ריסים.</p>
          <Field label="הוספת תמונה">
            <Input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (!file) return
                const title = file.name.replace(/\.[^.]+$/, "")
                void uploadPublicMedia(file)
                  .then((uploaded) => {
                    addMedia({
                      clientId: "",
                      kind: "image",
                      phase: "other",
                      label: title,
                      tone: data.media.length % 6,
                      src: uploaded.url,
                      inPortfolio: true,
                      portfolioTitle: title,
                    })
                  })
                  .catch((error: unknown) => {
                    toast.error(error instanceof Error ? error.message : "ההעלאה נכשלה")
                  })
              }}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {data.media.filter((item) => item.kind === "image").map((item) => (
              <div key={item.id} className="space-y-2 rounded-lg border border-border p-3">
                {item.src ? (
                  <img src={item.src} alt={item.portfolioTitle || item.label} className="h-28 w-full rounded-md object-cover" />
                ) : (
                  <div className="flex h-28 items-center justify-center rounded-md bg-muted text-xs text-muted-foreground">בלי קובץ תמונה</div>
                )}
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={item.inPortfolio}
                    onCheckedChange={(checked) => updateMedia(item.id, { inPortfolio: checked === true })}
                  />
                  בתיק העבודות
                </label>
                <Field label="כותרת שתישלח עם התמונה">
                  <Input
                    value={item.portfolioTitle}
                    onChange={(event) => updateMedia(item.id, { portfolioTitle: event.target.value })}
                    placeholder="מיקרובליידינג אחרי"
                  />
                </Field>
              </div>
            ))}
          </div>
        </Card>

        <Card title="תזכורות, יחסית למועד התור">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="ימים לפני — אישור הגעה">
              <Input type="number" value={settings.clientReminderDaysBefore} onChange={(event) => patch({ clientReminderDaysBefore: Number(event.target.value) })} />
            </Field>
            <Field label="שעות לפני — תזכורת יום">
              <Input type="number" value={settings.clientReminderHoursBeforeDay} onChange={(event) => patch({ clientReminderHoursBeforeDay: Number(event.target.value) })} />
            </Field>
            <Field label="שעות לפני — תזכורת אחרונה ותשלום">
              <Input type="number" value={settings.clientReminderHoursBefore} onChange={(event) => patch({ clientReminderHoursBefore: Number(event.target.value) })} />
            </Field>
            <Field label="שעות אחרי הסיום — הנחיות אחרי הטיפול" hint="0 שולח את ההנחיות בשעת הסיום. שלבי ההחלמה תמיד יוצאים בשעת הסיום.">
              <Input type="number" value={settings.aftercareHoursAfter} onChange={(event) => patch({ aftercareHoursAfter: Number(event.target.value) })} />
            </Field>
            <Field label="ימי שימור לטיפול שוטף">
              <Input type="number" value={settings.regularRetentionDays} onChange={(event) => patch({ regularRetentionDays: Number(event.target.value) })} />
            </Field>
            <Field label="חודשי שימור למיקרופיגמנטציה">
              <Input type="number" value={settings.microRetentionMonths} onChange={(event) => patch({ microRetentionMonths: Number(event.target.value) })} />
            </Field>
            <Field label="מינימום ימים בין טיפול ראשון לטאץ׳-אפ">
              <Input type="number" value={settings.microGapDays} onChange={(event) => patch({ microGapDays: Number(event.target.value) })} />
            </Field>
            <Field label="שעות לפני — תזכורת לקוסמטיקאית">
              <Input type="number" value={settings.staffNotifyHoursBefore} onChange={(event) => patch({ staffNotifyHoursBefore: Number(event.target.value) })} />
            </Field>
          </div>
          <Toggle label="הודעה לקוסמטיקאית ברגע שנקבע תור" checked={settings.staffNotifyOnBook} onChange={(checked) => patch({ staffNotifyOnBook: checked })} />
          <Toggle label="תזכורת לקוסמטיקאית יום לפני" checked={settings.staffNotifyDayBefore} onChange={(checked) => patch({ staffNotifyDayBefore: checked })} />
          <Toggle
            label="שליחת שלבי החלמה בשעת סיום טיפול מיקרובליידינג"
            checked={settings.sendHealingStages}
            onChange={(checked) => patch({ sendHealingStages: checked })}
          />
          <Toggle
            label="שליחת הנחיות לאחר טיפול מיקרובליידינג"
            checked={settings.sendAftercareMicro}
            onChange={(checked) => patch({ sendAftercareMicro: checked })}
          />
        </Card>

        <Card title="הטבת יום הולדת">
          <Field label="כמה ימים מראש">
            <Input type="number" value={settings.birthdayLeadDays} onChange={(event) => patch({ birthdayLeadDays: Number(event.target.value) })} />
          </Field>
          <Field label="נוסח ההודעה">
            <Textarea value={settings.birthdayMessage} onChange={(event) => patch({ birthdayMessage: event.target.value })} />
          </Field>
        </Card>

        <Card title="שעות פעילות">
          <div className="space-y-2">
            {settings.hours.map((row) => (
              <div key={row.day} className="grid grid-cols-[5rem_auto_1fr_1fr] items-center gap-2">
                <span className="text-sm">{DAY_NAMES[row.day]}</span>
                <Switch
                  checked={!row.closed}
                  onCheckedChange={(checked) =>
                    patch({
                      hours: settings.hours.map((item) => (item.day === row.day ? { ...item, closed: !checked } : item)),
                    })
                  }
                />
                <Input
                  type="time"
                  value={row.open}
                  disabled={row.closed}
                  onChange={(event) =>
                    patch({
                      hours: settings.hours.map((item) => (item.day === row.day ? { ...item, open: event.target.value } : item)),
                    })
                  }
                />
                <Input
                  type="time"
                  value={row.close}
                  disabled={row.closed}
                  onChange={(event) =>
                    patch({
                      hours: settings.hours.map((item) => (item.day === row.day ? { ...item, close: event.target.value } : item)),
                    })
                  }
                />
              </div>
            ))}
          </div>
        </Card>

        <Card title="צוות ויומנים">
          <p className="text-xs text-muted-foreground">
            לכל קוסמטיקאית אפשר לפתוח יותר מיומן אחד, למשל שני חדרי טיפולים. לכל יומן יש שם, והם יכולים לעבוד במקביל.
          </p>
          {data.members
            .filter((member) => member.role === "cosmetician")
            .map((member) => (
              <div key={member.id} className="space-y-2 rounded-lg border border-border p-3">
                <MemberName member={member} onSave={saveMember} />
                {data.staff
                  .filter((calendar) => calendar.memberId === member.id)
                  .map((calendar) => (
                    <StaffCard key={calendar.id} person={calendar} onSave={saveStaff} onDelete={deleteStaff} />
                  ))}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => saveStaff({ id: uid("s"), name: "חדר חדש", memberId: member.id, treatmentIds: [] })}
                  >
                    יומן נוסף
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => deleteMember(member.id)}>
                    הסרת קוסמטיקאית
                  </Button>
                </div>
              </div>
            ))}
          <Button
            type="button"
            variant="outline"
            onClick={() => saveMember({ id: uid("m"), name: "קוסמטיקאית חדשה", role: "cosmetician" })}
          >
            קוסמטיקאית חדשה
          </Button>
        </Card>

        <Card title="חיבורים">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="ספק סליקה">
              <Input value={settings.paymentProvider} onChange={(event) => patch({ paymentProvider: event.target.value })} />
            </Field>
            <Field label="ספק חשבוניות">
              <Input value={settings.invoiceProvider} onChange={(event) => patch({ invoiceProvider: event.target.value })} />
            </Field>
            <Field label="הפצה לרשתות">
              <Input value="Zernio" readOnly />
            </Field>
          </div>
          <Field label="מפתח סליקה">
            <Input value={settings.apiPayment} onChange={(event) => patch({ apiPayment: event.target.value })} dir="ltr" className="text-left" />
          </Field>
          <Field label="מפתח חשבוניות">
            <Input value={settings.apiInvoice} onChange={(event) => patch({ apiInvoice: event.target.value })} dir="ltr" className="text-left" />
          </Field>
          <SocialAccounts tenantId={settings.tenantId || "clinic-lin"} clinicName={settings.businessName} />
          <Field label="מפתח וואטסאפ">
            <Input value={settings.apiWhatsapp} onChange={(event) => patch({ apiWhatsapp: event.target.value })} dir="ltr" className="text-left" />
          </Field>
        </Card>

        <Button type="button" variant="outline" onClick={resetDemo}>
          איפוס נתוני הדגמה
        </Button>
      </PageBody>
    </>
  )
}

function MemberName({ member, onSave }: { member: Member; onSave: (member: Member) => void }) {
  const [name, setName] = useState(member.name)
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Field label="קוסמטיקאית">
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
      </div>
      <Button type="button" size="sm" onClick={() => onSave({ ...member, name })}>
        שמירת שם
      </Button>
    </div>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}

function StaffCard({
  person,
  onSave,
  onDelete,
}: {
  person: Staff
  onSave: (person: Staff) => void
  onDelete: (id: string) => void
}) {
  const { data } = useApp()
  const [name, setName] = useState(person.name)
  const [treatmentIds, setTreatmentIds] = useState(person.treatmentIds)
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <Field label="שם היומן">
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <div className="space-y-1">
        {data.treatments.map((treatment) => (
          <label key={treatment.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={treatmentIds.includes(treatment.id)}
              onCheckedChange={(checked) =>
                setTreatmentIds((current) =>
                  checked === true ? [...current, treatment.id] : current.filter((id) => id !== treatment.id),
                )
              }
            />
            {treatment.name}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={() => onSave({ ...person, name, treatmentIds })}>
          שמירת יומן
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onDelete(person.id)}>
          הסרה
        </Button>
      </div>
    </div>
  )
}
