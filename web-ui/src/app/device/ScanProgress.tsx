"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Use browser-accessible base for client-side calls (SSE/polling)
const API_BASE = (() => {
  const env = process.env.NEXT_PUBLIC_API_BASE;
  if (typeof window !== "undefined" && window.location) {
    const external = `${window.location.protocol}//${window.location.hostname}:8000`;
    if (!env) return external;
    try {
      const u = new URL(env);
      if (u.hostname === "hdhomerun-api" || u.hostname === "localhost") return external;
    } catch {}
    return env;
  }
  return env || "http://localhost:8000";
})();
const API_KEY = process.env.NEXT_PUBLIC_API_KEY || "";

interface ParsedScan {
  raw?: string;
  state?: string | null;
  progress?: string | null;
  progress_percent?: number | null;
  found?: number | null;
}

export default function ScanProgress({ ip, source = "Antenna", autoRedirect = true, active = false }: { ip: string; source?: string; autoRedirect?: boolean; active?: boolean }) {
  const router = useRouter();
  const [started, setStarted] = useState<boolean>(false);
  const [parsed, setParsed] = useState<ParsedScan>({});
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const startAttemptedRef = useRef<boolean>(false);

  const url = useMemo(() => {
    const u = new URL(`${API_BASE}/lineup/scan/sse`);
    u.searchParams.set("ip", ip);
    u.searchParams.set("source", source || "Antenna");
    u.searchParams.set("interval", "2.0");
    if (API_KEY) u.searchParams.set("api_key", API_KEY);
    return u.toString();
  }, [ip, source]);

  // Try to auto-start scan once when active
  useEffect(() => {
    if (!active) return;
    if (startAttemptedRef.current) return;
    startAttemptedRef.current = true;
    (async () => {
      try {
        const u = new URL(`${API_BASE}/lineup/scan/start`);
        u.searchParams.set("ip", ip);
        u.searchParams.set("source", source || "Antenna");
        if (API_KEY) u.searchParams.set("api_key", API_KEY);
        await fetch(u.toString(), { method: "POST" });
      } catch {}
    })();
  }, [active, ip, source]);

  // SSE subscription for live progress (may fail in some browsers/proxies)
  useEffect(() => {
    if (!active) return; // gate until restart route sets scan=1
    const es = new EventSource(url);
    esRef.current = es;

    const onStarted = (ev: MessageEvent) => {
      setStarted(true);
      setError(null);
    };
    const onProgress = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data || "{}") as ParsedScan;
        setParsed(data || {});
        setStarted(true);
        setError(null);
      } catch (e) {
        // keep raw for debugging
      }
    };
    const onComplete = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data || "{}") as ParsedScan;
        setParsed(data || {});
      } catch {}
      if (autoRedirect) {
        router.push("/");
      }
    };
    const onErrorEvent = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data || "{}") as { error?: string };
        setError(data?.error ? `SSE error: ${data.error}` : "SSE connection error");
      } catch {
        setError("SSE connection error");
      }
    };
    const onError = (_ev: Event) => {
      // Keep SSE alive; do not spam the UI if it reconnects
      setError("SSE connection error");
    };

    es.addEventListener("started", onStarted as EventListener);
    es.addEventListener("progress", onProgress as EventListener);
    es.addEventListener("complete", onComplete as EventListener);
    es.addEventListener("error", onErrorEvent as EventListener);
    es.onerror = onError;
    es.onopen = () => {
      setError(null);
    };

    return () => {
      es.removeEventListener("started", onStarted as EventListener);
      es.removeEventListener("progress", onProgress as EventListener);
      es.removeEventListener("complete", onComplete as EventListener);
      es.removeEventListener("error", onErrorEvent as EventListener);
      es.onerror = null;
      es.close();
      esRef.current = null;
    };
  }, [url, router, autoRedirect, active]);

  // Always poll as a safety net while active
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const u = new URL(`${API_BASE}/lineup/scan/parsed`);
        u.searchParams.set("device", ip);
        if (API_KEY) u.searchParams.set("api_key", API_KEY);
        const res = await fetch(u.toString());
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setParsed(data || {});
        if (data?.state) setStarted(true);
        if (data?.state) setError(null);
        if (data?.state === "complete" && autoRedirect) {
          router.push("/");
        }
      } catch {}
    };
    const id = setInterval(poll, 2000);
    poll();
    return () => clearInterval(id);
  }, [ip, active, router, autoRedirect]);

  const percent = Math.max(0, Math.min(100, parsed.progress_percent ?? 0));
  const running = (parsed.state === "running") || (!parsed.state && started);

  if (!active) {
    return null;
  }

  return (
    <div className="mt-3 text-sm">
      <div className="font-medium">Lineup Scan Progress</div>
      {!running && !parsed.state && !error && (
        <div className="opacity-70">Waiting to start…</div>
      )}
      {error && (
        <div className="text-red-600">{error}</div>
      )}
      {parsed.state && (
        <div className="opacity-80">State: {parsed.state} · Progress: {parsed.progress ?? `${percent}%`} · Found: {parsed.found ?? "-"}</div>
      )}
      <div className="mt-2 h-2 bg-gray-200 rounded">
        <div className="h-2 bg-foreground rounded" style={{ width: `${percent}%`, transition: "width 300ms ease" }} />
      </div>
      {parsed.state === "complete" && (
        <div className="mt-2 text-green-600">Scan complete. Redirecting…</div>
      )}
    </div>
  );
}