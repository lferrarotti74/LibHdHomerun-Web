import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { saveLineup } from "@/lib/lineup";
import { crossOriginResponse, isSameOrigin } from "@/lib/same-origin";
import { startScanOnce } from "@/lib/scan";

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

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return crossOriginResponse();
  const formData = await request.formData();
  const ipField = formData.get("ip");
  const ip = typeof ipField === "string" ? ipField : "";
  if (!ip) return NextResponse.json({ error: "missing ip" }, { status: 400 });

  await saveLineup(() => apiFetch("/lineup/snapshot", { ip }, { method: "POST" }));

  try {
    const res = await apiFetch("/sys/restart/wait", { device: ip, target: "self", timeout: "40", interval: "2" }, { method: "POST" });
    const data = await res.json();
    const ready = res.ok && !!data?.ready;
    // Once the device is back, start the lineup scan
    const scanning = ready && (await scanAfterRestart(ip));
    return NextResponse.json({ ready, scanning });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
