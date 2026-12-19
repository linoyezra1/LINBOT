"use client"

import { useRef, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { Field } from "@/components/field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useApp } from "@/lib/store"

export function DeclareView() {
  const params = useParams<{ clientId: string }>()
  const search = useSearchParams()
  const appointmentId = search.get("appointment") ?? undefined
  const treatmentQuery = search.get("treatment") ?? undefined
  const { data, signDeclaration } = useApp()
  const client = data.clients.find((item) => item.id === params.clientId)
  const appointment = data.appointments.find((item) => item.id === appointmentId)
  const treatment = data.treatments.find((item) => item.id === (appointment?.treatmentId || treatmentQuery))
  const declarationItems = treatment?.declarationItems?.length ? treatment.declarationItems : data.protocols.declarationItems
  const declarationIntro = treatment?.declarationIntro || data.protocols.declarationIntro
  const existing = data.declarations.find((item) => item.clientId === params.clientId && item.appointmentId === appointmentId)
  const [fullName, setFullName] = useState(client?.name ?? "")
  const [phone, setPhone] = useState(client?.phone ?? "")
  const [birthDate, setBirthDate] = useState(client?.birthDate ?? "")
  const [notes, setNotes] = useState("")
  const [answers, setAnswers] = useState<Record<string, "yes" | "no">>({})
  const [signature, setSignature] = useState("")
  const [done, setDone] = useState(!!existing)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)

  if (!client) return <p className="p-6 text-sm">הטופס לא זמין.</p>
  if (done) {
    return (
      <div className="space-y-2 p-6">
        <p className="text-xs font-medium text-primary">{data.settings.businessName}</p>
        <h1 className="text-xl font-bold">ההצהרה נשמרה</h1>
        <p className="text-sm text-muted-foreground">תאריך הלידה נשמר בתיק, גם בשביל הטבת יום ההולדת. לפני כל טיפול נוסף בסדרה מתבקשת חתימה חדשה.</p>
      </div>
    )
  }

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    }
  }

  return (
    <form
      className="space-y-4 p-4 md:p-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (!birthDate || !signature) return
        signDeclaration({
          clientId: client.id,
          appointmentId,
          fullName,
          phone,
          birthDate,
          notes,
          signature,
          answers: declarationItems.map((item) => ({
            id: item.id,
            question: item.text,
            value: answers[item.id] ?? "no",
          })),
        })
        setDone(true)
      }}
    >
      <div>
        <p className="text-xs font-medium text-primary">{data.settings.businessName}</p>
        <h1 className="text-xl font-bold">הצהרת בריאות</h1>
        <p className="mt-1 text-sm text-muted-foreground">{declarationIntro}</p>
      </div>
      <Field label="שם מלא">
        <Input value={fullName} onChange={(event) => setFullName(event.target.value)} required />
      </Field>
      <Field label="טלפון">
        <Input value={phone} onChange={(event) => setPhone(event.target.value)} dir="ltr" className="text-left" required />
      </Field>
      <Field label="תאריך לידה">
        <Input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} required />
      </Field>
      <div className="space-y-3">
        {declarationItems.map((item) => (
          <fieldset key={item.id} className="space-y-2">
            <legend className="text-sm">{item.text}</legend>
            <div className="flex gap-2">
              <Choice
                active={answers[item.id] === "yes"}
                onClick={() => setAnswers((current) => ({ ...current, [item.id]: "yes" }))}
                label="כן"
              />
              <Choice
                active={answers[item.id] === "no"}
                onClick={() => setAnswers((current) => ({ ...current, [item.id]: "no" }))}
                label="לא"
              />
            </div>
          </fieldset>
        ))}
      </div>
      <Field label="הערות רפואיות">
        <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
      <Field label="חתימה">
        <canvas
          ref={canvasRef}
          width={600}
          height={180}
          className="h-28 w-full touch-none rounded-lg border border-input bg-white"
          onPointerDown={(event) => {
            drawing.current = true
            const canvas = canvasRef.current
            const context = canvas?.getContext("2d")
            if (!context) return
            const p = point(event)
            context.beginPath()
            context.moveTo(p.x, p.y)
          }}
          onPointerMove={(event) => {
            if (!drawing.current) return
            const context = canvasRef.current?.getContext("2d")
            if (!context) return
            const p = point(event)
            context.lineWidth = 2.2
            context.lineCap = "round"
            context.strokeStyle = "#3a3150"
            context.lineTo(p.x, p.y)
            context.stroke()
          }}
          onPointerUp={() => {
            drawing.current = false
            setSignature(canvasRef.current?.toDataURL() ?? "")
          }}
          onPointerLeave={() => {
            if (!drawing.current) return
            drawing.current = false
            setSignature(canvasRef.current?.toDataURL() ?? "")
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            const canvas = canvasRef.current
            canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height)
            setSignature("")
          }}
        >
          ניקוי חתימה
        </Button>
      </Field>
      <Button type="submit" className="w-full">
        חתימה ושמירה
      </Button>
    </form>
  )
}

function Choice({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-8 rounded-lg border px-3 text-sm ${active ? "border-primary bg-primary/10 text-primary" : "border-input"}`}
    >
      {label}
    </button>
  )
}
