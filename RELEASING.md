# Releasing & Deployment Guide

How code gets from your workstation to the host that runs the stack, and how
versions are managed. There is **no GitHub remote**: git is shared between the
workstation and the deploy host over SSH.

## Principles

1. **Code is edited locally only.** The deploy host never receives hand edits.
   If you must hotfix there, commit it on the host and push it back, or the two
   copies will drift.
2. **One source of truth for the version: the `VERSION` file** (tracked in git,
   e.g. `v0.1.2`). Nothing else decides the image tag.
3. **Version tags are immutable.** A built `hdhomerun-*:vX.Y.Z` is never
   overwritten; every change gets a new version.
4. **`.env` is per host and untracked.** It holds settings and secrets
   (`API_SERVICE_KEY`, ports, `NEXT_REDIRECT_BASE`...). It must **not** contain
   `TAG`: the Makefile ignores it and prints a warning if it is set.

## Git topology

```
workstation (working copy)  --git push-->  deploy host: ~/git/LibHdHomerun-Web.git (bare)
                                                   ^
deploy host: ~/LibHdHomerun-Web (working copy) --git pull
```

- Workstation remote name: `deploy` (`<user>@<host>:git/LibHdHomerun-Web.git`),
  `main` tracks `deploy/main`, so a plain `git push` goes to the host.
- On the host the working copy tracks `origin/main` (the bare repo).
- No GitHub yet. When there is one: `git remote add origin <url>` and push.

## Release routine

On the workstation:

```bash
make bump V=v0.1.2      # rewrites VERSION (format vX.Y.Z is validated)
git add -A && git commit -m "..."
git push
```

On the deploy host:

```bash
cd ~/LibHdHomerun-Web
git pull
make rebuild-local      # = build-all + up-local, from the VERSION file
make health             # API /health
```

`make version` prints the version the Makefile will use.

## Where the version shows up

- Web UI footer on every page: `HDHomeRun Dashboard v0.1.2 (<git hash>)`.
- Image labels `org.opencontainers.image.version` / `.revision` / `.created`.
- Compose image names: `hdhomerun-api:v0.1.2`, `hdhomerun-web:v0.1.2`.

The Makefile passes `VERSION`, `VCS_REF` (short git hash) and `BUILD_DATE` as
build args; the web-ui Dockerfile exposes them to Next.js as
`NEXT_PUBLIC_APP_VERSION` / `NEXT_PUBLIC_APP_REVISION` (inlined at build time).

## Safeguards

| Guard | What it prevents |
|---|---|
| `override TAG` from `VERSION` in the Makefile | `.env`, the environment or `TAG=...` on the CLI changing the version |
| `guard-tag` on `build-api`/`build-web` | rebuilding over an existing version tag (use `FORCE=1` to override on purpose) |
| `${TAG:?...}` in `docker-compose.local.yml` | bare `docker compose` silently using a stale default tag |

Background: an earlier build overwrote the `v0.1.0` images because `TAG=v0.1.0`
in `.env` was loaded after the Makefile default and silently won. These guards
exist so that cannot happen again.

## Rollback

Previous version images stay on the host (do not prune them right after a
deploy). To go back:

```bash
cd ~/LibHdHomerun-Web
git checkout <old-commit> -- VERSION     # or edit VERSION by hand
make up-local                            # no rebuild needed if the image exists
git checkout HEAD -- VERSION             # afterwards, restore the file
```

If the old image is gone, check out the old commit and rebuild it
(`git checkout <commit>` then `make build-all`).

## Housekeeping

- Remove old versions you no longer need: `docker image rm hdhomerun-api:vX hdhomerun-web:vX`.
- Don't run `make prune-images`/`prune-all` while you still want a rollback target.
- Back up the bare repo (`~/git/LibHdHomerun-Web.git`) if the host is the only
  other copy of the history.
