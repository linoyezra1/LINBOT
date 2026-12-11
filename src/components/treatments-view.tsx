"use client"

import Link from "next/link"
import { PageBody, PageHeader } from "@/components/app-shell"
import { Button, buttonVariants } from "@/components/ui/button"
import { formatMoney } from "@/lib/format"
import { useApp } from "@/lib/store"

export function TreatmentsView() {
  const { data, deleteTreatment } = useApp()

  return (
    <>
      <PageHeader
        title="טיפולים ומחירון"
        subtitle="לכל טיפול דף הגדרות משלו"
        action={
          <Link href="/treatments/new" className={buttonVariants()}>
            טיפול חדש
          </Link>
        }
      />
      <PageBody>
        <div className="space-y-2">
          {data.treatments.map((treatment) => (
            <article key={treatment.id} className="flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{treatment.name}</p>
                <p className="text-xs text-muted-foreground">
                  חוזרת {formatMoney(treatment.price)} / {treatment.durationMin} דק׳ · חדשה {formatMoney(treatment.newClientPrice)} / {treatment.newClientDurationMin} דק׳ · התארגנות {treatment.bufferMin} דק׳
                  {treatment.active ? "" : " · לא פעיל"}
                </p>
                <p className="text-xs text-muted-foreground">
                  מקדמה {formatMoney(treatment.depositAmount)} · אי הגעה {formatMoney(treatment.noShowFee)} · ביטול חופשי מ-{treatment.cancellationWindowHours} שעות
                </p>
              </div>
              <Link href={`/treatments/${treatment.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                עריכה
              </Link>
              <Button type="button" size="sm" variant="ghost" onClick={() => deleteTreatment(treatment.id)}>
                מחיקה
              </Button>
            </article>
          ))}
        </div>
      </PageBody>
    </>
  )
}
