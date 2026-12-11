"use client"

import { useEffect, useMemo, useState } from "react"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatDay, toDatetimeLocal, uid } from "@/lib/format"
import { microSeries, staffForTreatment, treatmentOf, visitPlan, calendarLabel } from "@/lib/rules"
import { useApp } from "@/lib/store"
import { seriesLabel } from "@/components/badges"

export function BookDialog({
  open,
  onOpenChange,
  preset,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  preset?: { clientId?: string; staffId?: string; start?: string }
}) {
  const { data, book } = useApp()
  const [clientId, setClientId] = useState(preset?.clientId ?? "")
  const [isNew, setIsNew] = useState(false)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [treatmentId, setTreatmentId] = useState(data.treatments.find((item) => item.active)?.id ?? "")
  const [staffId, setStaffId] = useState(preset?.staffId ?? "")
  const [start, setStart] = useState(preset?.start ? toDatetimeLocal(preset.start) : "")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setClientId(preset?.clientId || data.clients[0]?.id || "")
    setIsNew(false)
    setName("")
    setPhone("")
    const first = data.treatments.find((item) => item.active)
    setTreatmentId(first?.id ?? "")
    setStaffId(preset?.staffId ?? "")
    setStart(preset?.start ? toDatetimeLocal(preset.start) : "")
    // הטופס מאותחל רק כשהדיאלוג נפתח, לא בכל עדכון של הנתונים.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset?.clientId, preset?.staffId, preset?.start])

  const people = staffForTreatment(data, treatmentId)
  const treatment = treatmentOf(data, treatmentId)
  const series = useMemo(() => {
    if (!clientId || isNew || treatment?.protocol !== "micropigmentation") return null
    if (!treatment) return null
    return microSeries(data, clientId, treatment)
  }, [clientId, data, isNew, treatment])
  const plan = treatment && !isNew && clientId ? visitPlan(data, clientId, treatment) : null

  useEffect(() => {
    if (people.length === 0) return
    if (!people.some((person) => person.id === staffId)) setStaffId(people[0].id)
  }, [people, staffId])

  async function submit() {
    let id = clientId
    let created: { id: string; name: string; phone: string; notes: string } | undefined
    if (isNew) {
      if (!name.trim() || !phone.trim()) return
      id = uid("c")
      created = { id, name: name.trim(), phone: phone.trim(), notes: "" }
    }
    if (!id || !treatmentId || !staffId || !start) return
    setSaving(true)
    const ok = await book({ clientId: id, treatmentId, staffId, start: new Date(start).toISOString() }, created)
    setSaving(false)
    if (ok) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>קביעת תור</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="לקוחה">
            <Select
              value={isNew ? "__new" : clientId}
              onValueChange={(value) => {
                if (value === "__new") setIsNew(true)
                else {
                  setIsNew(false)
                  setClientId(value ?? "")
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue className="text-start" placeholder="בחירה">
                  {(value) => (value === "__new" ? "לקוחה חדשה" : data.clients.find((client) => client.id === value)?.name ?? "")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {data.clients.map((client) => (
                  <SelectItem key={client.id} value={client.id} label={client.name}>
                    {client.name}
                  </SelectItem>
                ))}
                <SelectItem value="__new" label="לקוחה חדשה">לקוחה חדשה</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {isNew ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="שם מלא">
                <Input value={name} onChange={(event) => setName(event.target.value)} />
              </Field>
              <Field label="טלפון">
                <Input value={phone} onChange={(event) => setPhone(event.target.value)} dir="ltr" className="text-left" />
              </Field>
            </div>
          ) : null}
          <Field label="טיפול">
            <Select value={treatmentId} onValueChange={(value) => setTreatmentId(value ?? "")}>
              <SelectTrigger className="w-full">
                <SelectValue className="text-start">
                  {(value) => {
                    const item = data.treatments.find((treatment) => treatment.id === value)
                    return item ? `${item.name} · ${item.durationMin} דק׳` : ""
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {data.treatments
                  .filter((item) => item.active)
                  .map((item) => (
                    <SelectItem key={item.id} value={item.id} label={`${item.name} · ${item.durationMin} דק׳`}>
                      {item.name} · {item.durationMin} דק׳
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </Field>
          {treatment && series ? (
            <p className="rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary">
              {seriesLabel(series.nextIndex, treatment.protocol)}
              {series.renewal ? " · חידוש שנתי, כולל סינון מחדש בבוט" : ""}
              {series.earliest ? ` · לא לפני ${formatDay(series.earliest)}` : ""}
              {series.nextIndex >= 3 ? " · תיקון נוסף לא נחסם" : ""}
            </p>
          ) : null}
          {plan ? (
            <p className="rounded-lg bg-secondary px-3 py-2 text-xs text-secondary-foreground">
              {plan.standing === "new" ? "לקוחה חדשה" : "לקוחה חוזרת"} · {plan.durationMin} דק׳ טיפול + {plan.bufferMin} דק׳ התארגנות
            </p>
          ) : null}
          <Field label="יומן" hint="לקוסמטיקאית יכולים להיות כמה יומנים. הם לא מתנגשים זה בזה.">
            <Select value={staffId} onValueChange={(value) => setStaffId(value ?? "")}>
              <SelectTrigger className="w-full">
                <SelectValue className="text-start" placeholder="בחירה">
                  {(value) => calendarLabel(data, String(value ?? ""))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {people.map((person) => (
                  <SelectItem key={person.id} value={person.id} label={calendarLabel(data, person.id)}>
                    {calendarLabel(data, person.id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="מועד">
            <Input type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button type="button" onClick={() => void submit()} disabled={saving}>
            קבע תור
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
