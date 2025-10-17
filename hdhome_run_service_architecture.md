# HDHomeRun Library Web Service Architecture

## Overview

This project aims to convert the **libhdhomerun** library (from [Silicondust/libhdhomerun](https://github.com/Silicondust/libhdhomerun)) into a **modular web service**.

The service will:

- Discover and list HDHomeRun devices on the LAN.
- Allow querying device/tuner status.
- Send commands to tuners (set channel, get status, etc.).
- Optionally expose live video streams via a streaming proxy.

The architecture is **modular**, using Docker Compose with multiple containers for separation of concerns.

---

## Current Base

- **OS:** Ubuntu (required for compiling libhdhomerun)
- **Library:** libhdhomerun, compiled and included in a Docker image
- **CLI Tool:** `hdhomerun_config` is available in the image
- **Base CMD:** `CMD ["tail", "-f", "/dev/null"]` (keeps the container alive for manual use)

---

## Architecture Diagram

```
+---------------------------+
|      Web Browser / Client |
|  (React dashboard / REST) |
+------------+--------------+
             |
             v
+---------------------------+
|       api-service         |
|  (FastAPI / Node.js)      |
| - REST/WebSocket API      |
| - Talks to libhdhomerun   |
+------------+--------------+
             |
             v
+---------------------------+
| libhdhomerun-service      |
|  (Ubuntu base)            |
| - Contains compiled lib   |
| - Runs hdhomerun_config   |
| - Exposes internal HTTP API|
+------------+--------------+
             |
             v
+---------------------------+
|  HDHomeRun Devices        |
|  - Respond to API         |
|  - Stream video (UDP/HTTP)|
+---------------------------+
```

Optional extension:

```
+---------------------------+
| stream-proxy-service      |
| - Converts MPEG-TS to HLS |
| - Uses ffmpeg / gstreamer |
+---------------------------+
```

---

## Container Roles

| Container | Purpose | Technology | Notes |
|-----------|---------|-----------|-------|
| libhdhomerun-service | Base library + CLI | Ubuntu, libhdhomerun, hdhomerun_config | Optionally wrapped by Python/Flask for API |
| api-service | Web API exposing REST endpoints | FastAPI / Node.js | Talks to libhdhomerun-service via HTTP |
| web-ui (optional) | Dashboard for device management | React / Vue | Calls api-service endpoints |
| stream-proxy-service (optional) | Converts device streams to HLS/DASH | ffmpeg / nginx-rtmp | Allows browser playback |

---

## Proposed Interaction Flow

```
[User Browser]
      ↓ REST/WS
[api-service]
      ↓ HTTP/RPC
[libhdhomerun-service]
      ↓ UDP/HTTP
[HDHomeRun Devices]
```

Optional stream flow:

```
[HDHomeRun Devices] → [stream-proxy-service] → [Browser HLS Playback]
```

---

## Implementation Notes

### libhdhomerun-service

- Base image already exists
- Default CMD: `tail -f /dev/null`
- To run API mode:
  - **Option 1:** Override CMD in Docker Compose
    ```yaml
    command: python3 /app/libhdhomerun_api.py
    ```
  - **Option 2:** Build derived image with Python wrapper
    ```dockerfile
    FROM myrepo/libhdhomerun:latest
    RUN apt-get update && apt-get install -y python3-flask
    COPY libhdhomerun_api.py /app/libhdhomerun_api.py
    EXPOSE 8080
    CMD ["python3", "/app/libhdhomerun_api.py"]
    ```
- Python wrapper exposes endpoints:
  - `/discover` → list devices
  - `/device/{id}/status` → get tuner status
  - `/device/{id}/tune` → set channel

### api-service

- Provides REST or WebSocket API for clients
- Calls libhdhomerun-service over internal Docker network
- Handles authentication, caching, and request routing

### web-ui (optional)

- Displays discovered devices and tuner info
- Sends commands via api-service endpoints
- Could include live streaming if stream-proxy-service is implemented

### stream-proxy-service (optional)

- Converts HDHomeRun MPEG-TS streams to HLS for web playback
- Uses ffmpeg or gstreamer
- Exposes HTTP endpoint `/streams/{device_id}.m3u8`

---

## Docker Compose Skeleton

```yaml
version: "3.9"
services:
  libhdhomerun:
    image: myrepo/libhdhomerun:latest
    container_name: libhdhomerun-service
    command: python3 /app/libhdhomerun_api.py
    networks:
      - backend
    ports:
      - "8080:8080"

  api:
    build: ./api
    container_name: api-service
    depends_on:
      - libhdhomerun
    networks:
      - backend
    ports:
      - "5000:5000"

  web:
    build: ./web
    container_name: web-ui
    depends_on:
      - api
    networks:
      - backend
    ports:
      - "80:80"

networks:
  backend:
```

---

## Advantages of This Design

- **Modular:** Base image remains generic and reusable
- **Flexible:** CMD override or derived image allows multiple modes
- **Scalable:** API and streaming services can scale independently
- **Secure:** Hardware interface isolated in its own container
- **Extensible:** Can add caching, databases, or IoT integration later

---

## Next Steps

1. Implement minimal Python REST wrapper for `libhdhomerun-service`
2. Connect `api-service` to the wrapper
3. Optional: add web dashboard and/or streaming proxy
4. Test multi-device scenarios and scaling

