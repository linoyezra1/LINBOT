import type { AppData } from "@/lib/types"

export async function publishAppointment(data: AppData, appointmentId: string) {
  const appointment = data.appointments.find((item) => item.id === appointmentId)
  const treatment = data.treatments.find((item) => item.id === appointment?.treatmentId)
  const client = data.clients.find((item) => item.id === appointment?.clientId)
  if (!appointment || !treatment || !client) return
  if (appointment.status === "pending_declaration") return
  await fetch("/api/clinic/appointments", {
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
      },
    }),
  })
}
