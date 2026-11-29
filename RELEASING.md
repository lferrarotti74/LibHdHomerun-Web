# Releasing & Deployment Guide

## Principles

1. **GitHub is the source of truth.** Work on `dev`, merge to `main` through a pull
   request. Hosts are never edited by hand.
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

On the host (a clone of the GitHub repository, branch `main`):

```bash
cd ~/LibHdHomerun-Web
git pull
make deploy      # pulls the images for VERSION and restarts the stack
make health
```

The web UI footer shows `HDHomeRun Dashboard vX.Y.Z (<commit>)`.

## Rollback

Published images stay available:

```bash
git checkout <old-commit> -- VERSION && make deploy
git checkout HEAD -- VERSION      # afterwards, restore the file
```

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
