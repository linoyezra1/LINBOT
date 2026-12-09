-- AlterTable
ALTER TABLE "ClinicProfile" ADD COLUMN "portfolioUrl" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "ClinicPortfolioImage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL DEFAULT '',
    "contentType" TEXT NOT NULL DEFAULT 'image/jpeg',
    "dataBase64" TEXT NOT NULL DEFAULT '',
    "sort" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicPortfolioImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClinicPortfolioImage_tenantId_sort_idx" ON "ClinicPortfolioImage"("tenantId", "sort");

-- AddForeignKey
ALTER TABLE "ClinicPortfolioImage" ADD CONSTRAINT "ClinicPortfolioImage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "ClinicProfile"("tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
