import type { AppData } from "@/lib/types"

export async function publishClinicProfile(settings: AppData["settings"]) {
  const response = await fetch("/api/clinic/profile", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tenantId: settings.tenantId || "clinic-lin",
      businessNumber: settings.businessNumber || "",
      name: settings.businessName || "",
      address: settings.address || "",
      bitUrl: settings.bitUrl || "",
      phone: settings.publicPhone || "",
      managerPhone: settings.managerPhone || "",
      instagramUrl: settings.instagramUrl || "",
      tiktokUrl: settings.tiktokUrl || "",
      coverUrl: settings.coverUrl || "",
      logoUrl: settings.logoUrl || "",
      siteSlug: settings.siteSlug || settings.tenantId || "clinic-lin",
    }),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error || "שמירת האתר נכשלה")
  }
}

export async function publishPortfolio(data: AppData) {
  const images = data.media
    .filter((item) => item.kind === "image" && item.inPortfolio && item.src && (item.portfolioTitle || item.label))
    .map((item) => ({ id: item.id, title: item.portfolioTitle || item.label, src: item.src || "" }))
  await fetch("/api/clinic/portfolio", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tenantId: data.settings.tenantId || "clinic-lin",
      studioName: data.settings.businessName,
      portfolioUrl: data.settings.portfolioUrl || "",
      images,
    }),
  })
}

export async function publishCatalog(data: AppData) {
  await fetch("/api/clinic/appointments", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tenantId: data.settings.tenantId || "clinic-lin",
      studioName: data.settings.businessName,
      hours: data.settings.hours,
      treatments: data.treatments.map((treatment) => ({
        id: treatment.id,
        name: treatment.name,
        durationMin: treatment.durationMin,
        price: treatment.price,
        active: treatment.active,
        noShowFee: treatment.noShowFee,
        requiresHealthDeclaration: treatment.requiresHealthDeclaration,
        cancellationWindowHours: treatment.cancellationWindowHours,
        cancellationFeeText: treatment.cancellationFeeText,
        protocol: treatment.protocol,
        screening: treatment.screening,
        screeningStopMessage: treatment.screeningStopMessage,
        declarationIntro: treatment.declarationIntro,
        declarationClosing: treatment.declarationClosing,
        declarationItems: treatment.declarationItems,
      })),
      calendars: data.staff.map((person) => ({
        id: person.id,
        name: data.members.find((member) => member.id === person.memberId)?.name || person.name,
        phone: data.members.find((member) => member.id === person.memberId)?.phone || "",
        treatmentIds: person.treatmentIds,
      })),
    }),
  })
}

export async function publishAppointment(data: AppData, appointmentId: string) {
  const appointment = data.appointments.find((item) => item.id === appointmentId)
  const treatment = data.treatments.find((item) => item.id === appointment?.treatmentId)
  const client = data.clients.find((item) => item.id === appointment?.clientId)
  if (!appointment || !treatment || !client) return false
  if (appointment.status === "pending_declaration") return false
  const response = await fetch("/api/clinic/appointments", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tenantId: data.settings.tenantId || "clinic-lin",
      studioName: data.settings.businessName,
      hours: data.settings.hours,
      client: { id: client.id, name: client.name, phone: client.phone },
      treatment: {
        id: treatment.id,
        name: treatment.name,
        durationMin: treatment.durationMin,
        price: treatment.price,
        active: treatment.active,
        noShowFee: treatment.noShowFee,
        requiresHealthDeclaration: treatment.requiresHealthDeclaration,
        cancellationWindowHours: treatment.cancellationWindowHours,
        cancellationFeeText: treatment.cancellationFeeText,
      },
      appointment: {
        id: appointment.id,
        start: appointment.start,
        durationMin: appointment.durationMin,
        status: appointment.status,
        source: appointment.source || "desk",
        staffId: appointment.staffId,
        staffName: data.members.find((member) => member.id === data.staff.find((person) => person.id === appointment.staffId)?.memberId)?.name || data.staff.find((person) => person.id === appointment.staffId)?.name || "",
      },
    }),
  })
  return response.ok
}
