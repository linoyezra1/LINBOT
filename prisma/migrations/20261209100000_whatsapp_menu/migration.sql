-- AlterTable
ALTER TABLE "ClinicProfile" ADD COLUMN "managerName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicProfile" ADD COLUMN "managerPhone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicProfile" ADD COLUMN "whatsappKey" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "ClinicTreatment" ADD COLUMN "price" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ClinicTreatment" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "ClinicClient" ADD COLUMN "selectedTreatmentId" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "ClinicInquiry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicInquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClinicProfile_whatsappKey_idx" ON "ClinicProfile"("whatsappKey");

-- CreateIndex
CREATE INDEX "ClinicInquiry_tenantId_createdAt_idx" ON "ClinicInquiry"("tenantId", "createdAt");

-- AddForeignKey
ALTER TABLE "ClinicInquiry" ADD CONSTRAINT "ClinicInquiry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "ClinicProfile"("tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
