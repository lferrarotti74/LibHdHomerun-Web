import type { DiffLine, LineupChanges as Changes } from "@/lib/types";

const STYLES: Record<DiffLine["op"], string> = {
  "+": "bg-green-500/15 text-green-700",
  "-": "bg-red-500/15 text-red-700",
  " ": "opacity-70",
  gap: "opacity-40",
};

// The channel count and, when a scan changed the list, a summary and a diff
export default function LineupChanges({ changes }: Readonly<{ changes: Changes | null }>) {
  if (changes?.after === undefined) return null;
  const { added = [], removed = [], renamed = [], lines = [] } = changes;
  const changed = added.length + removed.length + renamed.length > 0;
  if (!changed) return <div className="mt-3 text-sm">Channels available: {changes.after}</div>;
  return (
    <div className="mt-3 text-sm">
      <div className="font-medium">Channels: {changes.before} → {changes.after}</div>
      <div>
        <span className="text-green-700">{added.length} added</span> ·{" "}
        <span className="text-red-700">{removed.length} missing</span> · {renamed.length} renamed
      </div>
      <div className="opacity-70">Compared with the list saved on {changes.saved_at?.slice(0, 16).replace("T", " ")} UTC</div>
      <details className="mt-2">
        <summary className="cursor-pointer">Show differences</summary>
        <pre className="mt-1 max-h-96 overflow-auto rounded border text-xs">
          {lines.map((line, i) => (
            <div key={`${i}-${line.number}`} className={`px-2 ${STYLES[line.op]}`}>
              {line.op === "gap" ? "⋯" : `${line.op} ${line.number.padStart(5)}  ${line.name}`}
            </div>
          ))}
        </pre>
      </details>
    </div>
  );
}
