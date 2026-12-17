ALTER TABLE "ClinicTreatment" ADD COLUMN "protocolJson" TEXT NOT NULL DEFAULT '{}';

CREATE TABLE "ClinicReview" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "treatmentId" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "imageUrl" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClinicReview_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClinicReview_tenantId_status_idx" ON "ClinicReview"("tenantId", "status");

ALTER TABLE "ClinicReview" ADD CONSTRAINT "ClinicReview_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "ClinicProfile"("tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClinicReview" ADD CONSTRAINT "ClinicReview_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "ClinicClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
