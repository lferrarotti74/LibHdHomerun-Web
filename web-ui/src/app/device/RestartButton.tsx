"use client";

import { useState } from "react";
import { setActivity } from "@/lib/activity";
import { requestRestart } from "@/lib/restart";
import { useActivity } from "./useActivity";

// Restarts the device without leaving the page, then opens the scan progress
export default function RestartButton({ ip, scanRunning = false }: Readonly<{ ip: string; scanRunning?: boolean }>) {
  const { restarting, scanning } = useActivity();
  const [error, setError] = useState<string | null>(null);
  const busy = restarting || (scanning ?? scanRunning);

  const restart = async () => {
    if (!confirm("Are you sure you want to restart this device?")) return;
    setError(null);
    setActivity({ restarting: true });
    const result = await requestRestart(ip, () =>
      fetch("/device/restart", { method: "POST", body: new URLSearchParams({ ip }) })
    );
    if ("next" in result) {
      // A full load, so that the page starts from a clean state
      window.location.assign(result.next);
      return;
    }
    setActivity({ restarting: false });
    setError(result.error);
  };

  return (
    <div>
      <button
        className="rounded bg-foreground text-background px-4 py-2 disabled:opacity-50"
        type="button"
        disabled={busy}
        onClick={() => void restart()}
      >
        Restart device
      </button>
      {restarting && (
        <output className="mt-3 block text-sm">
          Restarting device… The scan progress opens when it is back, which takes about a minute.
        </output>
      )}
      {error && <div className="mt-3 text-sm text-red-600">{error}</div>}
    </div>
  );
}
