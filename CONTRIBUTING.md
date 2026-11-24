# Contributing Guide

Thanks for your interest in contributing! This project exposes HDHomeRun device controls via a FastAPI service and a Next.js UI, packaged for local development with Docker Compose.

## Getting Started

- Prereqs: Docker, Docker Compose, Node 20, Python 3.10+, curl.
- Dev up:
  - `docker compose up --build`
  - API docs at `http://localhost:8000/docs`
  - Web UI at `http://localhost:3000`
  - Optional: set `NEXT_REDIRECT_BASE` to ensure server-side redirects use your host/proto.

## Code Layout

- `api-service/` — FastAPI app, `libhdhomerun_api.py` wrapper, `main.py` routes.
- `web-ui/` — Next.js app under `src/app/`.
- `docker-compose.yml` — dev orchestration.

## Development Workflow

- Hot reload is enabled for both services via bind mounts.
- Backend edits apply immediately; review `api-service` container logs for errors.
- Frontend changes recompile automatically; check `web-ui` container logs.
- Client-side SSE/polling resolve API base to `http://<browser-host>:8000` when `NEXT_PUBLIC_API_BASE` points to internal DNS; this avoids cross-network reachability issues.

## Building Images Locally

- Build `api-service` only: `docker compose build api-service`
- Build `web-ui` only: `docker compose build web-ui`
- Build both: `docker compose build`

### Single-arch local builds

- Default builds use your host architecture (e.g., `linux/amd64` or `linux/arm64`).
- To force a specific arch locally, use `docker buildx`:
  ```bash
  docker buildx create --use --name hdhomerun-builder || true
  docker buildx build --platform linux/amd64 -t yourrepo/hdhomerun-api:dev -f api-service/Dockerfile .
  docker buildx build --platform linux/arm64 -t yourrepo/hdhomerun-api:dev-arm -f api-service/Dockerfile .
  ```

### Multi-arch builds (local or CI)

- The base image `lferrarotti74/libhdhomerun-docker:latest` currently supports `linux/amd64` and `linux/arm64`.
- Use `buildx` with `--platform linux/amd64,linux/arm64` to build multi-arch manifests:
  ```bash
  docker buildx build \
    --platform linux/amd64,linux/arm64 \
    -t yourrepo/hdhomerun-api:latest \
    -f api-service/Dockerfile \
    --push .
  ```

## Pushing to Docker Hub

1. Login: `docker login`
2. Build and push multi-arch (API as example):
   ```bash
   docker buildx build \
     --platform linux/amd64,linux/arm64 \
     -t yourrepo/hdhomerun-api:latest \
     -f api-service/Dockerfile \
     --push .
   ```
3. Repeat for `web-ui` if you want separate images.

## Versioning and Tags

- The version is defined only in the `VERSION` file; bump it with `make bump V=vX.Y.Z`. Never set `TAG` in `.env`.
- Tag images per service and version, e.g. `yourrepo/hdhomerun-api:v0.1.2`. Version tags are immutable (builds refuse to overwrite them).
- Release/deploy steps and rollback: see [RELEASING.md](RELEASING.md).
- Keep `latest` for stable releases; use pre-release tags for testing (e.g., `-rc`).

## Tests (optional)

- If you add tests, document how to run them (e.g., `pytest` for API, `vitest` for UI).

## Pull Requests

- Include a clear description and screenshots for UI changes.
- Keep diffs minimal and focused.
- Reference related issues.

## Releasing

- Update `README.md` and `API.md` if endpoints or behaviors change.
- Build and push multi-arch images via CI (see `.github/workflows/docker.yml`).