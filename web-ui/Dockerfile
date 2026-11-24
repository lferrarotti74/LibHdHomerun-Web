ARG NODE_BASE=node:20-bookworm-slim

FROM ${NODE_BASE} AS builder

ARG VCS_REF=local
ARG BUILD_DATE=unknown
ARG VERSION=dev
# API base and optional key injected at build time for Next.js
ARG NEXT_PUBLIC_API_BASE
ARG NEXT_PUBLIC_API_KEY

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm config set bin-links true && npm ci
COPY . .
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Expose envs to Next.js build so client/server code can inline/read them
ENV NEXT_PUBLIC_API_BASE=${NEXT_PUBLIC_API_BASE}
ENV NEXT_PUBLIC_API_KEY=${NEXT_PUBLIC_API_KEY}
# Version info shown in the UI footer (inlined at build time)
ENV NEXT_PUBLIC_APP_VERSION=${VERSION}
ENV NEXT_PUBLIC_APP_REVISION=${VCS_REF}
RUN npm run build

FROM ${NODE_BASE} AS runner

ARG VCS_REF=local
ARG BUILD_DATE=unknown
ARG VERSION=dev
ARG REPO_URL=https://example.com/your-repo
ARG BASE_DIGEST=unset
ARG NEXT_PUBLIC_API_BASE
ARG NEXT_PUBLIC_API_KEY

LABEL org.opencontainers.image.title="HDHomeRun Web UI" \
      org.opencontainers.image.description="Next.js dashboard for HDHomeRun devices." \
      org.opencontainers.image.source="${REPO_URL}" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.base.digest="${BASE_DIGEST}"

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Install runtime deps only
COPY --from=builder /app/package.json /app/package-lock.json ./
RUN npm config set bin-links true && npm ci --only=production && npm cache clean --force

# Copy built app assets
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

# Keep envs available at runtime for server components/route handlers
ENV NEXT_PUBLIC_API_BASE=${NEXT_PUBLIC_API_BASE}
ENV NEXT_PUBLIC_API_KEY=${NEXT_PUBLIC_API_KEY}
ENV NEXT_PUBLIC_APP_VERSION=${VERSION}
ENV NEXT_PUBLIC_APP_REVISION=${VCS_REF}

# Non-root user for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs && \
    chown -R nextjs:nodejs /app
USER nextjs

EXPOSE 3000
CMD ["node", "./node_modules/next/dist/bin/next", "start"]