ARG NODE_BASE=node:26-bookworm-slim

FROM ${NODE_BASE} AS builder

ARG VCS_REF=local
ARG BUILD_DATE=unknown
ARG VERSION=dev

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm config set bin-links true && npm ci --ignore-scripts
COPY . .
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Version info shown in the UI footer (inlined at build time)
ENV NEXT_PUBLIC_APP_VERSION=${VERSION}
ENV NEXT_PUBLIC_APP_REVISION=${VCS_REF}
RUN npm run build

FROM ${NODE_BASE} AS runner

ARG VCS_REF=local
ARG BUILD_DATE=unknown
ARG VERSION=dev
ARG REPO_URL=https://github.com/lferrarotti74/LibHdHomerun-Web
ARG BASE_DIGEST=unset

LABEL org.opencontainers.image.title="HDHomeRun Web UI" \
      org.opencontainers.image.description="Next.js dashboard for HDHomeRun devices." \
      org.opencontainers.image.source="${REPO_URL}" \
      org.opencontainers.image.url="${REPO_URL}" \
      org.opencontainers.image.documentation="${REPO_URL}/blob/main/README.md" \
      org.opencontainers.image.authors="lferrarotti74" \
      org.opencontainers.image.vendor="lferrarotti74" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.base.digest="${BASE_DIGEST}"

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Security updates that the Node base image does not include yet
RUN apt-get update \
    && apt-get install -y --no-install-recommends --only-upgrade \
        bsdutils libblkid1 libc-bin libc6 libmount1 libpam-modules libpam-modules-bin \
        libpam-runtime libpam0g libsmartcols1 libuuid1 login mount passwd util-linux \
        util-linux-extra zlib1g \
    && rm -rf /var/lib/apt/lists/*

# Install runtime deps only, then remove npm: the app runs with node alone, and the
# packages bundled inside npm would otherwise ship (and be scanned) with the image
COPY --from=builder /app/package.json /app/package-lock.json ./
RUN npm config set bin-links true && npm ci --ignore-scripts --omit=dev && npm cache clean --force \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /root/.npm

# Copy built app assets
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

ENV NEXT_PUBLIC_APP_VERSION=${VERSION}
ENV NEXT_PUBLIC_APP_REVISION=${VCS_REF}

# Non-root user for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs && \
    chown -R nextjs:nodejs /app
USER nextjs

EXPOSE 3000
CMD ["node", "./node_modules/next/dist/bin/next", "start"]