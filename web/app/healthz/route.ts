// Web health check for Railway. Lives outside /api because /api/* is proxied to the FastAPI service.
export function GET() {
  return Response.json({ status: "ok" });
}
