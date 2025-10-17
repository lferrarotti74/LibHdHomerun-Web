# Makefile for common tasks

# Registry/repo defaults (override with `make ... REPO=...`)
REPO ?= yourrepo
VERSION ?= dev
DATE := $(shell date -u +%Y-%m-%dT%H:%M:%SZ)
VCS_REF := $(shell git rev-parse --short HEAD || echo local)

# Base image digests can be set here for provenance labeling
API_BASE_REF ?= lferrarotti74/libhdhomerun-docker:latest
WEB_NODE_BASE ?= node:20-bookworm-slim
API_BASE_DIGEST ?= unset
WEB_BASE_DIGEST ?= unset

.PHONY: build-api build-web push-api push-web buildx-setup buildx-api buildx-web

build-api:
	docker build \
	  --build-arg BASE_REF=$(API_BASE_REF) \
	  --build-arg VCS_REF=$(VCS_REF) \
	  --build-arg BUILD_DATE=$(DATE) \
	  --build-arg VERSION=$(VERSION) \
	  --build-arg REPO_URL=https://github.com/$(REPO)/LibHdHomerun-Web \
	  --build-arg BASE_DIGEST=$(API_BASE_DIGEST) \
	  -t $(REPO)/hdhomerun-api:$(VERSION) \
	  -f api-service/Dockerfile .

build-web:
	docker build \
	  --build-arg NODE_BASE=$(WEB_NODE_BASE) \
	  --build-arg VCS_REF=$(VCS_REF) \
	  --build-arg BUILD_DATE=$(DATE) \
	  --build-arg VERSION=$(VERSION) \
	  --build-arg REPO_URL=https://github.com/$(REPO)/LibHdHomerun-Web \
	  --build-arg BASE_DIGEST=$(WEB_BASE_DIGEST) \
	  -t $(REPO)/hdhomerun-web:$(VERSION) \
	  -f web-ui/Dockerfile web-ui

push-api:
	docker push $(REPO)/hdhomerun-api:$(VERSION)

push-web:
	docker push $(REPO)/hdhomerun-web:$(VERSION)

buildx-setup:
	- docker buildx create --use --name hdhomerun-builder
	docker run --privileged --rm tonistiigi/binfmt --install all

buildx-api:
	docker buildx build \
	  --platform linux/amd64,linux/arm64 \
	  --build-arg BASE_REF=$(API_BASE_REF) \
	  --build-arg VCS_REF=$(VCS_REF) \
	  --build-arg BUILD_DATE=$(DATE) \
	  --build-arg VERSION=$(VERSION) \
	  --build-arg REPO_URL=https://github.com/$(REPO)/LibHdHomerun-Web \
	  --build-arg BASE_DIGEST=$(API_BASE_DIGEST) \
	  -t $(REPO)/hdhomerun-api:$(VERSION) \
	  -f api-service/Dockerfile \
	  --push .

buildx-web:
	docker buildx build \
	  --platform linux/amd64,linux/arm64 \
	  --build-arg NODE_BASE=$(WEB_NODE_BASE) \
	  --build-arg VCS_REF=$(VCS_REF) \
	  --build-arg BUILD_DATE=$(DATE) \
	  --build-arg VERSION=$(VERSION) \
	  --build-arg REPO_URL=https://github.com/$(REPO)/LibHdHomerun-Web \
	  --build-arg BASE_DIGEST=$(WEB_BASE_DIGEST) \
	  -t $(REPO)/hdhomerun-web:$(VERSION) \
	  -f web-ui/Dockerfile \
	  --push web-ui