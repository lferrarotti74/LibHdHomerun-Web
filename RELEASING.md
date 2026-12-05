# Releasing & Deployment Guide

## Principles

1. **GitHub is the source of truth.** Work on `dev`, merge to `main` through a pull
   request. Hosts hold no source code: only the compose file and `.env`.
2. **The version lives only in the `VERSION` file** (e.g. `v0.2.0`).
3. **Published versions are immutable.** Every change that should ship gets a new
   version; an existing image tag is never overwritten.
4. **`.env` is per host and untracked.** It holds settings and secrets and must not
   set `TAG`.

## Release routine

```bash
git switch dev && git pull
make bump V=vX.Y.Z
git add -A && git commit -m "..." && git push
gh pr create --base main --head dev --fill
```

1. Wait for the `CI` checks (and SonarCloud), then merge with a merge commit.
2. `Publish images` runs on `main` and pushes `hdhomerun-api` and `hdhomerun-web`
   to Docker Hub and GHCR, tagged `vX.Y.Z` and `latest`.
3. Optionally run **Actions -> Create release** with the same tag (dry run first).
4. Bring `dev` level with `main`: `git switch dev && git merge --ff-only origin/main && git push`.

## Deploy

A host needs no source code, only a folder with two files:

- `docker-compose.yml`: a copy of `docker-compose.local.yml` from this repository
- `.env`: the settings of `.env.example`, plus `TAG=vX.Y.Z` (the version to run)

First installation:

```bash
mkdir -p ~/LibHdHomerun-Web && cd ~/LibHdHomerun-Web
base=https://raw.githubusercontent.com/lferrarotti74/LibHdHomerun-Web/main
curl -fsSLo docker-compose.yml $base/docker-compose.local.yml
curl -fsSLo .env $base/.env.example   # then edit it and add TAG=vX.Y.Z
chmod 600 .env
docker compose up -d
```

Upgrade: set the new `TAG` in `.env`, then

```bash
docker compose pull && docker compose up -d
curl -f http://127.0.0.1:8000/health
```

If a release changes the compose file, download it again first (`v0.3.0` adds the
`lineup-data` volume for saved channel lists). The web UI footer
shows `HDHomeRun Dashboard vX.Y.Z (<commit>)`.

(`TAG` belongs in `.env` only on such a compose-only host. In a development clone
the version comes from `VERSION`, and `make deploy` runs the published images.)

## Rollback

Published images stay available: set the previous `TAG` in `.env`, then
`docker compose pull && docker compose up -d`.

## Building locally

`make build-all` builds the images for the current `VERSION` under the same names;
`make up-local` runs them. Builds refuse to overwrite an existing local tag
(`FORCE=1` to override).

## Repository settings used by the workflows

| Name | Type | Purpose |
|---|---|---|
| `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` | secret | publish to Docker Hub |
| `SONAR_TOKEN` | secret | SonarCloud analysis |
| `ENABLE_PUSH` | variable | `true` enables publishing |
| `IMAGE_ARCHS` | variable, optional | default `linux/amd64,linux/arm64` |
