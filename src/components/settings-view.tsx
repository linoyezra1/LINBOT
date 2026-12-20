"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Field } from "@/components/field"
import { SocialAccounts } from "@/components/social-accounts"
import { Button } from "@/components/ui/button"
import { CollapsibleSection } from "@/components/ui/collapsible-section"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { DAY_NAMES, uid } from "@/lib/format"
import { useApp } from "@/lib/store"
import { publishClinicProfile } from "@/lib/whatsapp/publish-client"
import { uploadPublicMedia } from "@/lib/upload-media"
import type { Member, Settings, Staff } from "@/lib/types"

export function SettingsView() {
  const router = useRouter()
  const { data, saveSettings, saveStaff, deleteStaff, saveMember, deleteMember } = useApp()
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
              void publishClinicProfile(settings)
                .then(() => router.refresh())
                .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "שמירת האתר נכשלה"))
            }}
          >
            שמירה
          </Button>
        }
      />
      <PageBody>
        <CollapsibleSection title="העסק">
          <div className="space-y-3">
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
          <Field label="כתובת" hint="מופיעה באתר האישי ומשמשת לניווט ב-Waze.">
            <Input value={settings.address} onChange={(event) => patch({ address: event.target.value })} placeholder="הרב נריה 17, ראשון לציון" />
          </Field>
          <Field label="קישור לתשלום בביט" hint="הדביקי את קישור הביט המלא. בתבנית נשלח רק המזהה שבסוף הקישור.">
            <Input value={settings.bitUrl} onChange={(event) => patch({ bitUrl: event.target.value })} dir="ltr" className="text-left" placeholder="https://www.bitpay.co.il/app/me/..." />
          </Field>
          <Field label="טלפון באתר">
            <Input value={settings.publicPhone} onChange={(event) => patch({ publicPhone: event.target.value })} dir="ltr" className="text-left" placeholder="05xxxxxxxx" />
          </Field>
          <Field label="טלפון בעלת הקליניקה" hint="גיבוי להתראות, אם לקוסמטיקאית של היומן עדיין אין טלפון.">
            <Input value={settings.managerPhone} onChange={(event) => patch({ managerPhone: event.target.value })} dir="ltr" className="text-left" placeholder="05xxxxxxxx" />
          </Field>
          <Field label="כתובת האתר" hint="האתר ייפתח בנתיב /p/הכתובת אחרי שמירה.">
            <Input value={settings.siteSlug} onChange={(event) => patch({ siteSlug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} dir="ltr" className="text-left" placeholder="ortal" />
          </Field>
          <Field label="אינסטגרם">
            <Input value={settings.instagramUrl} onChange={(event) => patch({ instagramUrl: event.target.value })} dir="ltr" className="text-left" placeholder="https://instagram.com/..." />
          </Field>
          <Field label="טיקטוק">
            <Input value={settings.tiktokUrl} onChange={(event) => patch({ tiktokUrl: event.target.value })} dir="ltr" className="text-left" placeholder="https://www.tiktok.com/..." />
          </Field>
          <Field label="תמונת נושא">
            <Input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (!file) return
                void uploadPublicMedia(file)
                  .then((uploaded) => patch({ coverUrl: uploaded.url }))
                  .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "ההעלאה נכשלה"))
              }}
            />
          </Field>
          <Field label="לוגו">
            <Input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (!file) return
                void uploadPublicMedia(file)
                  .then((uploaded) => patch({ logoUrl: uploaded.url }))
                  .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "ההעלאה נכשלה"))
              }}
            />
          </Field>
          <a href={`/p/${settings.siteSlug || settings.tenantId || "clinic-lin"}`} className="inline-block text-sm font-medium text-primary">
            פתיחת האתר האישי
          </a>
          </div>
        </CollapsibleSection>

        <CollapsibleSection title="תזכורות" subtitle="יחסית למועד התור">
          <div className="space-y-3">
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
            <Field label="שעות אחרי הסיום — הנחיות אחרי הטיפול" hint="0 שולח את ההנחיות בשעת הסיום. שלבי ההחלמה, אם הטיפול שולח אותם, יוצאים בשעת הסיום.">
              <Input type="number" value={settings.aftercareHoursAfter} onChange={(event) => patch({ aftercareHoursAfter: Number(event.target.value) })} />
            </Field>
            <Field label="שעות לפני — תזכורת לקוסמטיקאית">
              <Input type="number" value={settings.staffNotifyHoursBefore} onChange={(event) => patch({ staffNotifyHoursBefore: Number(event.target.value) })} />
            </Field>
          </div>
          <Toggle label="הודעה לקוסמטיקאית ברגע שנקבע תור" checked={settings.staffNotifyOnBook} onChange={(checked) => patch({ staffNotifyOnBook: checked })} />
          <Toggle label="תזכורת לקוסמטיקאית יום לפני" checked={settings.staffNotifyDayBefore} onChange={(checked) => patch({ staffNotifyDayBefore: checked })} />
          </div>
        </CollapsibleSection>

        <CollapsibleSection title="הטבת יום הולדת">
          <div className="space-y-3">
          <Field label="כמה ימים מראש">
            <Input type="number" value={settings.birthdayLeadDays} onChange={(event) => patch({ birthdayLeadDays: Number(event.target.value) })} />
          </Field>
          <Field label="נוסח ההודעה">
            <Textarea value={settings.birthdayMessage} onChange={(event) => patch({ birthdayMessage: event.target.value })} />
          </Field>
          </div>
        </CollapsibleSection>

        <CollapsibleSection title="שעות פעילות">
          <div className="space-y-3">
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
          </div>
        </CollapsibleSection>

        <CollapsibleSection title="קוסמטיקאיות">
          <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            לכל קוסמטיקאית אפשר לפתוח יותר מיומן אחד, כדי לטפל במקביל. ההתראות על התורים ביומן שלה נשלחות לטלפון שלה.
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
                    onClick={() => saveStaff({ id: uid("s"), name: member.name, memberId: member.id, treatmentIds: [] })}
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
          </div>
        </CollapsibleSection>

        <CollapsibleSection title="חיבורים">
          <div className="space-y-3">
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
          </div>
        </CollapsibleSection>
      </PageBody>
    </>
  )
}

function MemberName({ member, onSave }: { member: Member; onSave: (member: Member) => void }) {
  const [name, setName] = useState(member.name)
  const [phone, setPhone] = useState(member.phone || "")
  return (
    <div className="grid gap-2 md:grid-cols-[1fr_10rem_auto]">
      <Field label="קוסמטיקאית">
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="טלפון להתראות">
        <Input value={phone} onChange={(event) => setPhone(event.target.value)} dir="ltr" className="text-left" placeholder="05xxxxxxxx" />
      </Field>
      <Button type="button" size="sm" className="self-end" onClick={() => onSave({ ...member, name, phone })}>
        שמירה
      </Button>
    </div>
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
  const [treatmentIds, setTreatmentIds] = useState(person.treatmentIds)
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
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
        <Button type="button" size="sm" onClick={() => onSave({ ...person, treatmentIds })}>
          שמירת יומן
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onDelete(person.id)}>
          הסרה
        </Button>
      </div>
    </div>
  )
}
