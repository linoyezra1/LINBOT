-- CreateTable
CREATE TABLE "ClinicMessage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClinicMessage_clientId_createdAt_idx" ON "ClinicMessage"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "ClinicMessage_tenantId_createdAt_idx" ON "ClinicMessage"("tenantId", "createdAt");

-- AddForeignKey
ALTER TABLE "ClinicMessage" ADD CONSTRAINT "ClinicMessage_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "ClinicClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
