import { Suspense } from "react"
import { PayView } from "@/components/pay-view"

export default function Page() {
  return (
    <Suspense>
      <PayView />
    </Suspense>
  )
}
