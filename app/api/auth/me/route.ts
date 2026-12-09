import { isAuthenticated, authEnabled } from "@/lib/auth";
export async function GET() {
  return Response.json({ ok: true, authenticated: await isAuthenticated(), authEnabled: authEnabled() });
}
