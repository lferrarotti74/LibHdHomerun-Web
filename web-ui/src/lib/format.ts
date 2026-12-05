// A bit rate as reported by the device, in the largest fitting unit
export function formatBitrate(bps: number): string {
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(1)} kbps`;
  return `${bps} bps`;
}

// An ISO timestamp in UTC, to the minute
export function formatSavedAt(iso: string): string {
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}
