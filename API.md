# API Reference

This document describes the FastAPI endpoints and streaming interfaces provided by `api-service`.

Base URL (dev): `http://localhost:8000`

## Devices
- `GET /health` → `{ "status": "ok" }`
- `GET /devices?ip=<optional>` → `{ devices: [{ device_id, ip, model, ... }] }`

## Tuner
- `GET /tuner/status?device=<id|ip>&tuner=<int>` → `{ ch, lock, ss, snq, seq, bps, pps }`
- `POST /tuner/channel?device=<id|ip>&tuner=<int>&channel=<str>` → `{ result: <string> }`
- `GET /tuner/channel?device=<id|ip>&tuner=<int>` → `{ channel: <string> }`
- `GET /tuner/channelmap?device=<id|ip>&tuner=<int>` → `{ channelmap: <string> }`
- `GET /tuner/debug?device=<id|ip>&tuner=<int>` → `{ debug: <string> }`
- `GET /tuner/filter?device=<id|ip>&tuner=<int>` → `{ filter: <string> }`
- `GET /tuner/lockkey?device=<id|ip>&tuner=<int>` → `{ lockkey: <string> }`
- `GET /tuner/plpinfo?device=<id|ip>&tuner=<int>` → `{ plpinfo: <string> }`
- `GET /tuner/target?device=<id|ip>&tuner=<int>` → `{ target: <string> }`
- `GET /tuner/vchannel?device=<id|ip>&tuner=<int>&vchannel=<optional>` → `{ vchannel: <string> }`
- `GET /tuner/streaminfo?device=<id|ip>&tuner=<int>` → `{ programs: [...], tsid, onid }`
- `GET /tuner/program?device=<id|ip>&tuner=<int>` → `{ program: <string> }` (current)
- `GET /tuner/program?device=<id|ip>&tuner=<int>&program=<int>` → `{ program: <string> }` (specific)

## Lineup
- `GET /lineup/network_id?device=<id|ip>` → `{ network_id: <string> }`
- `GET /lineup/scan?device=<id|ip>` → `{ scan: <string> }` (raw scan string)
- `GET /lineup/scan/parsed?device=<id|ip>` → `{ raw, state, progress, progress_percent, found }`
- `POST /lineup/scan/start?ip=<device-ip>&source=<Antenna|Cable|...>` → `{ ok, url, source, stdout, stderr, returncode }`

### SSE: Lineup Scan
- `GET /lineup/scan/sse?ip=<device-ip>&source=<Antenna|...>&interval=<float>`
  - Starts device lineup scan via HTTP
  - Streams events:
    - `started` → `{ ok, url, source, ... }`
    - `progress` → `{ raw, state, progress, progress_percent, found }`
    - `complete` → `{ raw, state, progress, progress_percent, found }`
    - `error` → `{ error }`

### SSE: Tuner Status
- `GET /events/sse?device=<id|ip>&tuner=<int>&interval=<float>`
  - Streams events:
    - `tuner_status` → `{ ch, lock, ss, snq, seq, bps, pps }`
    - `error` → `{ error }`

### WebSocket: Tuner Status
- `WS /ws/tuner`
  - Send: `{ device: <id|ip>, tuner: <int> }`
  - Receive: `{ event: "tuner_status", data: { ... } }` or `{ event: "error", data: <string> }`

## Error Handling
- Non-2xx responses return `{ error: <string> }` with appropriate HTTP status codes.
- Streaming endpoints send `error` events instead of terminating immediately when possible.

## CORS
- Development mode allows all origins. For production, restrict `allow_origins` as needed.