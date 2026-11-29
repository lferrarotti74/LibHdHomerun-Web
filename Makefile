# Makefile for common tasks

# Image names and default tag
IMAGE_API ?= lferrarotti74/hdhomerun-api
IMAGE_WEB ?= lferrarotti74/hdhomerun-web
# Load .env first so the version logic below always has the last word
ifneq (,$(wildcard .env))
include .env
export
endif

# Single source of truth for the image version: the tracked VERSION file.
# `override` makes it immune to TAG in .env, the environment or the command line.
ifneq ($(TAG),)
$(warning TAG='$(TAG)' is set in .env/environment and is IGNORED. Version comes from the VERSION file; remove TAG from .env)
endif
override TAG := $(strip $(shell cat VERSION 2>/dev/null))
ifeq ($(TAG),)
$(error VERSION file is missing or empty)
endif
export TAG IMAGE_API IMAGE_WEB

# Ports and API base used by builds and local runs
API_PORT ?= 8000
WEB_PORT ?= 3000
WEB_API_BASE ?= http://hdhomerun-api:8000

# Build behavior flags
NO_CACHE ?= 1
PULL ?= 1

# Build metadata (image labels + version shown in the web UI footer)
VCS_REF := $(shell git rev-parse --short HEAD 2>/dev/null || echo local)
BUILD_DATE := $(shell date -u +%Y-%m-%dT%H:%M:%SZ)
META_ARGS := --build-arg VERSION=$(TAG) --build-arg VCS_REF=$(VCS_REF) --build-arg BUILD_DATE=$(BUILD_DATE)

# Derived flags
NO_CACHE_FLAG := $(if $(NO_CACHE),--no-cache,)
PULL_FLAG := $(if $(PULL),--pull,)

.PHONY: pull deploy version bump guard-tag help build-api build-web build-all compose-build up-local down-local restart-local rebuild-local logs logs-api logs-web prune-cache prune-images prune-all clean-local env health

help:
	@echo "HDHomeRun Web Workspace — Make targets"
	@echo ""
	@echo "Variables (override like VAR=value make <target>):"
	@echo "  IMAGE_API=$(IMAGE_API)  IMAGE_WEB=$(IMAGE_WEB)  TAG=$(TAG)"
	@echo "  API_PORT=$(API_PORT)  WEB_PORT=$(WEB_PORT)  WEB_API_BASE=$(WEB_API_BASE)"
	@echo "  NO_CACHE=$(NO_CACHE) (adds --no-cache)  PULL=$(PULL) (adds --pull)"
	@echo ""
	@echo "Build targets:"
	@echo "  make build-api       # Docker build API image with tags: latest and $(TAG)"
	@echo "  make build-web       # Docker build Web UI image with tags: latest and $(TAG)"
	@echo "  make build-all       # Build both API and Web UI"
	@echo "  make compose-build   # docker-compose.yml build both services (respects NO_CACHE/PULL)"
	@echo ""
	@echo "Run targets:"
	@echo "  make up-local        # Start local stack (docker-compose.local.yml) with prebuilt images"
	@echo "  make down-local      # Stop local stack and remove volumes/orphans"
	@echo "  make restart-local   # Down + Up"
	@echo "  make rebuild-local   # Build-all + Up (uses current TAG and WEB_API_BASE)"
	@echo ""
	@echo "Logs & health:"
	@echo "  make logs-api        # Tail API service logs"
	@echo "  make logs-web        # Tail Web UI logs"
	@echo "  make health          # Check API /health endpoint"
	@echo "  make env             # Show key env values in running web-ui container"
	@echo ""
	@echo "Cleanup:"
	@echo "  make prune-cache     # Prune builder cache"
	@echo "  make prune-images    # Remove local images for current TAG (and latest)"
	@echo "  make prune-all       # Danger: prune containers, networks, images, volumes, caches"
	@echo "  make clean-local     # Compose down -v (remove volumes)"

# Show the version that will be built/deployed
version:
	@echo $(TAG)

# Set a new version: make bump V=v0.1.2  (then commit VERSION)
bump:
	@test -n "$(V)" || (echo "usage: make bump V=vX.Y.Z" && exit 1)
	@echo "$(V)" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$$' || (echo "V must look like v1.2.3" && exit 1)
	@echo "$(V)" > VERSION && echo "VERSION -> $(V)"

# Version tags are immutable: refuse to overwrite an existing image tag (FORCE=1 to override)
guard-tag:
	@if [ -z "$(FORCE)" ]; then \
	  for i in $(IMAGE_API) $(IMAGE_WEB); do \
	    if docker image inspect $$i:$(TAG) >/dev/null 2>&1; then \
	      echo "ERROR: $$i:$(TAG) already exists. Bump the version (make bump V=...) or use FORCE=1 to overwrite."; exit 1; \
	    fi; \
	  done; \
	fi

# Build API image (plain docker build)
build-api: guard-tag
	@echo "[build-api] Building $(IMAGE_API):latest and $(IMAGE_API):$(TAG) $(NO_CACHE_FLAG) $(PULL_FLAG)"
	docker build $(NO_CACHE_FLAG) $(PULL_FLAG) \
		-t $(IMAGE_API):latest -t $(IMAGE_API):$(TAG) $(META_ARGS) \
		-f api-service/Dockerfile .

# Build Web UI image (plain docker build); API settings are read at runtime
build-web: guard-tag
	@echo "[build-web] Building $(IMAGE_WEB):latest and $(IMAGE_WEB):$(TAG) $(NO_CACHE_FLAG) $(PULL_FLAG)"
	docker build $(NO_CACHE_FLAG) $(PULL_FLAG) \
		-t $(IMAGE_WEB):latest -t $(IMAGE_WEB):$(TAG) $(META_ARGS) \
		-f web-ui/Dockerfile web-ui

# Build both images
build-all: build-api build-web

# Build via docker-compose.yml (uses build contexts and args)
compose-build:
	@echo "[compose-build] Building api-service and web-ui via compose $(NO_CACHE_FLAG) $(PULL_FLAG)"
	WEB_API_BASE=$(WEB_API_BASE) docker compose -f docker-compose.yml build $(NO_CACHE_FLAG) $(PULL_FLAG) api-service web-ui

# Start local stack with prebuilt images (docker-compose.local.yml)
up-local:
	@echo "[up-local] Starting local stack with TAG=$(TAG) WEB_API_BASE=$(WEB_API_BASE)"
	TAG=$(TAG) WEB_API_BASE=$(WEB_API_BASE) docker compose -f docker-compose.local.yml up -d --force-recreate

# Stop local stack and remove volumes/orphans
down-local:
	@echo "[down-local] Stopping local stack"
	docker compose -f docker-compose.local.yml down -v --remove-orphans

# Restart local stack (down + up)
restart-local: down-local up-local

# Pull the published images for VERSION
pull:
	docker compose -f docker-compose.local.yml pull

# Deploy the published release: pull, then (re)start
deploy: pull up-local

# Rebuild images then start local stack
rebuild-local: build-all up-local

# Tail logs for both services
logs: logs-api logs-web

logs-api:
	@echo "[logs-api] Tailing hdhomerun-api logs"
	docker logs -f hdhomerun-api

logs-web:
	@echo "[logs-web] Tailing hdhomerun-web logs"
	docker logs -f hdhomerun-web

# Show API health endpoint response
health:
	@echo "[health] Checking API health on localhost:$(API_PORT)"
	@curl -fsS http://127.0.0.1:$(API_PORT)/health || true

# Show env inside web-ui container (useful to verify API_BASE_URL)
env:
	@echo "[env] Reading API_BASE_URL from web-ui container"
	@docker exec hdhomerun-web /bin/sh -lc 'echo API_BASE_URL=$$API_BASE_URL'

# Prune builder cache
prune-cache:
	@echo "[prune-cache] Pruning builder cache"
	docker builder prune -f

# Remove local images for current TAG (and latest)
prune-images:
	@echo "[prune-images] Removing images $(IMAGE_API):$(TAG) $(IMAGE_WEB):$(TAG) and :latest"
	- docker image rm $(IMAGE_API):$(TAG) $(IMAGE_WEB):$(TAG)
	- docker image rm $(IMAGE_API):latest $(IMAGE_WEB):latest

# Compose clean (down + volumes)
clean-local: down-local

prune-all:
	@echo "[prune-all] Pruning containers, networks, images, volumes, and build cache"
	docker system prune -af --volumes
	docker builder prune -af
