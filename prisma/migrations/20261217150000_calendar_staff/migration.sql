ALTER TABLE "ClinicAppointment" ADD COLUMN "staffId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicAppointment" ADD COLUMN "staffName" TEXT NOT NULL DEFAULT '';

CREATE TABLE "ClinicCalendar" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "treatmentIds" TEXT NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClinicCalendar_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClinicCalendar_tenantId_idx" ON "ClinicCalendar"("tenantId");

ALTER TABLE "ClinicCalendar" ADD CONSTRAINT "ClinicCalendar_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "ClinicProfile"("tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
