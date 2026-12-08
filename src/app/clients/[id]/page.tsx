import { ClientFileView } from "@/components/client-file-view"

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ClientFileView id={id} />
}
