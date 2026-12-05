// Shapes of the api-service responses used by the web UI.
export interface Device { id: string; ip: string }
export interface DevicesResponse { devices?: Device[] }
export interface SysInfo { hwmodel?: string; model?: string; version?: string }
export interface DiscoverResponse { data?: { TunerCount?: number | string } }
export interface TunerStatus {
  ch?: string; lock?: string;
  ss?: string; snq?: string; seq?: string;
  bps?: string; pps?: string;
}
export interface TunerTarget { target?: string }
export interface TunerVchannel { vchannel?: string | number }
export interface Program { program?: number; name?: string | null; raw?: string }
export interface StreamInfo { programs?: Program[] }
export interface ResolvedProgram { name?: string | null }
export interface DiffLine { op: "+" | "-" | " " | "gap"; number: string; name: string }
export interface LineupChanges {
  available?: boolean; saved_at?: string; before?: number; after?: number;
  added?: unknown[]; removed?: unknown[]; renamed?: unknown[];
  lines?: DiffLine[];
}
