# Option 2: Use existing base image with libhdhomerun compiled
ARG BASE_REF=lferrarotti74/libhdhomerun-docker:latest
FROM ${BASE_REF}

# Build metadata (populated by CI or overridden via --build-arg)
ARG VCS_REF=local
ARG BUILD_DATE=unknown
ARG VERSION=dev
ARG REPO_URL=https://github.com/lferrarotti74/LibHdHomerun-Web
ARG BASE_DIGEST=unset

# OCI image labels for provenance
LABEL org.opencontainers.image.title="HDHomeRun API Service" \
      org.opencontainers.image.description="FastAPI wrapper for libhdhomerun." \
      org.opencontainers.image.source="${REPO_URL}" \
      org.opencontainers.image.url="${REPO_URL}" \
      org.opencontainers.image.documentation="${REPO_URL}/blob/main/README.md" \
      org.opencontainers.image.authors="lferrarotti74" \
      org.opencontainers.image.vendor="lferrarotti74" \
      org.opencontainers.image.licenses="MIT AND LGPL-2.1-or-later" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.base.digest="${BASE_DIGEST}"

USER root
# Ensure Python and curl are available (base image is Ubuntu)
# The virtualenv avoids PEP 668 restrictions
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl python3 python3-pip python3-venv \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

ENV LD_LIBRARY_PATH=/libhdhomerun
ENV HDHOMERUN_BIN=/libhdhomerun/hdhomerun_config

WORKDIR /app
COPY api-service/requirements.txt /app/requirements.txt
RUN /opt/venv/bin/pip install --no-cache-dir -r /app/requirements.txt

COPY api-service/libhdhomerun_api.py /app/libhdhomerun_api.py
COPY api-service/main.py /app/main.py

# Licence notices for this project and the bundled libhdhomerun binaries
COPY LICENSE THIRD_PARTY_NOTICES.md /usr/share/doc/libhdhomerun-web/
COPY licenses/LGPL-2.1.txt /usr/share/doc/libhdhomerun-web/

RUN chown -R 1001:1001 /app

USER 1001:1001

EXPOSE 8000

# Enable hot-reload for development
# CMD ["uvicorn", "main:app", "--reload", "--host", "0.0.0.0", "--port", "8000"]
CMD ["uvicorn", "main:app", "--no-access-log", "--host", "0.0.0.0", "--port", "8000"]