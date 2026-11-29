# HDHomeRun Web — Architecture

Web service and dashboard around **libhdhomerun**
([Silicondust/libhdhomerun](https://github.com/Silicondust/libhdhomerun)):
discover HDHomeRun devices on the LAN, read tuner status, send commands, run
lineup scans and watch live status.

Status: implemented and deployed as two containers. (Earlier revisions of this
file described a three-container design with a separate `libhdhomerun-service`
and a stream proxy; that was a proposal and is not what was built. See
"Not implemented" at the end.)

## Components

```
Browser
  |  HTTP and SSE: pages, /api/* proxy, /device/restart
  v
+------------------------+   server-side REST (+API key)  v
|   web-ui  (:3000)      | -----------------------> +------------------------+
|   Next.js, App Router  |                          |  api-service (:8000)   |
|   SSR pages + proxy    |                          |  FastAPI + uvicorn     |
+------------------------+                          |  hdhomerun_config CLI  |
                                                    +-----------+------------+
                                                                |  UDP/TCP (HDHomeRun protocol, device HTTP)
                                                                v
                                                       HDHomeRun devices on the LAN
```

| Container | Image | Role |
|---|---|---|
| `hdhomerun-api` | `hdhomerun-api:<VERSION>` | FastAPI app. Built on `lferrarotti74/libhdhomerun-docker` (Ubuntu + compiled libhdhomerun). Wraps the `hdhomerun_config` binary (`api-service/libhdhomerun_api.py`) and the devices' HTTP endpoints; exposes REST, SSE and WebSocket. Runs as uid 1001, all capabilities dropped. |
| `hdhomerun-web` | `hdhomerun-web:<VERSION>` | Next.js dashboard (`next start`, production build). Renders pages server-side, proxies a subset of calls (`/api/*`, `/device/restart`) adding the API key, shows the version in the footer. Runs as `nextjs`. |

There is no separate library container: the compiled library and CLI live in the
`api-service` image.

## Data flows

- **Page load (SSR):** browser → `web-ui` → (server-side, internal network) `api-service` → CLI/device HTTP → device. The server reads `API_BASE_URL` at runtime (set from `WEB_API_BASE`, default `http://hdhomerun-api:8000`).
- **Live status and scans:** the page refreshes server-side; lineup scan progress reaches the browser through the `web-ui` proxy (`/api/lineup/scan/sse`, with polling as a fallback). The browser never calls the API directly.
- **Restart + rescan:** `POST /device/restart` → `api-service` `/sys/restart/wait` (restart and wait until ready) → `/lineup/scan/start` → redirect to `/device?ip=<ip>&scan=1`.
- **Device I/O:** the API shells out to `hdhomerun_config` for tuner/sys commands and calls the device's HTTP API (`discover.json`, `lineup.json`, lineup scan) for the rest. Discovery needs LAN reachability from the container; where Docker networking blocks it, the UI asks for the device IP.

Endpoint details: [API.md](API.md).

## Security model

- Optional shared secret `API_SERVICE_KEY`: enforced by the API (`?api_key=` or `X-API-Key`), injected by the `web-ui` proxy. `/health` and `/readiness` are open.
- The key stays server-side. The web UI itself has no login and CORS on the API is open (`*`): use on a trusted LAN only (see [SECURITY.md](SECURITY.md)).
- Containers run unprivileged (`no-new-privileges`, `cap_drop: ALL` on the API).

## Build, run and release

- `docker-compose.yml`: builds both services from source (dev/try-out; mounts only `api-service/`).
- `docker-compose.local.yml`: runs the prebuilt `hdhomerun-api` / `hdhomerun-web` images at the version in `VERSION`; this is what the deploy host runs. The web container starts only after the API is healthy.
- Images are built with the Makefile (`make build-all`, `make up-local`, `make rebuild-local`); see [Makefile.md](Makefile.md).
- Versioning (`VERSION` file, immutable tags), the git-over-SSH deploy flow and rollback: [RELEASING.md](RELEASING.md).
- Configuration lives in `.env` per host (see `.env.example`): `API_PORT`, `WEB_PORT`, `WEB_API_BASE`, `API_SERVICE_KEY`, `NEXT_REDIRECT_BASE`.

## Repository layout

```
api-service/   FastAPI app (main.py), CLI wrapper (libhdhomerun_api.py), Dockerfile
web-ui/        Next.js app (src/app: pages, /api proxy routes, device view), Dockerfile
docker-compose.yml, docker-compose.local.yml, Makefile, VERSION
API.md, Makefile.md, RELEASING.md, CONTRIBUTING.md
```

## Not implemented (ideas)

- **Stream proxy:** converting the device MPEG-TS stream to HLS/DASH (ffmpeg/gstreamer) for in-browser playback. The UI only shows tuner status and the stream target today.
- **Real authentication, caching or a database** for multi-user or internet-facing use.
- **Multi-arch images / registry publishing:** the base image supports amd64 and arm64; images are currently built on the deploy host. A CI workflow exists in `.github/workflows/docker.yml` but is inactive without a GitHub repository.
