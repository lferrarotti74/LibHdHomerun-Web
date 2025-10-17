import Link from "next/link";
import RestartButton from "./RestartButton";
import AutoRefresh from "./AutoRefresh";
import ScanProgress from "./ScanProgress";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

async function fetchJson(path: string, params: Record<string, string>) {
  const url = new URL(`${API_BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString(), { cache: "no-store" });
  if (!res.ok) return null;
  return res.json();
}

function pctClass(val: number | string, active: boolean): string {
  if (!active) return "opacity-50";
  const num = typeof val === "number" ? val : parseFloat(String(val));
  if (isNaN(num)) return "opacity-70";
  if (num < 60) return "text-red-600";
  if (num < 80) return "text-yellow-600";
  return "text-green-600";
}

function formatMHz(freq: string | number): string {
  if (freq === "-" || freq == null) return "-";
  const raw = String(freq).trim().replace(/[a-zA-Z]/g, "");
  const num = parseFloat(raw);
  if (isNaN(num)) return String(freq);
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

export default async function DevicePage({ searchParams }: { searchParams: Promise<{ ip?: string; scan?: string }> }) {
  const params = await searchParams;
  const ip = params?.ip;
  const scanFlag = params?.scan === "1";

  if (!ip) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <h1 className="text-xl font-semibold mb-4">Device Overview</h1>
        <p className="mb-4">No IP provided. Please go back and enter a device IP.</p>
        <Link href="/" className="rounded border px-3 py-1">Back</Link>
      </div>
    );
  }

  const [hwmodelRes, modelRes, versionRes] = await Promise.all([
    fetchJson("/sys/hwmodel", { device: ip }),
    fetchJson("/sys/model", { device: ip }),
    fetchJson("/sys/version", { device: ip }),
  ]);

  const hwmodel = hwmodelRes?.hwmodel || "unknown";
  const model = modelRes?.model || "unknown";
  const version = versionRes?.version || "unknown";

  // Assume two tuners for overview; the exact count varies by model
  const tunerIndexes = [0, 1];
  const tunerStatuses = scanFlag
    ? tunerIndexes.map(() => null)
    : await Promise.all(
        tunerIndexes.map((t) => fetchJson("/tuner/status", { device: ip!, tuner: String(t) }))
      );
  const tunerTargets = scanFlag
    ? tunerIndexes.map(() => null)
    : await Promise.all(
        tunerIndexes.map((t) => fetchJson("/tuner/target", { device: ip!, tuner: String(t) }))
      );
  const tunerVchannels = scanFlag
    ? tunerIndexes.map(() => null)
    : await Promise.all(
        tunerIndexes.map((t) => fetchJson("/tuner/vchannel", { device: ip!, tuner: String(t) }))
      );
  const tunerStreaminfo = scanFlag
    ? tunerIndexes.map(() => null)
    : await Promise.all(
        tunerIndexes.map((t) => fetchJson("/tuner/streaminfo", { device: ip!, tuner: String(t) }))
      );
  const resolvedPrograms = scanFlag
    ? await Promise.all(tunerIndexes.map(() => Promise.resolve(null)))
    : await Promise.all(
        tunerIndexes.map((t, idx) => {
          const vchObj = (tunerVchannels[idx] || {}) as any;
          const vchRaw = vchObj?.vchannel;
          const vchStr = typeof vchRaw === "string" ? vchRaw : (vchRaw != null ? String(vchRaw) : "");
          const isNumericVch = /^\d+$/.test(vchStr);
          if (!isNumericVch) return Promise.resolve(null);
          return fetchJson("/tuner/program/by_vchannel", { device: ip!, tuner: String(t), vchannel: vchStr });
        })
      );

  const streamingAny = !scanFlag && tunerTargets.some((x) => !!x && (x as any)?.target && (x as any)?.target !== "none");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-4xl p-6">
        <header className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Device {ip}</h1>
            <p className="text-sm opacity-70">Model: {model} · HW: {hwmodel} · Version: {version}</p>
          </div>
          <div className="flex items-center gap-2">
            <AutoRefresh intervalMs={streamingAny ? 2000 : 5000} enabled={!scanFlag} showToggle={true} />
            <Link href="/" className="rounded border px-3 py-1">Back</Link>
          </div>
        </header>

        <section className="rounded-md border p-4 mb-6">
          <h2 className="text-lg font-medium mb-2">Tuners</h2>
          {scanFlag && (
            <div className="mb-3 text-xs opacity-80">Tuner updates paused during lineup scan. Live stats will resume after completion.</div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tunerIndexes.map((t, idx) => {
              const status = (tunerStatuses[idx] || {}) as any;
              const targetObj = (tunerTargets[idx] || {}) as any;
              const target = targetObj?.target || "";
              const locked = typeof status?.lock === "string" && status.lock !== "none";
              const bpsNum = parseInt(String(status?.bps || 0), 10) || 0;
              const ppsNum = parseInt(String(status?.pps || 0), 10) || 0;
              const streaming = !!target && target !== "none";
              const tuned = locked || bpsNum > 0 || ppsNum > 0;
              const statusLabel = streaming ? "Streaming" : tuned ? "Tuned" : "Idle";
              const vchObj = (tunerVchannels[idx] || {}) as any;
              const vch = vchObj?.vchannel || status?.ch || "-";
              const si = (tunerStreaminfo[idx] || {}) as any;
              const programs: any[] = Array.isArray(si?.programs) ? si.programs : [];
              const activeProgram = (resolvedPrograms[idx] || {}) as any;
              const activeName = activeProgram?.name || null;
              const programDisplay = activeName ? activeName : (programs.length > 0 ? programs.map((p) => (p.name ? `${p.program} ${p.name}` : `${p.program || p.raw}`)).slice(0, 4).join(", ") : "-");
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
                  <div className="text-xs opacity-70">Signal Strength: <span className={pctClass(ss, locked)}>{ss}%</span> · Signal Quality: <span className={pctClass(snq, locked)}>{snq}%</span> · Symbol Quality: <span className={pctClass(seq, locked)}>{seq}%</span></div>
                  {tuned && (
                    <div className="text-xs opacity-70 mt-1">Rate: {bpsNum} bps · {ppsNum} pps</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-md border p-4">
          <h2 className="text-lg font-medium mb-2">Maintenance</h2>
          <RestartButton ip={ip!} />
          <ScanProgress ip={ip!} source="Antenna" autoRedirect={true} active={scanFlag} />
        </section>
      </div>
    </div>
  );
}