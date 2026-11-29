"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function AutoRefresh({ intervalMs = 2000, enabled = true, showToggle = true }: Readonly<{ intervalMs?: number; enabled?: boolean; showToggle?: boolean }>) {
  const router = useRouter();
  const [isEnabled, setIsEnabled] = useState<boolean>(enabled);

  useEffect(() => {
    if (!isEnabled) return;
    const id = setInterval(() => {
      router.refresh();
    }, intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs, isEnabled]);

  if (!showToggle) return null;

  return (
    <div className="flex items-center gap-2 text-xs">
      <button
        type="button"
        className="rounded border px-2 py-1"
        onClick={() => setIsEnabled((v) => !v)}
        aria-pressed={isEnabled}
      >
        {isEnabled ? "Auto-refresh: On" : "Auto-refresh: Off"}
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