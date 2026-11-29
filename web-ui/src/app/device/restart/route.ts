import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { crossOriginResponse, isSameOrigin } from "@/lib/same-origin";

const REDIRECT_BASE = process.env.NEXT_REDIRECT_BASE || "";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return crossOriginResponse();
  const formData = await request.formData();
  const ipField = formData.get("ip");
  const ip = typeof ipField === "string" ? ipField : "";
  if (!ip) return NextResponse.json({ error: "missing ip" }, { status: 400 });

  try {
    const res = await apiFetch("/sys/restart/wait", { device: ip, target: "self", timeout: "40", interval: "2" }, { method: "POST" });
    const data = await res.json();
    // If device is ready, trigger lineup scan start via device HTTP API
    if (res.ok && data?.ready) {
      try {
        await apiFetch("/lineup/scan/start", { ip, source: "Antenna" }, { method: "POST" });
      } catch {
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