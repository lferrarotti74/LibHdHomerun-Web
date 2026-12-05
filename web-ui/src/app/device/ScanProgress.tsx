"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { setActivity } from "@/lib/activity";
import { scanOutcome, type ScanOutcome } from "@/lib/scan";

interface ParsedScan {
  raw?: string;
  state?: string | null;
  progress?: string | null;
  progress_percent?: number | null;
  found?: number | null;
}

function ScanMessage({ outcome, parsed }: Readonly<{ outcome: ScanOutcome; parsed: ParsedScan }>) {
  if (outcome === "done") return <div className="mt-2 text-green-600">Scan complete. Redirecting…</div>;
  if (outcome === "failed") return <div className="mt-2 text-red-600">Scan failed.</div>;
  if (outcome === "idle") {
    return <div className="mt-2 opacity-70">No scan is running. Last result: {parsed.state}, {parsed.found ?? "-"} channels.</div>;
  }
  if (outcome === "waiting") return <div className="mt-2 opacity-70">Waiting for scan status…</div>;
  return null;
}

// Shows the progress of a lineup scan. It never starts one: the restart action does that.
export default function ScanProgress({ ip, autoRedirect = true, active = false }: Readonly<{ ip: string; autoRedirect?: boolean; active?: boolean }>) {
  const [parsed, setParsed] = useState<ParsedScan>({});
  const [outcome, setOutcome] = useState<ScanOutcome>("waiting");
  const [error, setError] = useState<string | null>(null);
  const sawRunningRef = useRef<boolean>(false);

  const apply = useCallback((data: ParsedScan) => {
    if (data.state === "running") sawRunningRef.current = true;
    const next = scanOutcome(data.state, sawRunningRef.current);
    setParsed(data);
    setOutcome(next);
    setError(null);
    if (next !== "waiting") setActivity({ scanning: next === "running" });
    // A full load: the page may already be at this address
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (next === "done" && autoRedirect) window.location.assign(`/device?${new URLSearchParams({ ip })}`);
  }, [autoRedirect, ip]);

  // SSE subscription for live progress (may fail in some browsers/proxies)
  useEffect(() => {
    if (!active) return; // only while a scan is shown
    const es = new EventSource(`/api/lineup/scan/sse?${new URLSearchParams({ ip })}`);
    const onProgress = (ev: MessageEvent) => {
      try {
        apply(JSON.parse(ev.data || "{}") as ParsedScan);
      } catch {
        // ignore a malformed event: polling follows
      }
    };
    // the stream has ended: close it, or the browser reconnects forever
    const onComplete = (ev: MessageEvent) => {
      onProgress(ev);
      es.close();
    };
    es.addEventListener("progress", onProgress);
    es.addEventListener("complete", onComplete);
    es.onerror = () => setError("SSE connection error");
    es.onopen = () => setError(null);

    return () => {
      es.removeEventListener("progress", onProgress);
      es.removeEventListener("complete", onComplete);
      es.close();
    };
  }, [ip, active, apply]);

  // Always poll as a safety net while active
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const query = new URLSearchParams({ device: ip });
        const res = await fetch(`/api/lineup/scan/parsed?${query}`);
        if (!res.ok) return;
        const data = (await res.json()) as ParsedScan;
        if (!cancelled) apply(data || {});
      } catch {
        // try again on the next tick
      }
    };
    const id = setInterval(() => void poll(), 2000);
    void poll();
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [ip, active, apply]);

  const percent = Math.max(0, Math.min(100, parsed.progress_percent ?? 0));

  if (!active) {
    return null;
  }

  return (
    <div className="mt-3 text-sm">
      <div className="font-medium">Lineup Scan Progress</div>
      {error && outcome !== "done" && (
        <div className="text-red-600">{error}</div>
      )}
      {parsed.state && (
        <div className="opacity-80">State: {parsed.state} · Progress: {parsed.progress ?? `${percent}%`} · Found: {parsed.found ?? "-"}</div>
      )}
      <div className="mt-2 h-2 bg-gray-200 rounded">
        <div className="h-2 bg-foreground rounded" style={{ width: `${percent}%`, transition: "width 300ms ease" }} />
      </div>
      <ScanMessage outcome={outcome} parsed={parsed} />
    </div>
  );
}
