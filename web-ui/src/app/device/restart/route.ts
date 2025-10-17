import { NextResponse } from "next/server";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export async function POST(request: Request) {
  const formData = await request.formData();
  const ip = String(formData.get("ip") || "");
  if (!ip) return NextResponse.json({ error: "missing ip" }, { status: 400 });

  const url = new URL(`${API_BASE}/sys/restart/wait`);
  url.searchParams.set("device", ip);
  url.searchParams.set("target", "self");
  url.searchParams.set("timeout", "40");
  url.searchParams.set("interval", "2");

  try {
    const res = await fetch(url.toString(), { method: "POST" });
    const data = await res.json();
    // If device is ready, trigger lineup scan start via device HTTP API
    if (res.ok && data?.ready) {
      const scanStartUrl = new URL(`${API_BASE}/lineup/scan/start`);
      scanStartUrl.searchParams.set("ip", ip);
      scanStartUrl.searchParams.set("source", "Antenna");
      try {
        await fetch(scanStartUrl.toString(), { method: "POST" });
      } catch (e) {
        // Ignore scan start errors; user can still navigate
      }
    }
    // Redirect back to device page with scan flag to activate UI progress
    const redirectTarget = new URL(`/device?ip=${encodeURIComponent(ip)}&scan=1`, request.url);
    return NextResponse.redirect(redirectTarget);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}