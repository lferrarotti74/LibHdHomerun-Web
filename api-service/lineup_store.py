"""Keeps one saved channel list per device, to show what a lineup scan changed."""
import json
import os
import re
from pathlib import Path
from typing import Dict, List, Optional

DEVICE_ID_PATTERN = r"[0-9A-Fa-f]{8}"


def channel_map(lineup: List[Dict[str, object]]) -> Dict[str, str]:
    """Channel number to name, from the device's lineup.json."""
    return {str(c["GuideNumber"]): str(c.get("GuideName", "")) for c in lineup if c.get("GuideNumber")}


def _path(device_id: str) -> Path:
    # The id comes from the device and becomes part of a file name
    if not re.fullmatch(DEVICE_ID_PATTERN, device_id):
        raise ValueError("invalid device id")
    return Path(os.getenv("LINEUP_DIR", "/data")) / f"lineup-{device_id.upper()}.json"


def save(device_id: str, channels: Dict[str, str], saved_at: str) -> None:
    path = _path(device_id)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({"saved_at": saved_at, "channels": channels}), encoding="utf-8")
    temporary.replace(path)  # never leaves a half-written file


def load(device_id: str) -> Optional[Dict[str, object]]:
    try:
        return json.loads(_path(device_id).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


def _order(number: str):
    return [int(part) if part.isdigit() else 0 for part in number.split(".")]


def _all_lines(before: Dict[str, str], after: Dict[str, str]) -> List[Dict[str, str]]:
    lines = []
    for n in sorted(before.keys() | after.keys(), key=_order):
        if before.get(n) == after.get(n):
            lines.append({"op": " ", "number": n, "name": after[n]})
            continue
        if n in before:
            lines.append({"op": "-", "number": n, "name": before[n]})
        if n in after:
            lines.append({"op": "+", "number": n, "name": after[n]})
    return lines


def diff_lines(before: Dict[str, str], after: Dict[str, str], context: int = 2) -> List[Dict[str, str]]:
    """The two lists as diff lines: "-" old, "+" new, " " unchanged around a change, "gap" for skipped ones."""
    lines = _all_lines(before, after)
    changed = [i for i, line in enumerate(lines) if line["op"] != " "]
    if not changed:
        return []
    keep = {j for i in changed for j in range(i - context, i + context + 1)}
    result = []
    for i, line in enumerate(lines):
        if i in keep:
            result.append(line)
        elif not result or result[-1]["op"] != "gap":
            result.append({"op": "gap", "number": "", "name": ""})
    return result


def compare(before: Dict[str, str], after: Dict[str, str]) -> Dict[str, list]:
    def entries(numbers, names):
        return [{"number": n, "name": names[n]} for n in sorted(numbers, key=_order)]

    renamed = [n for n in before.keys() & after.keys() if before[n] != after[n]]
    return {
        "added": entries(after.keys() - before.keys(), after),
        "removed": entries(before.keys() - after.keys(), before),
        "renamed": [{"number": n, "from": before[n], "name": after[n]} for n in sorted(renamed, key=_order)],
    }
