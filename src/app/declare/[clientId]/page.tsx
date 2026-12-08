import { Suspense } from "react"
import { DeclareView } from "@/components/declare-view"

export default function Page() {
  return (
    <Suspense>
      <DeclareView />
    </Suspense>
  )
}
