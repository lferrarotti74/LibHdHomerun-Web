# LibHdHomerun-Web Makefile Guide

This guide explains the Makefile targets and common workflows for building, running, and cleaning the HDHomeRun Web stack.

## Variables

Version comes only from the `VERSION` file (not overridable via `.env` or CLI). Use `make bump V=v0.1.2`, commit, then build/deploy.

- `IMAGE_API`: Docker image name for the API (default: `lferrarotti74/hdhomerun-api`)
- `IMAGE_WEB`: Docker image name for the Web UI (default: `lferrarotti74/hdhomerun-web`)
- `TAG`: Image version tag, read from the `VERSION` file. Builds refuse to overwrite an existing version tag unless `FORCE=1`.
- `API_PORT`: Local API port (default: `8000`)
- `WEB_PORT`: Local Web port (default: `3000`)
- `WEB_API_BASE`: API URL the web UI server uses at runtime, passed as `API_BASE_URL` (default: `http://hdhomerun-api:8000`)
- `NEXT_REDIRECT_BASE`: Optional public address, accepted as an origin behind a reverse proxy (e.g., `http://host:3000`), read by the web-ui container
- `NO_CACHE`: If set (default: `1`), adds `--no-cache` to builds
- `PULL`: If set (default: `1`), adds `--pull` to builds

## Build Targets

- `make version` / `make bump V=vX.Y.Z`
  - Print the current version / set a new one in the `VERSION` file (format validated).

- `make build-api`
  - Builds the API image using `api-service/Dockerfile`.
  - Tags: `latest` and `$(TAG)`; passes `VERSION`, `VCS_REF`, `BUILD_DATE` build args.
  - Refuses to run if `$(IMAGE_API):$(TAG)` / `$(IMAGE_WEB):$(TAG)` already exists (`FORCE=1` overrides).
  - Respects `NO_CACHE` and `PULL`.

- `make build-web`
  - Builds the Web UI image using `web-ui/Dockerfile`.
  - Tags: `latest` and `$(TAG)`.
  - No API settings or secrets are baked into the image.
  - Respects `NO_CACHE` and `PULL`.

- `make build-all`
  - Runs `build-api` and `build-web`.

- `make compose-build`
  - Uses `docker-compose.yml` to build both services.
  - Respects `NO_CACHE` and `PULL`.

## Run Targets

- `make pull` / `make deploy`
  - Pull the published images for `VERSION`; `deploy` also (re)starts the stack, from a clone. Compose-only hosts use `docker compose` directly (see RELEASING.md).

- `make up-local`
  - Starts the local stack using `docker-compose.local.yml` with prebuilt images.
  - Uses `TAG` and `WEB_API_BASE` for runtime configuration.

- `make down-local`
  - Stops the local stack and removes volumes/orphans.

- `make restart-local`
  - Convenience alias for `down-local` then `up-local`.

- `make rebuild-local`
  - Builds both images then runs `up-local`.

## Logs & Health

- `make logs-api`
  - Tails logs from the `hdhomerun-api` container.

- `make logs-web`
  - Tails logs from the `hdhomerun-web` container.

- `make health`
  - Calls the API health endpoint at `http://127.0.0.1:$(API_PORT)/health`.

- `make env`
  - Prints `API_BASE_URL` from inside the Web UI container for verification.

## Cleanup

- `make prune-cache`
  - Prunes Docker builder cache.

- `make prune-images`
  - Removes local Docker images for current `$(TAG)` and `latest`.

- `make clean-local`
  - Runs compose down with volume removal.

## Common Workflows

- Fresh build from scratch:
  - `make prune-cache prune-images`
  - `NO_CACHE=1 PULL=1 make build-all`
  - `make pull` / `make deploy`
  - Pull the published images for `VERSION`; `deploy` also (re)starts the stack, from a clone. Compose-only hosts use `docker compose` directly (see RELEASING.md).

- `make up-local`

- Quick rebuild without pulling base images:
  - `PULL= make build-all`
  - `make restart-local`

- Change API base for local dev:
  - `WEB_API_BASE=http://localhost:8000 make up-local`

## Notes

- The Web UI reads `API_BASE_URL` and `API_SERVICE_KEY` at runtime only; changing them needs a restart, not a rebuild.
- `docker-compose.local.yml` expects a healthy API before starting the Web UI.
- Tags `latest` and `$(TAG)` help you track versions. Never edit `TAG` directly: change the version with `make bump`.
- `.env` must not set `TAG` (it is ignored, with a warning). See [RELEASING.md](RELEASING.md) for the full release/deploy workflow.