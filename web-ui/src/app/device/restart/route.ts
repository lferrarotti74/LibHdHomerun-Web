import { NextResponse } from "next/server";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://hdhomerun-api:8000";
const API_KEY = process.env.NEXT_PUBLIC_API_KEY || process.env.API_SERVICE_KEY || "";
const REDIRECT_BASE = process.env.NEXT_REDIRECT_BASE || "";

export async function POST(request: Request) {
  const formData = await request.formData();
  const ip = String(formData.get("ip") || "");
  if (!ip) return NextResponse.json({ error: "missing ip" }, { status: 400 });

  const url = new URL(`${API_BASE}/sys/restart/wait`);
  url.searchParams.set("device", ip);
  url.searchParams.set("target", "self");
  url.searchParams.set("timeout", "40");
  url.searchParams.set("interval", "2");
  if (API_KEY) url.searchParams.set("api_key", API_KEY);

  try {
    const res = await fetch(url.toString(), { method: "POST" });
    const data = await res.json();
    // If device is ready, trigger lineup scan start via device HTTP API
    if (res.ok && data?.ready) {
      const scanStartUrl = new URL(`${API_BASE}/lineup/scan/start`);
      scanStartUrl.searchParams.set("ip", ip);
      scanStartUrl.searchParams.set("source", "Antenna");
      if (API_KEY) scanStartUrl.searchParams.set("api_key", API_KEY);
      try {
        await fetch(scanStartUrl.toString(), { method: "POST" });
      } catch (e) {
        // Ignore scan start errors; user can still navigate
      }
    }
    const proto = request.headers.get("x-forwarded-proto") || "http";
    const host = request.headers.get("host") || "localhost:3000";
    const base = REDIRECT_BASE || `${proto}://${host}`;
    const redirectTarget = new URL(`/device?ip=${encodeURIComponent(ip)}&scan=1`, base);
    return NextResponse.redirect(redirectTarget);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}