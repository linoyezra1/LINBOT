ALTER TABLE "ClinicAppointment" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'desk';
UPDATE "ClinicAppointment" SET "source" = 'whatsapp' WHERE "id" ~ '^a-[0-9a-f]{8}$';
