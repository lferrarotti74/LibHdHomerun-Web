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
ENV PATH="/opt/venv/bin:$PATH"

ENV LD_LIBRARY_PATH=/libhdhomerun
ENV HDHOMERUN_BIN=/libhdhomerun/hdhomerun_config

WORKDIR /app
COPY api-service/requirements.txt /app/requirements.txt

# Python and curl (the base image is Ubuntu); the virtualenv avoids PEP 668 restrictions.
# pip is only needed to install the dependencies, so remove every copy of it afterwards.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl python3 python3-venv \
    && python3 -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir -r /app/requirements.txt \
    && /opt/venv/bin/pip uninstall -y pip \
    && apt-get purge -y --auto-remove python3-venv python3-pip-whl \
    && rm -rf /var/lib/apt/lists/*

COPY api-service/libhdhomerun_api.py /app/libhdhomerun_api.py
COPY api-service/main.py /app/main.py
COPY api-service/lineup_store.py /app/lineup_store.py

# Licence notices for this project and the bundled libhdhomerun binaries
COPY LICENSE THIRD_PARTY_NOTICES.md /usr/share/doc/libhdhomerun-web/
COPY licenses/LGPL-2.1.txt /usr/share/doc/libhdhomerun-web/

# /data holds the saved channel lists; a new named volume takes over its owner
RUN mkdir -p /data && chown -R 1001:1001 /app /data

USER 1001:1001

EXPOSE 8000

# Enable hot-reload for development
# CMD ["uvicorn", "main:app", "--reload", "--host", "0.0.0.0", "--port", "8000"]
CMD ["uvicorn", "main:app", "--no-access-log", "--host", "0.0.0.0", "--port", "8000"]