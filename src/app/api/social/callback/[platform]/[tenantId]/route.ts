export const runtime = "nodejs"

export async function GET(request: Request, context: { params: Promise<{ platform: string; tenantId: string }> }) {
  const { platform, tenantId } = await context.params
  const url = new URL(request.url)
  const next = new URL("/settings", url.origin)
  next.searchParams.set("connected", platform)
  next.searchParams.set("tenant", tenantId)
  return Response.redirect(next, 302)
}
