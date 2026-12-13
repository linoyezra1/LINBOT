ALTER TABLE "ClinicAppointment" ADD COLUMN "depositPaymentMethod" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicAppointment" ADD COLUMN "balancePaymentMethod" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ClinicReceipt" ADD COLUMN "paymentMethod" TEXT NOT NULL DEFAULT '';
