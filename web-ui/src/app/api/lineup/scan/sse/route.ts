import { NextRequest } from "next/server";
import { apiFetch } from "@/lib/api";

export const dynamic = "force-dynamic";

// Streams the API's server-sent events to the browser without buffering.
export async function GET(req: NextRequest) {
  const ip = req.nextUrl.searchParams.get("ip");
  if (!ip) return Response.json({ error: "ip query param required" }, { status: 400 });
  const source = req.nextUrl.searchParams.get("source") || "Antenna";
  try {
    // req.signal closes the upstream stream when the browser disconnects
    const res = await apiFetch("/lineup/scan/sse", { ip, source, interval: "2.0" }, { signal: req.signal });
    if (!res.ok || !res.body) return Response.json({ error: "upstream error" }, { status: res.status || 502 });
    return new Response(res.body, {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
      },
    });
  } catch {
    return Response.json({ error: "proxy error" }, { status: 500 });
  }
}
