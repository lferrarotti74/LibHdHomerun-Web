import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { crossOriginResponse, isSameOrigin } from "@/lib/same-origin";
import { startScanOnce } from "@/lib/scan";

const REDIRECT_BASE = process.env.NEXT_REDIRECT_BASE || "";

// The only place that starts a lineup scan from the dashboard
function scanAfterRestart(ip: string): Promise<boolean> {
  return startScanOnce({
    start: async () => {
      const res = await apiFetch("/lineup/scan/start", { ip, source: "Antenna" }, { method: "POST" });
      return res.ok && !!(await res.json())?.ok;
    },
    state: async () => {
      const res = await apiFetch("/lineup/scan/parsed", { device: ip });
      return res.ok ? ((await res.json())?.state ?? null) : null;
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });
}

// Save the channel list to compare with after the scan. A failure is logged and must not block the restart.
async function saveLineup(ip: string): Promise<void> {
  const failed = "Could not save the channel list before the restart:";
  try {
    const res = await apiFetch("/lineup/snapshot", { ip }, { method: "POST" });
    if (!res.ok) console.error(failed, `API status ${res.status}`);
  } catch (e) {
    console.error(failed, String(e));
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return crossOriginResponse();
  const formData = await request.formData();
  const ipField = formData.get("ip");
  const ip = typeof ipField === "string" ? ipField : "";
  if (!ip) return NextResponse.json({ error: "missing ip" }, { status: 400 });

  await saveLineup(ip);

  try {
    const res = await apiFetch("/sys/restart/wait", { device: ip, target: "self", timeout: "40", interval: "2" }, { method: "POST" });
    const data = await res.json();
    // Once the device is back, start the lineup scan
    const scanning = res.ok && !!data?.ready && (await scanAfterRestart(ip));
    const proto = request.headers.get("x-forwarded-proto") || "http";
    const host = request.headers.get("host") || "localhost:3000";
    const base = REDIRECT_BASE || `${proto}://${host}`;
    const redirectTarget = new URL(`/device?ip=${encodeURIComponent(ip)}&scan=${scanning ? "1" : "failed"}`, base);
    return NextResponse.redirect(redirectTarget);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}