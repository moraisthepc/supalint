// Public on purpose: used by the uptime monitor.
// supalint-ignore SUPA008
export function GET() {
  return Response.json({ ok: true });
}
