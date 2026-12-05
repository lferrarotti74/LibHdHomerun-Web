# API Reference

Endpoints and streaming interfaces of `api-service` (FastAPI), plus the small
proxy routes exposed by `web-ui`. Interactive docs: `http://<host>:8000/docs`.

Base URL: `http://<host>:8000` (default port `API_PORT=8000`).

`device` accepts a device id, an IPv4 address or a hostname. `tuner` is the tuner index and
defaults to `0` when omitted.

Input is validated, and invalid values get `422`: `device` and `ip` allow only letters,
digits, `.` and `-`; `source` and `target` allow letters, digits, `_` and `-`. `interval`
is 0.5–60 seconds on the event streams. On `/sys/restart/wait`, `timeout` is 1–120 and
`interval` 0.5–10 seconds.

## Authentication

If the environment variable `API_SERVICE_KEY` is set on the API container, every
request must carry the key, either as `?api_key=<key>` or as the `X-API-Key`
header. Otherwise the API answers `401 {"error": "unauthorized"}` (WebSocket
handshake: closed with code `1008`). `/health` and `/readiness` never require a
key. If `API_SERVICE_KEY` is empty, authentication is disabled.

## Service

- `GET /health` → `{ "status": "ok" }` (liveness; used by the container healthcheck)
- `GET /readiness` → `{ ready, reason?, info?, ... }`; HTTP `200` when `ready`,
  `503` when the `hdhomerun_config` binary is missing or not executable.

## Devices & system

- `GET /devices?ip=<optional>` → `{ devices: [{ id, ip, ... }] }` (LAN discovery; with `ip` it queries that device directly. Discovery can be blocked by Docker networking, in that case pass the IP).
- `GET /discover/json?ip=<ip>` → device `discover.json` as returned by the device.
- `GET /sys/model?device=<d>` → `{ model }`
- `GET /sys/hwmodel?device=<d>` → `{ hwmodel }`
- `GET /sys/version?device=<d>` → `{ version }`
- `GET /sys/copyright?device=<d>` → `{ copyright }`
- `GET /sys/debug?device=<d>` → `{ debug }`
- `GET /sys/dvbc_modulation?device=<d>` → `{ dvbc_modulation }`
- `GET /sys/features?device=<d>` → device features (parsed)
- `POST /sys/restart?device=<d>&target=<self|...>` → `{ result }` (default `target=self`)
- `POST /sys/restart/wait?device=<d>&target=self&timeout=60&interval=2` → restarts, then polls until the device answers again; returns `{ ready, ... }` (`ready: true` once back).

## Tuner

- `GET /tuner/status?device=<d>&tuner=<n>` → `{ ch, lock, ss, snq, seq, bps, pps }`
- `GET /tuner/channel?device=<d>&tuner=<n>` → `{ channel }`
- `POST /tuner/channel?device=<d>&tuner=<n>&channel=<str>` → `{ result }`
- `GET /tuner/channelmap` → `{ channelmap }`
- `GET /tuner/debug` → `{ debug }`
- `GET /tuner/filter` → `{ filter }`
- `GET /tuner/lockkey` → `{ lockkey }`
- `GET /tuner/plpinfo` → `{ plpinfo }`
- `GET /tuner/target` → `{ target }`
- `GET /tuner/vchannel?...&vchannel=<optional>` → `{ vchannel }`
- `GET /tuner/streaminfo` → `{ programs: [...], tsid, onid }`
- `GET /tuner/program` → `{ program }` (current program)
- `GET /tuner/program/by_vchannel?device=<d>&tuner=<n>&vchannel=<int>` → `{ vchannel, name, ... }` (`name` is `null` when not found)

> **Note:** `/tuner/program` takes no program number and only returns the program
> currently selected on the tuner (a `get` on `/tunerN/program`). It cannot look up
> a program by number; to list the programs of a tuner use `/tuner/streaminfo`, and
> to resolve a virtual channel use `/tuner/program/by_vchannel`. (An earlier
> duplicate "by number" handler was unreachable and was removed in v0.1.3.)

## Lineup

- `GET /lineup/json?ip=<ip>` → lineup as returned by the device.
- `POST /lineup/snapshot?ip=<ip>` → saves the channel list, replacing the previous one: `{ saved_at, channels }`. `409` while a scan runs or when the list is empty.
- `GET /lineup/changes?ip=<ip>` → `{ available, saved_at, before, after, added, removed, renamed }` and `lines` (diff lines `{ op, number, name }`) compared with the saved list; `{ available: false, reason, after }` when there is none or the last scan did not complete. With no saved list, a completed lineup is saved.
- `GET /lineup/network_id?device=<d>` → `{ network_id }`
- `GET /lineup/scan?device=<d>` → `{ scan }` (raw scan string)
- `GET /lineup/scan/parsed?device=<d>` → `{ raw, state, progress, progress_percent, found }`
- `POST /lineup/scan/start?ip=<ip>&source=<Antenna|Cable|...>` → `{ ok, url, source, stdout, stderr, returncode }` (`source` defaults to `Antenna`)

## Streaming

### SSE: lineup scan
`GET /lineup/scan/sse?ip=<ip>&interval=<float>` (default `interval=2.0`)
reports the progress of a lineup scan. It never starts one: call `POST /lineup/scan/start` first. It streams:

- `progress` → `{ raw, state, progress, progress_percent, found }`
- `complete` → same shape, sent once when `state` is `complete` or `failed` (no scan running); the stream then ends
- `error` → `{ error }` (the stream stays open and retries after `interval`)

### SSE: tuner status
`GET /events/sse?device=<d>&tuner=<n>&interval=<float>` (default `interval=1.0`)

- `tuner_status` → `{ ch, lock, ss, snq, seq, bps, pps }`
- `error` → `{ error }`

### WebSocket: tuner status
`WS /ws/tuner` (key via `?api_key=` or `X-API-Key`)

- Send: `{ "device": "<id|ip>", "tuner": <int> }`
- Receive: `{ "event": "tuner_status", "data": { ... } }` or `{ "event": "error", "data": "<string>" }`

## Errors

- Handlers answer `500 { "error": "<message>" }` on failure; `401` for a bad/missing key; `422` for missing/invalid query parameters (FastAPI validation).
- The SSE endpoints report problems as `error` events rather than HTTP errors.

## CORS

All origins, methods and headers are allowed (`allow_origins=["*"]`). Restrict this in `main.py` if the API is exposed beyond a trusted LAN.

## Web UI routes

`web-ui` (port `WEB_PORT=3000`) serves the dashboard and a thin server-side proxy. The browser
talks only to the web UI; the API key stays on the server (sent as `X-API-Key`). The proxy has no
login of its own. It forwards the response unchanged; a missing required parameter returns `400`, an unreachable API `500 { error: "proxy error" }`.

Pages: `/` (devices, or manual IP entry), `/device?ip=<ip>[&scan=1]` (tuners, maintenance).
The footer on every page shows the deployed version (see [RELEASING.md](RELEASING.md)).

| Web route | Forwards to API |
|---|---|
| `GET /api/devices?ip=` | `/devices` |
| `GET /api/discover/json?ip=` | `/discover/json` |
| `GET /api/sys/{model,hwmodel,version}?device=` | `/sys/...` |
| `GET /api/tuner/{status,streaminfo,target,vchannel}?device=&tuner=` | `/tuner/...` |
| `GET /api/tuner/program/by_vchannel?device=&tuner=&vchannel=` | `/tuner/program/by_vchannel` |
| `GET /api/lineup/scan/parsed?device=` | `/lineup/scan/parsed` |
| `POST /api/lineup/scan/start?ip=&source=` | `/lineup/scan/start` |
| `GET /api/lineup/scan/sse?ip=` (SSE) | `/lineup/scan/sse` |

`POST /api/lineup/scan/start` and `POST /device/restart` refuse (`403`) requests whose
`Origin` is another site. Behind a reverse proxy that changes the host name, set
`NEXT_REDIRECT_BASE` to the public address. Requests without `Origin` (e.g. `curl`) are accepted.
| `POST /device/restart` (form field `ip`) | `/sys/restart/wait`, then `/lineup/scan/start` until the scan is seen running (up to 3 attempts), then redirects to `/device?ip=<ip>&scan=1`, or `&scan=failed` |

The redirect origin is built from `X-Forwarded-Proto` + `Host`, or from `NEXT_REDIRECT_BASE` when set.
