import Link from "next/link";
import RestartButton from "./RestartButton";
import AutoRefresh from "./AutoRefresh";
import ScanProgress from "./ScanProgress";
import LineupChanges from "./LineupChanges";
import { apiFetch } from "@/lib/api";
import { formatBitrate } from "@/lib/format";
import type { DiscoverResponse, LineupChanges as Changes, Program, ResolvedProgram, StreamInfo, SysInfo, TunerStatus, TunerTarget, TunerVchannel } from "@/lib/types";

// Called on the server only: talks to the API directly, never via the request's Host header.
async function fetchJson<T>(path: string, params: Record<string, string>): Promise<T | null> {
  try {
    const res = await apiFetch(path, params);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

function pctClass(val: number | string, active: boolean): string {
  if (!active) return "opacity-50";
  const num = typeof val === "number" ? val : Number.parseFloat(String(val));
  if (Number.isNaN(num)) return "opacity-70";
  if (num < 60) return "text-red-600";
  if (num < 80) return "text-yellow-600";
  return "text-green-600";
}

function formatMHz(freq: string | number): string {
  if (freq === "-" || freq == null) return "-";
  const raw = String(freq).trim().replace(/[a-zA-Z]/g, "");
  const num = Number.parseFloat(raw);
  if (Number.isNaN(num)) return String(freq);
  let mhz = num;
  if (num >= 100000) {
    // treat as Hz -> MHz
    mhz = num / 1_000_000;
  } else if (num >= 1000) {
    // treat as kHz -> MHz
    mhz = num / 1_000;
  }
  return `${mhz.toFixed(3)} MHz`;
}

function tunerStatusLabel(streaming: boolean, tuned: boolean): string {
  if (streaming) return "Streaming";
  return tuned ? "Tuned" : "Idle";
}

// The first few programs on the tuned channel, when the current one is unknown
function programList(programs: Program[]): string {
  if (programs.length === 0) return "-";
  return programs
    .slice(0, 4)
    .map((p) => (p.name ? `${p.program} ${p.name}` : `${p.program || p.raw}`))
    .join(", ");
}

export default async function DevicePage({ searchParams }: Readonly<{ searchParams: Promise<{ ip?: string; scan?: string }> }>) {
  const params = await searchParams;
  const ip = params?.ip;
  const scanFlag = params?.scan === "1";

  if (!ip) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6 lg:max-w-5xl lg:p-8 2xl:max-w-7xl">
        <h1 className="text-xl font-semibold mb-4">Device Overview</h1>
        <p className="mb-4">No IP provided. Please go back and enter a device IP.</p>
        <Link href="/" className="rounded border px-3 py-1">Back</Link>
      </div>
    );
  }

  // A running scan is shown even when the address does not ask for it, e.g. after a reload
  const scanState = await fetchJson<{ state?: string | null }>("/lineup/scan/parsed", { device: ip });
  const scanRunning = scanState?.state === "running";
  const scanView = scanFlag || scanRunning;

  const lineupChanges = scanView ? null : await fetchJson<Changes>("/lineup/changes", { ip });

  // Sys info: skip during scan to avoid transient device errors
  const [hwmodelRes, modelRes, versionRes] = scanView
    ? [null, null, null]
    : await Promise.all([
        fetchJson<SysInfo>("/sys/hwmodel", { device: ip }),
        fetchJson<SysInfo>("/sys/model", { device: ip }),
        fetchJson<SysInfo>("/sys/version", { device: ip }),
      ]);

  const hwmodel = hwmodelRes?.hwmodel || (scanView ? "-" : "unknown");
  const model = modelRes?.model || (scanView ? "-" : "unknown");
  const version = versionRes?.version || (scanView ? "-" : "unknown");

  // Discover: get TunerCount to drive dynamic tuner list (fallback: 2)
  const discoverRes = await fetchJson<DiscoverResponse>("/discover/json", { ip });
  const tunerCountRaw = discoverRes?.data?.TunerCount ?? 2;
  const tunerCount = Math.max(1, Number.parseInt(String(tunerCountRaw), 10) || 2);
  const discoverLink = `/api/discover/json?ip=${encodeURIComponent(ip)}`;

  // Use dynamic tuner indexes
  const tunerIndexes = Array.from({ length: tunerCount }, (_, i) => i);

  const tunerStatuses = scanView
    ? tunerIndexes.map(() => null)
    : await Promise.all(
        tunerIndexes.map((t) => fetchJson<TunerStatus>("/tuner/status", { device: ip!, tuner: String(t) }))
      );
  const tunerTargets = scanView
    ? tunerIndexes.map(() => null)
    : await Promise.all(
        tunerIndexes.map((t) => fetchJson<TunerTarget>("/tuner/target", { device: ip!, tuner: String(t) }))
      );
  const tunerVchannels = scanView
    ? tunerIndexes.map(() => null)
    : await Promise.all(
        tunerIndexes.map((t) => fetchJson<TunerVchannel>("/tuner/vchannel", { device: ip!, tuner: String(t) }))
      );
  const tunerStreaminfo = scanView
    ? tunerIndexes.map(() => null)
    : await Promise.all(
        tunerIndexes.map((t) => fetchJson<StreamInfo>("/tuner/streaminfo", { device: ip!, tuner: String(t) }))
      );
  const resolvedPrograms = scanView
    ? await Promise.all(tunerIndexes.map(() => Promise.resolve(null)))
    : await Promise.all(
        tunerIndexes.map((t, idx) => {
          const vchObj: TunerVchannel = tunerVchannels[idx] ?? {};
          const vchStr = String(vchObj?.vchannel ?? "");
          const isNumericVch = /^\d+$/.test(vchStr);
          if (!isNumericVch) return Promise.resolve(null);
          return fetchJson<ResolvedProgram>("/tuner/program/by_vchannel", { device: ip!, tuner: String(t), vchannel: vchStr });
        })
      );

  const streamingAny = !scanView && tunerTargets.some((x) => !!x?.target && x.target !== "none");

  return (
    <div className="flex-1 bg-background text-foreground">
      <div className="mx-auto w-full max-w-4xl p-4 sm:p-6 lg:max-w-5xl lg:p-8 2xl:max-w-7xl">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Device {ip}</h1>
            <p className="text-sm opacity-70">Model: {model} · HW: {hwmodel} · Version: {version}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-gray-200 text-xs px-2 py-0.5" title="Open discover.json (API proxy)">
              <a href={discoverLink} target="_blank" rel="noopener noreferrer">
                Detected {tunerCount} tuners
              </a>
            </span>
            <AutoRefresh intervalMs={streamingAny ? 2000 : 5000} paused={scanView} showToggle={true} />
            <Link href="/" className="rounded border px-3 py-1">Back</Link>
          </div>
        </header>

        <section className="rounded-md border p-4 mb-6">
          <h2 className="text-lg font-medium mb-2">Tuners</h2>
          {scanView && (
            <div className="mb-3 text-xs opacity-80">Tuner updates paused during lineup scan. Live stats will resume after completion.</div>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,30rem),1fr))] gap-4">
            {tunerIndexes.map((t, idx) => {
              const status: TunerStatus = tunerStatuses[idx] ?? {};
              const targetObj: TunerTarget = tunerTargets[idx] ?? {};
              const target = targetObj?.target || "";
              const locked = typeof status?.lock === "string" && status.lock !== "none";
              const bpsNum = Number.parseInt(String(status?.bps || 0), 10) || 0;
              const ppsNum = Number.parseInt(String(status?.pps || 0), 10) || 0;
              const streaming = !!target && target !== "none";
              const tuned = locked || bpsNum > 0 || ppsNum > 0;
              const statusLabel = tunerStatusLabel(streaming, tuned);
              const vchObj: TunerVchannel = tunerVchannels[idx] ?? {};
              const vch = vchObj?.vchannel || status?.ch || "-";
              const si: StreamInfo = tunerStreaminfo[idx] ?? {};
              const programs: Program[] = Array.isArray(si?.programs) ? si.programs : [];
              const activeProgram: ResolvedProgram = resolvedPrograms[idx] ?? {};
              const activeName = activeProgram?.name || null;
              const programDisplay = activeName || programList(programs);
              const chRaw = status?.ch || "-";
              const freqCandidate = typeof chRaw === "string" && chRaw.includes(":") ? chRaw.split(":")[1] : chRaw;
              const dvbLocked = typeof status?.lock === "string" && status.lock.startsWith("t8dvb");
              const freq = dvbLocked ? (freqCandidate || "-") : "-";
              const ss = status?.ss ?? "-";
              const snq = status?.snq ?? "-";
              const seq = status?.seq ?? "-";
              const lockVal = status?.lock || "-";
              return (
                <div key={t} className="rounded border p-3">
                  <div className="font-semibold mb-1">Tuner {t}</div>
                  <div className="text-sm opacity-80">Status: {statusLabel}</div>
                  <div className="text-sm">Virtual Channel: {vch}</div>
                  <div className="text-sm">Program: {programDisplay}</div>
                  <div className="text-xs opacity-70 mt-1">Lock: {lockVal}</div>
                  <div className="text-xs opacity-70">Frequency: {formatMHz(freq)}</div>
                  <div className="flex flex-wrap gap-x-4 text-xs opacity-70">
                    <span className="whitespace-nowrap">Signal Strength: <span className={pctClass(ss, locked)}>{ss}%</span></span>
                    <span className="whitespace-nowrap">Signal Quality: <span className={pctClass(snq, locked)}>{snq}%</span></span>
                    <span className="whitespace-nowrap">Symbol Quality: <span className={pctClass(seq, locked)}>{seq}%</span></span>
                  </div>
                  {tuned && (
                    <div className="text-xs opacity-70 mt-1">Rate: {formatBitrate(bpsNum)} · {ppsNum} pps</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-md border p-4">
          <h2 className="text-lg font-medium mb-2">Maintenance</h2>
          <RestartButton ip={ip!} scanRunning={scanRunning} />
          {params?.scan === "failed" && (
            <div className="mt-3 text-sm text-red-600">The lineup scan did not start. Use Restart device to try again.</div>
          )}
          <ScanProgress ip={ip!} autoRedirect={true} active={scanView} />
          <LineupChanges changes={lineupChanges} />
        </section>
      </div>
    </div>
  );
}