# LibHDHomeRun Web — API + UI Stack

[![CI](https://github.com/lferrarotti74/LibHdHomerun-Web/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/lferrarotti74/LibHdHomerun-Web/actions/workflows/ci.yml)
[![Publish images](https://github.com/lferrarotti74/LibHdHomerun-Web/actions/workflows/publish.yml/badge.svg?branch=main)](https://github.com/lferrarotti74/LibHdHomerun-Web/actions/workflows/publish.yml)
[![Release](https://img.shields.io/github/v/release/lferrarotti74/LibHdHomerun-Web)](https://github.com/lferrarotti74/LibHdHomerun-Web/releases)
[![License](https://img.shields.io/github/license/lferrarotti74/LibHdHomerun-Web)](LICENSE)

[![API image pulls](https://img.shields.io/docker/pulls/lferrarotti74/hdhomerun-api?label=api%20pulls)](https://hub.docker.com/r/lferrarotti74/hdhomerun-api)
[![API image size](https://img.shields.io/docker/image-size/lferrarotti74/hdhomerun-api/latest?label=api%20image%20size)](https://hub.docker.com/r/lferrarotti74/hdhomerun-api)
[![Web image pulls](https://img.shields.io/docker/pulls/lferrarotti74/hdhomerun-web?label=web%20pulls)](https://hub.docker.com/r/lferrarotti74/hdhomerun-web)
[![Web image size](https://img.shields.io/docker/image-size/lferrarotti74/hdhomerun-web/latest?label=web%20image%20size)](https://hub.docker.com/r/lferrarotti74/hdhomerun-web)

<!-- SonarQube Badges -->
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=lferrarotti74_LibHdHomerun-Web&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=lferrarotti74_LibHdHomerun-Web)
[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=lferrarotti74_LibHdHomerun-Web&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=lferrarotti74_LibHdHomerun-Web)
[![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=lferrarotti74_LibHdHomerun-Web&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=lferrarotti74_LibHdHomerun-Web)
[![Reliability Rating](https://sonarcloud.io/api/project_badges/measure?project=lferrarotti74_LibHdHomerun-Web&metric=reliability_rating)](https://sonarcloud.io/summary/new_code?id=lferrarotti74_LibHdHomerun-Web)

A modular development stack that exposes SiliconDust HDHomeRun device controls over HTTP, SSE, and WebSocket, with a Next.js dashboard for monitoring and lineup scans.

## Services & Stack
- `api-service` — FastAPI on Python; wraps `libhdhomerun` via `hdhomerun_config`.
- `web-ui` — Next.js (App Router) dashboard.
- Orchestration — Docker Compose: `docker-compose.yml` builds from source; `docker-compose.local.yml` runs prebuilt, versioned images (used on the deploy host).

## Quick Start
- Settings (optional): `cp .env.example .env`, then adjust. The API is unprotected while `API_SERVICE_KEY` is empty; set it (`openssl rand -hex 32`) to require an `X-API-Key` header on every endpoint except `/health` and `/readiness`.
- Build from source and run: `docker compose up --build`
- Build versioned images locally: `make rebuild-local` (builds `lferrarotti74/hdhomerun-*:<VERSION>` then starts `docker-compose.local.yml`)
- API docs: `http://localhost:8000/docs`
- Web UI: `http://localhost:3000`
- Device page (example): `http://localhost:3000/device?ip=<device-ip>&scan=1`

## Project Structure
- `api-service/` — FastAPI app
  - `main.py` — routes (REST + SSE + WS)
  - `libhdhomerun_api.py` — CLI wrapper and parsers
  - `lineup_store.py` — saved channel lists
  - `Dockerfile`, `requirements.txt`, `requirements-dev.txt`
  - `tests/` — API and CLI wrapper tests
- `web-ui/` — Next.js app
  - `src/app/device/page.tsx` — device view
  - `src/app/device/ScanProgress.tsx` — lineup scan UI (SSE + polling)
  - `src/app/device/AutoRefresh.tsx`, `RestartButton.tsx`, `restart/route.ts` (restart, then lineup scan)
  - `src/app/api/` — proxy routes to the API
  - `src/lib/` — API access, same-origin check, scan logic, formatting
  - `test/` — tests for `src/lib/`
  - `Dockerfile`, `.gitignore`, `package.json`
- `docker-compose.yml` — build-from-source stack (ports `8000`, `3000`)
- `docker-compose.local.yml` — runs the prebuilt `hdhomerun-api` / `hdhomerun-web` images at `VERSION`
- `Makefile`, `Makefile.md` — build/run/cleanup targets and their guide
- `VERSION` — single source of the image version (shown in the UI footer)
- `RELEASING.md` — versioning, deploy and rollback workflow
- `API.md` — API reference
- `DOCKERHUB-api.md`, `DOCKERHUB-web.md` — Docker Hub overviews, published on changes to `main`
- `hdhome_run_service_architecture.md` — design notes
- `.dockerignore` — added to slim build contexts

## Communications
- REST (examples)
  - `GET /devices` — discover devices
  - `GET /tuner/status?device=&tuner=` — tuner status
  - `POST /tuner/channel?device=&tuner=&channel=` — tune channel
  - `GET /lineup/scan?device=` — raw lineup scan state
  - `GET /lineup/scan/parsed?device=` — parsed scan progress
  - `POST /lineup/scan/start?ip=&source=` — start full lineup scan via device HTTP
- SSE
  - `GET /events/sse?device=&tuner=&interval=` — periodic tuner status
  - `GET /lineup/scan/sse?ip=&interval=` — stream lineup scan progress (does not start a scan)
- WebSocket
  - `WS /ws/tuner` — send `{"device":"<id|ip>","tuner":0}`; receive status updates

## Web UI Behavior
- The device page takes `ip` to select the device. `scan=1` shows lineup scan progress; `scan=failed` reports that the scan did not start.
- The restart runs in the background: the page stays open, shows `Restarting device…`, pauses auto-refresh and then opens the scan progress.
- A running scan is shown even without `scan=1`, for example after a reload. The restart button is disabled during a restart or a scan.
- Only the restart action starts a lineup scan; opening `scan=1` just shows progress. It streams via SSE; robust polling fallback (`/lineup/scan/parsed`) keeps progress visible even if SSE is unavailable.
- The restart action first saves the channel list; the device page shows the channel count and the time of the saved list it was compared with and, when the list changed, a summary and a diff. The first visit also saves a list if there is none. The API keeps one list per device in `/data` (the `lineup-data` volume). Each save is logged by the API; a failed save before a restart is logged by the web UI.
- During scans, tuner live updates are paused and a banner is shown; they resume automatically after completion.
- The browser talks only to the web UI, which proxies REST and SSE calls to the API (`API_BASE_URL`) and adds the API key server-side.

## Environment & Compose
- Published host ports: `API_PORT` (default `8000`) and `WEB_PORT` (default `3000`).
- `api-service` env: `HDHOMERUN_BIN=/libhdhomerun/hdhomerun_config`, `LD_LIBRARY_PATH=/libhdhomerun`.
- `web-ui` env (runtime): `API_BASE_URL` (from `WEB_API_BASE`, default `http://hdhomerun-api:8000`) and `API_SERVICE_KEY`.
- `NEXT_REDIRECT_BASE` (optional): the public address of the web UI (e.g., `http://<host>:3000` or `https://domain`), accepted as an origin behind a reverse proxy that changes the host name. Compose passes it to the web-ui.
- No automatic hot reload: the web-ui runs `next start` (production build) and the API runs `uvicorn` without `--reload`. After code changes rebuild and restart (`make rebuild-local`, or `docker compose up --build`). The dev compose bind-mounts only `api-service/` (so `docker compose restart api-service` picks up API edits); the web-ui is not mounted because that would hide the `node_modules`/`.next` built into the image.

## Versioning & Deployment
- The image version lives in the `VERSION` file and is shown in the Web UI footer (`vX.Y.Z (<git hash>)`).
- Release: `make bump V=vX.Y.Z` on `dev`, pull request to `main`; images are published to Docker Hub and GHCR. On the host (compose file and `.env` only): set `TAG` in `.env`, then `docker compose pull && docker compose up -d`.
- Details, safeguards and rollback: see [RELEASING.md](RELEASING.md) and [Makefile.md](Makefile.md).

## Tests
- API: `pip install -r requirements-dev.txt && python -m pytest` in `api-service/`.
- Web: `npm test` in `web-ui/`.
- Details: [CONTRIBUTING.md](CONTRIBUTING.md#tests).

## Maintenance & Housekeeping
- `.dockerignore` added at repo root to exclude `node_modules`, build artifacts, caches, and logs from Docker build context.
- `web-ui/.gitignore` is from the Next.js template; harmless even if this directory isn’t a Git repo. Keep it for future `git init`, or remove if undesired.
- `/tuner/program` returns only the tuner's current program; use `/tuner/streaminfo` to list programs (see `API.md`).

## Notes
- CORS allows all origins (`allow_origins=["*"]`) for development.
- SSE may show browser `ERR_ABORTED` on certain hosts; polling ensures UI remains responsive.

## License

MIT, see [LICENSE](LICENSE). The API image also contains libhdhomerun (LGPL-2.1-or-later), see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Security: [SECURITY.md](SECURITY.md).
