import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { Device, DevicesResponse } from "@/lib/types";

// Discovery must run for each request, not once at build time.
export const dynamic = "force-dynamic";

async function fetchDevices(): Promise<Device[]> {
  try {
    const res = await apiFetch("/devices");
    if (!res.ok) return [];
    const data = (await res.json()) as DevicesResponse;
    return Array.isArray(data.devices) ? data.devices : [];
  } catch {
    return [];
  }
}

export default async function Home() {
  const devices = await fetchDevices();
  const hasDevices = devices.length > 0;

  return (
    <div className="flex-1 bg-background text-foreground">
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:max-w-5xl lg:p-8 2xl:max-w-7xl">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold">HDHomeRun Dashboard</h1>
          <p className="text-sm opacity-70">SSR frontend for your FastAPI service</p>
        </header>

        {!hasDevices && (
          <div className="rounded-md border p-4 mb-6">
            <h2 className="text-lg font-medium mb-2">No devices discovered</h2>
            <p className="mb-4 text-sm opacity-80">
              Discovery may be blocked by Docker networking. Enter a device IP to continue.
            </p>
            <form className="flex gap-2" action="/device" method="GET">
              <input
                type="text"
                name="ip"
                placeholder="e.g. 192.168.1.50"
                className="flex-1 rounded border px-3 py-2"
                required
              />
              <button type="submit" className="rounded bg-foreground text-background px-4 py-2">
                Connect
              </button>
            </form>
          </div>
        )}

        {hasDevices && (
          <div className="rounded-md border p-4">
            <h2 className="text-lg font-medium mb-2">Discovered Devices</h2>
            <ul className="space-y-2">
              {devices.map((d) => (
                <li key={`${d.id}-${d.ip}`} className="flex items-center justify-between">
                  <div>
                    <div className="font-mono text-sm">id: {d.id}</div>
                    <div className="font-mono text-sm">ip: {d.ip}</div>
                  </div>
                  <Link
                    href={`/device?ip=${encodeURIComponent(d.ip)}`}
                    className="rounded border px-3 py-1 hover:bg-[#f2f2f2]"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
