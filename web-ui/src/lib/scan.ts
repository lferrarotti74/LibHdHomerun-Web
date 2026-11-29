// Lineup scan logic, kept free of React and Next so that it can be tested on its own.

export type ScanDeps = {
  start: () => Promise<boolean>;
  state: () => Promise<string | null>;
  sleep: (ms: number) => Promise<void>;
};

// Starts a lineup scan and confirms that the device reports it as running. The device may
// not accept the request right after a restart, so it is sent again only while no scan is
// seen running.
export async function startScanOnce(deps: ScanDeps, { attempts = 3, checks = 3, delayMs = 2000 } = {}): Promise<boolean> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      await deps.start();
    } catch {
      // checked below: only the device state tells whether a scan is running
    }
    for (let check = 0; check < checks; check++) {
      await deps.sleep(delayMs);
      try {
        if ((await deps.state()) === "running") return true;
      } catch {
        // the device may be briefly unreachable
      }
    }
  }
  return false;
}

export type ScanOutcome = "waiting" | "running" | "done" | "failed" | "idle";

// "complete" or "failed" can be left over from an earlier scan: they only count as the
// result of this one after it was seen running.
export function scanOutcome(state: string | null | undefined, sawRunning: boolean): ScanOutcome {
  if (state === "running") return "running";
  if (state === "complete") return sawRunning ? "done" : "idle";
  if (state === "failed") return sawRunning ? "failed" : "idle";
  return "waiting";
}
