ARG NODE_BASE=node:20-bookworm-slim
FROM ${NODE_BASE}

# Build metadata
ARG VCS_REF=local
ARG BUILD_DATE=unknown
ARG VERSION=dev
ARG REPO_URL=https://example.com/your-repo
ARG BASE_DIGEST=unset

LABEL org.opencontainers.image.title="HDHomeRun Web UI" \
      org.opencontainers.image.description="Next.js dashboard for HDHomeRun devices." \
      org.opencontainers.image.source="${REPO_URL}" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.base.digest="${BASE_DIGEST}"

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm config set bin-links true && npm ci
COPY . .
ENV NODE_ENV=production
RUN node ./node_modules/next/dist/bin/next build
EXPOSE 3000
CMD ["node", "./node_modules/next/dist/bin/next", "start"]