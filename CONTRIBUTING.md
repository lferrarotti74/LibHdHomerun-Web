# Contributing Guide

Thanks for your interest in contributing! This project exposes HDHomeRun device controls via a FastAPI service and a Next.js UI, packaged with Docker Compose and built/deployed through the Makefile.

## Getting Started

- Prereqs: Docker, Docker Compose, make, Node 26, Python 3.10+, curl.
- Run from source: `docker compose up --build`
- Build and run versioned images locally: `make rebuild-local` (compose-only hosts: see [RELEASING.md](RELEASING.md))
  - API docs at `http://localhost:8000/docs`
  - Web UI at `http://localhost:3000`
  - Optional: set `NEXT_REDIRECT_BASE` to your public address if a reverse proxy changes the host name.

## Code Layout

- `api-service/` — FastAPI app, `libhdhomerun_api.py` wrapper, `main.py` routes.
- `web-ui/` — Next.js app under `src/app/`.
- `docker-compose.yml` — build-from-source stack; `docker-compose.local.yml` — prebuilt versioned images.
- `Makefile` (see `Makefile.md`), `VERSION`, `RELEASING.md` — build, versioning and deploy.

## Development Workflow

- There is no automatic hot reload: the web-ui runs `next start` (production) and the API runs `uvicorn` without `--reload`. After editing, rebuild and restart (`make rebuild-local` or `docker compose up --build`).
- Edit code locally only; the deploy host receives changes through git (see [RELEASING.md](RELEASING.md)).
- Check `make logs-api` / `make logs-web` for errors.
- For a quick UI check without Docker: `cd web-ui && npm run build` (type-checks and builds).
- Client components must call the web UI's `/api/*` routes only; server code uses `src/lib/api.ts`. Never use a `NEXT_PUBLIC_` variable for secrets.

## Building Images Locally

- Versioned images (preferred): `make build-api`, `make build-web` or `make build-all`. Tags are `latest` and the version in `VERSION`; builds refuse to overwrite an existing version tag (`FORCE=1` to override). See [Makefile.md](Makefile.md).
- Compose build (no version tag): `docker compose build [api-service|web-ui]`

### Single-arch local builds (optional)

- Default builds use your host architecture (e.g., `linux/amd64` or `linux/arm64`).
- To force a specific arch locally, use `docker buildx`:
  ```bash
  docker buildx create --use --name hdhomerun-builder || true
  docker buildx build --platform linux/amd64 -t yourrepo/hdhomerun-api:dev -f api-service/Dockerfile .
  docker buildx build --platform linux/arm64 -t yourrepo/hdhomerun-api:dev-arm -f api-service/Dockerfile .
  ```

### Multi-arch builds (optional)

- The base image `lferrarotti74/libhdhomerun-docker:latest` currently supports `linux/amd64` and `linux/arm64`.
- Use `buildx` with `--platform linux/amd64,linux/arm64` to build multi-arch manifests:
  ```bash
  docker buildx build \
    --platform linux/amd64,linux/arm64 \
    -t yourrepo/hdhomerun-api:latest \
    -f api-service/Dockerfile \
    --push .
  ```

## Pushing to a registry (manual, optional)

Images are published by `.github/workflows/publish.yml` (see [RELEASING.md](RELEASING.md)). To push your own manually, for example:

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

## Tests

- Web: `npm test` in `web-ui/` (Node's built-in runner, files in `web-ui/test/`).
- API: `pip install -r requirements-dev.txt && python -m pytest` in `api-service/`.
- CI runs both. Device access is faked: tests never touch a tuner.
- Web tests that load route handlers import `test/support/resolve.ts` first, then load the route with `import()`.
- The SonarCloud job also sends coverage for the Python code and the web `.ts` files (`.tsx` components are excluded).
- `.github/workflows/docker-scout-api.yml` and `docker-scout-web.yml` scan the images for vulnerabilities on pull requests that change them, and weekly. A run fails when an image no longer meets the four listed policies; it is not a required check.

## Pull Requests

- Include a clear description and screenshots for UI changes.
- Keep diffs minimal and focused.
- Reference related issues.

## Releasing

- Update `README.md` and `API.md` if endpoints or behaviors change.
- Follow [RELEASING.md](RELEASING.md): `make bump V=vX.Y.Z`, commit, push, pull request to `main` (images are published automatically), then set the new `TAG` on the host (see [RELEASING.md](RELEASING.md)).
- Work on `dev`; `.github/workflows/ci.yml` runs lint, build, type checks, a container smoke test and SonarCloud analysis on pull requests to `main` and `dev` (SonarCloud is skipped for Dependabot). Documentation-only changes (`*.md`, except `THIRD_PARTY_NOTICES.md`) skip these jobs and the image publishing.