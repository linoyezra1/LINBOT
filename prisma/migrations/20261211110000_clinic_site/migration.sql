-- AlterTable
ALTER TABLE "ClinicProfile" ADD COLUMN "siteSlug" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicProfile" ADD COLUMN "phone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicProfile" ADD COLUMN "instagramUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicProfile" ADD COLUMN "tiktokUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicProfile" ADD COLUMN "coverUrl" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicProfile" ADD COLUMN "logoUrl" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "ClinicProfile_siteSlug_idx" ON "ClinicProfile"("siteSlug");
