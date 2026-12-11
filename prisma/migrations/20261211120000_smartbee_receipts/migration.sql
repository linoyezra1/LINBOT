CREATE TABLE "ClinicReceipt" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL DEFAULT 'clinic-lin',
    "appointmentId" TEXT NOT NULL DEFAULT '',
    "clientId" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL DEFAULT 'receipt',
    "providerMsgId" TEXT NOT NULL,
    "providerMsgReferenceId" TEXT NOT NULL DEFAULT '',
    "apiMessageId" TEXT NOT NULL DEFAULT '',
    "resultCodeId" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "documentId" TEXT NOT NULL DEFAULT '',
    "documentIndex" INTEGER,
    "linkToOriginal" TEXT NOT NULL DEFAULT '',
    "linkToCopy" TEXT NOT NULL DEFAULT '',
    "amount" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT NOT NULL DEFAULT '',
    "customerName" TEXT NOT NULL DEFAULT '',
    "customerPhone" TEXT NOT NULL DEFAULT '',
    "validationErrors" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicReceipt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClinicReceipt_providerMsgId_key" ON "ClinicReceipt"("providerMsgId");
CREATE INDEX "ClinicReceipt_tenantId_createdAt_idx" ON "ClinicReceipt"("tenantId", "createdAt");
CREATE INDEX "ClinicReceipt_appointmentId_kind_idx" ON "ClinicReceipt"("appointmentId", "kind");
