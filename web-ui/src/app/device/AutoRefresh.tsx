"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useActivity } from "./useActivity";

// Paused during a restart or a scan, whatever the toggle says
export default function AutoRefresh({ intervalMs = 2000, paused = false, showToggle = true }: Readonly<{ intervalMs?: number; paused?: boolean; showToggle?: boolean }>) {
  const router = useRouter();
  const [isEnabled, setIsEnabled] = useState<boolean>(true);
  const { restarting } = useActivity();
  const isPaused = paused || restarting;
  let label = isEnabled ? "Auto-refresh: On" : "Auto-refresh: Off";
  if (isPaused) label = "Auto-refresh: Paused";

  useEffect(() => {
    if (!isEnabled || isPaused) return;
    const id = setInterval(() => {
      router.refresh();
    }, intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs, isEnabled, isPaused]);

  if (!showToggle) return null;

  return (
    <div className="flex items-center gap-2 text-xs">
      <button
        type="button"
        className="rounded border px-2 py-1"
        onClick={() => setIsEnabled((v) => !v)}
        aria-pressed={isEnabled}
        disabled={isPaused}
      >
        {label}
      </button>
      <button
        type="button"
        className="rounded border px-2 py-1"
        onClick={() => router.refresh()}
      >
        Refresh now
      </button>
    </div>
  );
}