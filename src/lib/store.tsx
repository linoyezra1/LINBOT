"use client"

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
  bookAppointment,
  cancelAppointment,
  deliverBirthday,
  deliverClientReminder,
  deliverRetention,
  deliverStaffReminder,
  markNoShow,
  pressClientButton,
  resolveReview,
  sendClientText,
} from "@/lib/flow"
import { createSeed } from "@/lib/seed"
import { visitPlan, type ReminderKind } from "@/lib/rules"
import type {
  AppData,
  AppointmentReceipt,
  BookInput,
  Client,
  MediaItem,
  Member,
  PaymentMethod,
  ProtocolContent,
  Settings,
  SocialPlatform,
  Staff,
  Treatment,
} from "@/lib/types"
import { uid } from "@/lib/format"
import { STUDIO_LEGAL_NAME } from "@/lib/studio"
import { treatmentColor } from "@/lib/treatment-color"
import { DEFAULT_DECLARATION_CLOSING, DEFAULT_DECLARATION_INTRO, PREVIOUS_DECLARATION_INTRO, cancellationFeeTextOf, protocolFieldsFromGlobal } from "@/lib/treatment-policy"
import { publishAppointment, publishCatalog, publishPortfolio } from "@/lib/whatsapp/publish-client"

const KEY = "linbot-clinic-v1"

function displayPhone(value: string) {
  const digits = String(value || "").replace(/\D/g, "")
  const local = digits.startsWith("972") ? `0${digits.slice(3)}` : digits
  return local || value.replace(/^whatsapp:/i, "")
}

function ensureFeedClient(
  clients: Client[],
  item: { clientId: string; clientName: string; clientPhone: string },
) {
  const name = item.clientName.trim() || "לקוחה"
  const phone = displayPhone(item.clientPhone)
  const found = clients.find((client) => client.id === item.clientId)
  if (!found) return { clients: [...clients, { id: item.clientId, name, phone, notes: "" }], changed: true }
  if (found.name === name && found.phone === phone) return { clients, changed: false }
  if (found.name && found.name !== "יקרה" && found.phone) return { clients, changed: false }
  return {
    clients: clients.map((client) =>
      client.id === item.clientId ? { ...client, name: client.name === "יקרה" || !client.name ? name : client.name, phone: client.phone || phone } : client,
    ),
    changed: true,
  }
}

function calendarForTreatment(staff: { id: string; treatmentIds: string[] }[], treatmentId: string, preferredId = "") {
  const matches = staff.filter((person) => person.treatmentIds.includes(treatmentId))
  if (preferredId && matches.some((person) => person.id === preferredId)) return preferredId
  return matches[0]?.id || ""
}

function seriesCount(appointments: { id: string; clientId: string; treatmentId: string; status: string }[], clientId: string, treatmentId: string, appointmentId: string) {
  return (
    appointments.filter(
      (item) => item.id !== appointmentId && item.clientId === clientId && item.treatmentId === treatmentId && item.status !== "cancelled",
    ).length + 1
  )
}

function numberOr(value: number | undefined, fallback: number | undefined, hard: number) {
  if (typeof value === "number" && !Number.isNaN(value)) return value
  if (typeof fallback === "number" && !Number.isNaN(fallback)) return fallback
  return hard
}

function withTreatmentPolicy(data: AppData): AppData {
  const legacy = data.settings as Settings & {
    depositAmount?: number
    noShowFee?: number
    cancellationWindowHours?: number
    depositOnlyHours?: number
    returningWithinMonths?: number
    newClientAfterMonths?: number
  }
  const protocols = {
    ...data.protocols,
    declarationIntro:
      !data.protocols.declarationIntro?.trim() || data.protocols.declarationIntro.trim() === PREVIOUS_DECLARATION_INTRO
        ? DEFAULT_DECLARATION_INTRO
        : data.protocols.declarationIntro,
    declarationClosing: data.protocols.declarationClosing?.trim() || DEFAULT_DECLARATION_CLOSING,
  }
  return {
    ...data,
    protocols,
    treatments: data.treatments.map((item) => ({
      ...item,
      depositAmount: numberOr(item.depositAmount, legacy.depositAmount, 150),
      noShowFee: numberOr(item.noShowFee, legacy.noShowFee, 350),
      cancellationWindowHours: numberOr(item.cancellationWindowHours, legacy.cancellationWindowHours, 72),
      cancellationFeeText: cancellationFeeTextOf(item),
      requiresHealthDeclaration:
        typeof item.requiresHealthDeclaration === "boolean" ? item.requiresHealthDeclaration : item.protocol === "micropigmentation",
      depositOnlyHours: numberOr(item.depositOnlyHours, legacy.depositOnlyHours, 3),
      returningWithinMonths: numberOr(item.returningWithinMonths, legacy.returningWithinMonths, 12),
      newClientAfterMonths: numberOr(item.newClientAfterMonths, legacy.newClientAfterMonths, 14),
      touchupGapDays: numberOr(item.touchupGapDays, data.settings.microGapDays, 30),
      retentionDays: numberOr(item.retentionDays, data.settings.regularRetentionDays, 21),
      retentionMonths: numberOr(item.retentionMonths, data.settings.microRetentionMonths, 11),
      sendHealingStages:
        typeof item.sendHealingStages === "boolean"
          ? item.sendHealingStages
          : item.protocol === "micropigmentation" && data.settings.sendHealingStages !== false,
      sendAftercare:
        typeof item.sendAftercare === "boolean"
          ? item.sendAftercare
          : item.protocol !== "micropigmentation" || data.settings.sendAftercareMicro !== false,
      color: treatmentColor(item.color, item.id),
      ...protocolFieldsFromGlobal(item.protocol, protocols, item),
    })),
  }
}

type Store = {
  data: AppData
  setActiveClient: (clientId: string) => void
  saveSettings: (settings: Settings) => void
  saveProtocols: (protocols: ProtocolContent) => void
  saveTreatment: (treatment: Treatment) => void
  duplicateTreatment: (id: string) => string | null
  deleteTreatment: (id: string) => boolean
  saveClient: (client: Client, quiet?: boolean) => void
  deleteClient: (id: string) => Promise<void>
  saveStaff: (person: Staff) => void
  deleteStaff: (id: string) => void
  saveMember: (member: Member) => void
  deleteMember: (id: string) => void
  book: (input: BookInput, newClient?: Client) => Promise<boolean>
  cancel: (appointmentId: string) => void
  markMissed: (appointmentId: string) => void
  markPaid: (appointmentId: string, kind: "deposit" | "balance", paid?: boolean) => void
  recordPayment: (input: {
    appointmentId: string
    kind: "deposit" | "balance"
    method: PaymentMethod
    amount: number
    receipt?: AppointmentReceipt
  }) => void
  setAppointmentPrice: (appointmentId: string, price: number) => void
  issueInvoice: (appointmentId: string, receiptLabel?: string) => void
  complete: (appointmentId: string) => void
  addMedia: (item: Omit<MediaItem, "id">) => void
  updateMedia: (id: string, patch: Partial<MediaItem>) => void
  deleteMedia: (id: string) => void
  publish: (input: { clientId: string; mediaId: string; caption: string; platforms: SocialPlatform[] }) => boolean
  signDeclaration: (input: {
    clientId: string
    appointmentId?: string
    fullName: string
    phone: string
    birthDate: string
    answers: { id: string; question: string; value: "yes" | "no" }[]
    notes: string
    signature: string
  }) => void
  sendText: (clientId: string, text: string) => void
  press: (clientId: string, buttonId: string) => void
  review: (reviewId: string, approved: boolean) => void
  sendReminder: (appointmentId: string, kind: ReminderKind) => void
  sendStaffReminder: (appointmentId: string, kind: "day" | "soon") => void
  sendBirthday: (clientId: string) => void
  sendRetention: (id: string, clientId: string, text: string) => void
  resetDemo: () => void
}

const Ctx = createContext<Store | null>(null)

export function useApp() {
  const value = useContext(Ctx)
  if (!value) throw new Error("המערכת לא נטענה")
  return value
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY)
      if (!raw) {
        setData(createSeed())
        return
      }
      const parsed = JSON.parse(raw) as AppData
      if (parsed.version !== 4 || !parsed.settings || !parsed.appointments || !parsed.members) {
        setData(createSeed())
        return
      }
      if (!parsed.settings.tenantId) parsed.settings.tenantId = "clinic-lin"
      if (!parsed.settings.portfolioUrl) parsed.settings.portfolioUrl = ""
      if (!parsed.settings.businessNumber) parsed.settings.businessNumber = ""
      if (!parsed.settings.siteSlug) parsed.settings.siteSlug = parsed.settings.tenantId || "clinic-lin"
      if (!parsed.settings.address) parsed.settings.address = ""
      if (!parsed.settings.bitUrl) parsed.settings.bitUrl = ""
      if (!parsed.settings.publicPhone) parsed.settings.publicPhone = ""
      if (!parsed.settings.managerPhone) parsed.settings.managerPhone = ""
      if (!parsed.settings.instagramUrl) parsed.settings.instagramUrl = ""
      if (!parsed.settings.tiktokUrl) parsed.settings.tiktokUrl = ""
      if (!parsed.settings.coverUrl) parsed.settings.coverUrl = ""
      if (!parsed.settings.logoUrl) parsed.settings.logoUrl = ""
      parsed.appointments = (parsed.appointments || []).map((item) => ({
        ...item,
        receipts: Array.isArray(item.receipts) ? item.receipts : [],
      }))
      parsed.media = (parsed.media || []).map((item) => ({
        ...item,
        treatmentId:
          item.treatmentId || parsed.appointments.find((appointment) => appointment.id === item.appointmentId)?.treatmentId,
        inPortfolio: Boolean(item.inPortfolio),
        portfolioTitle: item.portfolioTitle || item.label || "",
      }))
      setData(withTreatmentPolicy(parsed))
    } catch {
      setData(withTreatmentPolicy(createSeed()))
    }
  }, [])

  const knownAppointments = useRef<Map<string, string> | null>(null)
  const appliedFromServer = useRef(new Set<string>())
  const deletedClients = useRef(new Set<string>())

  useEffect(() => {
    if (!data) return
    const name = data.settings.businessName.trim()
    document.title = !name || name === "סטודיו לין" ? STUDIO_LEGAL_NAME : name
  }, [data?.settings.businessName])

  useEffect(() => {
    if (!data) return
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch {
      toast.error("לא הצלחתי לשמור את הנתונים בדפדפן. כדאי להקטין תמונות בגלריה.")
    }
  }, [data])

  const portfolioKey = data
    ? `${data.settings.portfolioUrl}|${data.media.filter((item) => item.inPortfolio).map((item) => `${item.id}:${item.portfolioTitle}:${item.src?.length || 0}`).join(",")}`
    : ""

  useEffect(() => {
    if (!data || !portfolioKey) return
    const timer = window.setTimeout(() => {
      void publishPortfolio(data).catch(() => undefined)
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [portfolioKey])

  const catalogKey = data
    ? `${data.settings.tenantId}|${data.settings.businessName}|${data.treatments.map((item) => `${item.id}:${item.name}:${item.price}:${item.durationMin}:${item.active}:${item.protocol}:${item.requiresHealthDeclaration}:${item.declarationIntro}:${item.declarationClosing}:${item.declarationItems.map((row) => row.text).join("/")}:${item.screening.map((row) => row.question).join("/")}`).join(",")}|${data.staff.map((person) => `${person.id}:${person.memberId}:${person.treatmentIds.join("+")}`).join(",")}|${data.members.map((member) => `${member.id}:${member.name}:${member.phone || ""}`).join(",")}`
    : ""

  useEffect(() => {
    if (!data || !catalogKey) return
    const timer = window.setTimeout(() => {
      void publishCatalog(data).catch(() => undefined)
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [catalogKey])

  useEffect(() => {
    if (!data) return
    const current = new Map(data.appointments.map((item) => [item.id, item.status]))
    if (!knownAppointments.current) {
      knownAppointments.current = current
      return
    }
    for (const [id, status] of current) {
      const previous = knownAppointments.current.get(id)
      const marker = `${id}:${status}`
      if (appliedFromServer.current.has(marker)) continue
      const becameClosed = (status === "reserved" || status === "confirmed") && previous !== status
      const becameCancelled = status === "cancelled" && previous && previous !== "cancelled"
      if (becameClosed || becameCancelled) void publishAppointment(data, id).catch(() => undefined)
    }
    knownAppointments.current = current
  }, [data])

  useEffect(() => {
    if (!data) return
    const tenantId = data.settings.tenantId || "clinic-lin"
    const pull = async () => {
      const response = await fetch(`/api/clinic/appointments?tenantId=${encodeURIComponent(tenantId)}`)
      if (!response.ok) return
      const body = (await response.json()) as {
        appointments?: {
          id: string
          clientId: string
          clientName: string
          clientPhone: string
          treatmentId: string
          treatmentName?: string
          price?: number
          start: string
          durationMin: number
          status: string
          source?: "whatsapp" | "desk"
          staffId?: string
          staffName?: string
        }[]
        notices?: { id: string; clientId: string; appointmentId: string; body: string; createdAt: string }[]
        reviews?: { id: string; clientId: string; clientName: string; clientPhone: string; treatmentId: string; imageUrl: string; createdAt: string }[]
      }
      setData((prev) => {
        if (!prev) return prev
        let appointments = prev.appointments
        let clients = prev.clients
        let alerts = prev.alerts
        let reviews = prev.reviews
        let changed = false
        for (const item of body.appointments || []) {
          const localStatus = item.status === "CONFIRMED" ? "confirmed" : item.status === "RESCHEDULING" || item.status === "CANCELLED" ? "cancelled" : item.status === "RESERVED" ? "reserved" : ""
          if (!localStatus) continue
          const clientWasMissing = !clients.some((client) => client.id === item.clientId)
          const ensured = ensureFeedClient(clients, item)
          if (ensured.changed) {
            clients = ensured.clients
            changed = true
          }
          const treatment = prev.treatments.find((entry) => entry.id === item.treatmentId)
          const existing = appointments.find((appointment) => appointment.id === item.id)
          if (existing) {
            let next = existing
            if (existing.status !== localStatus) {
              appliedFromServer.current.add(`${item.id}:${localStatus}`)
              next = { ...next, status: localStatus }
            }
            if (item.source === "whatsapp" && next.source !== "whatsapp") next = { ...next, source: "whatsapp" }
            if (item.source === "whatsapp" || next.source === "whatsapp") {
              const assigned = calendarForTreatment(prev.staff, item.treatmentId, item.staffId || next.staffId)
              if (assigned && assigned !== next.staffId) next = { ...next, staffId: assigned }
            }
            const unpaid = next.price === 0 && next.depositDue === 0 && !next.depositPaid && !next.balancePaid
            if (treatment && unpaid && (item.source === "whatsapp" || clientWasMissing)) {
              const plan = visitPlan({ ...prev, clients, appointments }, item.clientId, treatment, new Date(item.start))
              next = {
                ...next,
                durationMin: item.durationMin || plan.durationMin,
                bufferMin: treatment.bufferMin,
                price: plan.price,
                depositDue: treatment.depositAmount,
                standing: plan.standing,
                seriesIndex: seriesCount(appointments, item.clientId, item.treatmentId, item.id),
              }
            }
            if (next !== existing) {
              appointments = appointments.map((appointment) => (appointment.id === item.id ? next : appointment))
              changed = true
            }
            continue
          }
          if (localStatus === "cancelled") continue
          if (deletedClients.current.has(item.clientId)) continue
          const staffId = calendarForTreatment(prev.staff, item.treatmentId, item.staffId)
          if (!staffId) continue
          appliedFromServer.current.add(`${item.id}:reserved`)
          const plan = treatment ? visitPlan({ ...prev, clients, appointments }, item.clientId, treatment, new Date(item.start)) : null
          appointments = [
            ...appointments,
            {
              id: item.id,
              clientId: item.clientId,
              staffId,
              treatmentId: item.treatmentId,
              start: item.start,
              status: "reserved",
              seriesIndex: seriesCount(appointments, item.clientId, item.treatmentId, item.id),
              standing: plan?.standing || "new",
              durationMin: item.durationMin || plan?.durationMin || 60,
              bufferMin: treatment?.bufferMin || 0,
              price: plan?.price ?? item.price ?? 0,
              depositDue: treatment?.depositAmount || 0,
              depositPaid: false,
              balancePaid: false,
              invoiceIssued: false,
              receipts: [],
              source: item.source === "whatsapp" ? "whatsapp" : "desk",
            },
          ]
          changed = true
        }
        for (const notice of body.notices || []) {
          if (alerts.some((alert) => alert.id === notice.id)) continue
          const health = notice.body.startsWith("התראה רפואית")
          alerts = [
            {
              id: notice.id,
              kind: health ? "health" : "cancel",
              title: health ? "התראה רפואית" : "בקשת שינוי תור מוואטסאפ",
              body: notice.body,
              at: notice.createdAt,
              clientId: notice.clientId,
              appointmentId: notice.appointmentId,
            },
            ...alerts,
          ]
          changed = true
        }
        for (const item of body.reviews || []) {
          const ensured = ensureFeedClient(clients, { clientId: item.clientId, clientName: item.clientName, clientPhone: item.clientPhone })
          if (ensured.changed) {
            clients = ensured.clients
            changed = true
          }
          if (reviews.some((review) => review.id === item.id)) continue
          reviews = [{ id: item.id, clientId: item.clientId, status: "pending", createdAt: item.createdAt, tone: 5 }, ...reviews]
          if (!alerts.some((alert) => alert.reviewId === item.id)) {
            alerts = [
              {
                id: `alert-${item.id}`,
                kind: "brow",
                title: "בקשה לאישור גבה",
                body: `${item.clientName} שלחה תמונת גבות ללא איפור וממתינה לאישור.`,
                at: item.createdAt,
                clientId: item.clientId,
                reviewId: item.id,
              },
              ...alerts,
            ]
          }
          changed = true
        }
        return changed ? { ...prev, appointments, clients, alerts, reviews } : prev
      })
    }
    void pull().catch(() => undefined)
    const timer = window.setInterval(() => {
      void pull().catch(() => undefined)
    }, 30000)
    return () => window.clearInterval(timer)
  }, [data?.settings.tenantId])

  const api = useMemo<Store | null>(() => {
    if (!data) return null
    return {
      data,
      setActiveClient: (clientId) => setData((prev) => (prev ? { ...prev, activeThreadClientId: clientId } : prev)),
      saveSettings: (settings) => {
        setData((prev) => (prev ? { ...prev, settings } : prev))
        toast.success("ההגדרות נשמרו")
      },
      saveProtocols: (protocols) => {
        setData((prev) => (prev ? { ...prev, protocols } : prev))
        toast.success("הפרוטוקולים נשמרו")
      },
      saveTreatment: (treatment) => {
        setData((prev) => {
          if (!prev) return prev
          const exists = prev.treatments.some((item) => item.id === treatment.id)
          return {
            ...prev,
            treatments: exists
              ? prev.treatments.map((item) => (item.id === treatment.id ? treatment : item))
              : [...prev.treatments, treatment],
          }
        })
        toast.success("הטיפול נשמר")
      },
      duplicateTreatment: (id) => {
        const source = data.treatments.find((item) => item.id === id)
        if (!source) return null
        const copyId = uid("t")
        const copy: Treatment = {
          ...source,
          id: copyId,
          name: `${source.name} עותק`,
          screening: source.screening.map((item) => ({ ...item })),
          declarationItems: source.declarationItems.map((item) => ({ ...item })),
        }
        setData((prev) =>
          prev
            ? {
                ...prev,
                treatments: [...prev.treatments, copy],
                staff: prev.staff.map((person) =>
                  person.treatmentIds.includes(id) ? { ...person, treatmentIds: [...person.treatmentIds, copyId] } : person,
                ),
              }
            : prev,
        )
        toast.success("הטיפול שוכפל")
        return copyId
      },
      deleteTreatment: (id) => {
        const used = data.appointments.some((item) => item.treatmentId === id)
        if (used) {
          toast.error("אי אפשר למחוק טיפול שכבר יש לו תורים. אפשר להפוך אותו ללא פעיל.")
          return false
        }
        setData((prev) =>
          prev
            ? {
                ...prev,
                treatments: prev.treatments.filter((item) => item.id !== id),
                staff: prev.staff.map((person) => ({
                  ...person,
                  treatmentIds: person.treatmentIds.filter((item) => item !== id),
                })),
              }
            : prev,
        )
        return true
      },
      saveClient: (client, quiet) => {
        setData((prev) => {
          if (!prev) return prev
          const exists = prev.clients.some((item) => item.id === client.id)
          return {
            ...prev,
            clients: exists ? prev.clients.map((item) => (item.id === client.id ? client : item)) : [...prev.clients, client],
          }
        })
        if (!quiet) toast.success("תיק הלקוחה נשמר")
      },
      deleteClient: async (id) => {
        deletedClients.current.add(id)
        const tenantId = data.settings.tenantId || "clinic-lin"
        let serverError = ""
        try {
          const response = await fetch(`/api/clinic/clients/${encodeURIComponent(id)}?tenantId=${encodeURIComponent(tenantId)}`, { method: "DELETE" })
          if (!response.ok) {
            const body = (await response.json().catch(() => null)) as { error?: string } | null
            serverError = body?.error || "לא הצלחתי למחוק את הלקוחה בשרת."
          }
        } catch {
          serverError = "לא הצלחתי למחוק את הלקוחה בשרת."
        }
        setData((prev) => {
          if (!prev) return prev
          const appointmentIds = new Set(prev.appointments.filter((item) => item.clientId === id).map((item) => item.id))
          return {
            ...prev,
            clients: prev.clients.filter((item) => item.id !== id),
            appointments: prev.appointments.filter((item) => item.clientId !== id),
            media: prev.media.filter((item) => item.clientId !== id),
            declarations: prev.declarations.filter((item) => item.clientId !== id),
            reviews: prev.reviews.filter((item) => item.clientId !== id),
            posts: prev.posts.filter((item) => item.clientId !== id),
            threads: prev.threads.filter((item) => item.clientId !== id),
            alerts: prev.alerts.filter((item) => item.clientId !== id && !(item.appointmentId && appointmentIds.has(item.appointmentId))),
            activeThreadClientId: prev.activeThreadClientId === id ? "" : prev.activeThreadClientId,
          }
        })
        if (serverError) toast.error(`הלקוחה הוסרה מהרשימה. ${serverError}`)
        else toast.success("הלקוחה נמחקה")
      },
      saveStaff: (person) => {
        setData((prev) => {
          if (!prev) return prev
          const exists = prev.staff.some((item) => item.id === person.id)
          return {
            ...prev,
            staff: exists ? prev.staff.map((item) => (item.id === person.id ? person : item)) : [...prev.staff, person],
          }
        })
        toast.success("היומן נשמר")
      },
      deleteStaff: (id) => {
        const used = data.appointments.some((item) => item.staffId === id && item.status !== "cancelled")
        if (used || data.staff.length <= 1) {
          toast.error("היומן הזה עדיין משויך לתורים, או שהוא היומן האחרון.")
          return
        }
        setData((prev) => (prev ? { ...prev, staff: prev.staff.filter((item) => item.id !== id) } : prev))
      },
      saveMember: (member) => {
        setData((prev) => {
          if (!prev) return prev
          const exists = prev.members.some((item) => item.id === member.id)
          return {
            ...prev,
            members: exists ? prev.members.map((item) => (item.id === member.id ? member : item)) : [...prev.members, member],
          }
        })
        toast.success("איש הצוות נשמר")
      },
      deleteMember: (id) => {
        if (data.staff.some((item) => item.memberId === id)) {
          toast.error("צריך קודם להסיר את היומנים של הקוסמטיקאית.")
          return
        }
        setData((prev) => (prev ? { ...prev, members: prev.members.filter((item) => item.id !== id) } : prev))
      },
      book: async (input, newClient) => {
        if (!data) return false
        const base = newClient ? { ...data, clients: [...data.clients, newClient] } : data
        const result = bookAppointment(base, input, { reserveNow: true })
        if (!result.ok) {
          toast.error(result.message || "לא הצלחתי לשריין את התור")
          return false
        }
        const appointmentId = result.data.appointments.find((item) => !base.appointments.some((old) => old.id === item.id))?.id ?? ""
        setData(result.data)
        const sent = appointmentId ? await publishAppointment(result.data, appointmentId).catch(() => false) : false
        toast.success(sent ? "התור נקבע בהצלחה. נשלח ללקוחה בוואטסאפ." : "התור נקבע. ההודעה בוואטסאפ לא נשלחה.")
        return true
      },
      cancel: (appointmentId) => {
        setData((prev) => (prev ? cancelAppointment(prev, appointmentId) : prev))
        toast.success("התור בוטל")
      },
      markMissed: (appointmentId) => {
        setData((prev) => (prev ? markNoShow(prev, appointmentId) : prev))
        toast.success("סומנה אי הגעה")
      },
      markPaid: (appointmentId, kind, paid = true) => {
        setData((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            appointments: prev.appointments.map((item) => {
              if (item.id !== appointmentId) return item
              if (kind === "deposit") return { ...item, depositPaid: paid, depositPaymentMethod: paid ? item.depositPaymentMethod : undefined }
              return { ...item, balancePaid: paid, balancePaymentMethod: paid ? item.balancePaymentMethod : undefined }
            }),
          }
        })
        toast.success(paid ? "התשלום סומן." : "סימון התשלום הוסר")
      },
      recordPayment: (input) => {
        setData((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            appointments: prev.appointments.map((item) => {
              if (item.id !== input.appointmentId) return item
              const receipts = item.receipts ?? []
              const receipt = input.receipt
              const nextReceipts =
                receipt && !receipts.some((saved) => saved.kind === receipt.kind && saved.documentIndex === receipt.documentIndex && saved.linkToOriginal === receipt.linkToOriginal)
                  ? [...receipts, receipt]
                  : receipts
              const labels = nextReceipts
                .map((saved) => (saved.documentIndex ? `קבלה ${saved.documentIndex}` : "קבלה"))
                .filter((label, index, all) => all.indexOf(label) === index)
              return {
                ...item,
                depositPaid: input.kind === "deposit" ? true : item.depositPaid,
                balancePaid: input.kind === "balance" ? true : item.balancePaid,
                depositPaymentMethod: input.kind === "deposit" ? input.method : item.depositPaymentMethod,
                balancePaymentMethod: input.kind === "balance" ? input.method : item.balancePaymentMethod,
                receipts: nextReceipts,
                invoiceIssued: nextReceipts.length > 0 || item.invoiceIssued,
                invoiceNumber: labels.length ? labels.join(" · ") : item.invoiceNumber,
              }
            }),
          }
        })
      },
      setAppointmentPrice: (appointmentId, price) => {
        const amount = Number.isFinite(price) ? Math.max(0, price) : 0
        setData((prev) =>
          prev
            ? {
                ...prev,
                appointments: prev.appointments.map((item) => (item.id === appointmentId ? { ...item, price: amount } : item)),
              }
            : prev,
        )
      },
      issueInvoice: (appointmentId, receiptLabel) => {
        const appointment = data.appointments.find((item) => item.id === appointmentId)
        if (!appointment) return
        if (appointment.invoiceIssued) {
          toast.error("כבר הופקה קבלה לתור הזה.")
          return
        }
        if (!receiptLabel) {
          toast.error("הקבלה מופקת מול SmartBee אחרי התשלום.")
          return
        }
        setData((prev) =>
          prev
            ? {
                ...prev,
                appointments: prev.appointments.map((item) =>
                  item.id === appointmentId ? { ...item, invoiceIssued: true, invoiceNumber: receiptLabel } : item,
                ),
              }
            : prev,
        )
        toast.success(receiptLabel)
      },
      complete: (appointmentId) => {
        setData((prev) =>
          prev
            ? {
                ...prev,
                appointments: prev.appointments.map((item) =>
                  item.id === appointmentId ? { ...item, status: "completed" } : item,
                ),
              }
            : prev,
        )
        toast.success("הטיפול סומן כהושלם")
      },
      addMedia: (item) => {
        setData((prev) => (prev ? { ...prev, media: [{ ...item, id: uid("md") }, ...prev.media] } : prev))
        toast.success(item.inPortfolio ? "התמונה נוספה לגלריה" : "הקובץ נוסף לתיק")
      },
      updateMedia: (id, patch) => {
        setData((prev) =>
          prev ? { ...prev, media: prev.media.map((item) => (item.id === id ? { ...item, ...patch } : item)) } : prev,
        )
      },
      deleteMedia: (id) => {
        setData((prev) =>
          prev
            ? {
                ...prev,
                media: prev.media.filter((item) => item.id !== id),
                posts: prev.posts.filter((item) => item.mediaId !== id),
              }
            : prev,
        )
        toast.success("הקובץ נמחק מהגלריה")
      },
      publish: (input) => {
        const media = data.media.find((item) => item.id === input.mediaId)
        if (!media) return false
        if (!input.caption.trim()) {
          toast.error("צריך מלל לפוסט לפני הפרסום.")
          return false
        }
        if (input.platforms.length === 0) {
          toast.error("בחרי לפחות רשת אחת.")
          return false
        }
        if (input.platforms.includes("tiktok") && media.kind !== "video") {
          toast.error("לטיקטוק אפשר להעלות סרטונים בלבד. תמונה יכולה להתפרסם באינסטגרם ובפייסבוק.")
          return false
        }
        setData((prev) =>
          prev
            ? {
                ...prev,
                posts: [
                  {
                    id: uid("post"),
                    clientId: input.clientId,
                    mediaId: input.mediaId,
                    caption: input.caption.trim(),
                    platforms: input.platforms,
                    createdAt: new Date().toISOString(),
                  },
                  ...prev.posts,
                ],
              }
            : prev,
        )
        return true
      },
      signDeclaration: (input) => {
        if (!input.signature) {
          toast.error("חסרה חתימה על המסך.")
          return
        }
        setData((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            declarations: [
              {
                id: uid("dec"),
                clientId: input.clientId,
                appointmentId: input.appointmentId,
                fullName: input.fullName,
                phone: input.phone,
                birthDate: input.birthDate,
                answers: input.answers,
                notes: input.notes,
                signature: input.signature,
                signedAt: new Date().toISOString(),
              },
              ...prev.declarations,
            ],
            clients: prev.clients.map((client) =>
              client.id === input.clientId
                ? { ...client, birthDate: input.birthDate, name: input.fullName || client.name, phone: input.phone || client.phone }
                : client,
            ),
          }
        })
        toast.success("ההצהרה נחתמה ונשמרה בתיק")
      },
      sendText: (clientId, text) => setData((prev) => (prev ? sendClientText(prev, clientId, text) : prev)),
      press: (clientId, buttonId) => setData((prev) => (prev ? pressClientButton(prev, clientId, buttonId) : prev)),
      review: (reviewId, approved) => {
        setData((prev) => (prev ? resolveReview(prev, reviewId, approved) : prev))
        void fetch("/api/clinic/reviews", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: reviewId, approved }),
        }).catch(() => undefined)
        toast.success(approved ? "הגבה אושרה והלקוחה קיבלה הודעה" : "הגבה נדחתה והלקוחה עודכנה")
      },
      sendReminder: (appointmentId, kind) => {
        setData((prev) => (prev ? deliverClientReminder(prev, appointmentId, kind) : prev))
        toast.success("התזכורת נשלחה לשיחת הלקוחה")
      },
      sendStaffReminder: (appointmentId, kind) => {
        setData((prev) => (prev ? deliverStaffReminder(prev, appointmentId, kind) : prev))
        toast.success("התזכורת נשלחה למנהלת")
      },
      sendBirthday: (clientId) => {
        setData((prev) => (prev ? deliverBirthday(prev, clientId) : prev))
        toast.success("הטבת יום ההולדת נשלחה")
      },
      sendRetention: (id, clientId, text) => {
        setData((prev) => (prev ? deliverRetention(prev, id, clientId, text) : prev))
        toast.success("תזכורת השימור נשלחה")
      },
      resetDemo: () => {
        const fresh = createSeed()
        localStorage.removeItem(KEY)
        setData(fresh)
        toast.success("נתוני ההדגמה אופסו")
      },
    }
  }, [data])

  if (!data || !api) return <div className="min-h-dvh bg-background" />
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
