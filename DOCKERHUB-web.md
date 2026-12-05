# HDHomeRun Web UI

A web dashboard for SiliconDust HDHomeRun TV tuners, built with Next.js.

It needs the API image
[lferrarotti74/hdhomerun-api](https://hub.docker.com/r/lferrarotti74/hdhomerun-api). Run both with the same version tag.

Source and full documentation:
**[https://github.com/lferrarotti74/LibHdHomerun-Web](https://github.com/lferrarotti74/LibHdHomerun-Web)**

## 🚀 Key Features

- **Device page** - Model, firmware and tuner details
- **Live tuner status** - Channel, signal strength and quality
- **Lineup scan** - Start a scan and watch its progress
- **Device restart** - Restart the tuner from the browser
- **Server-side API key** - The key is never sent to the browser
- **Responsive layout** - Adapts to the screen size
- **Non-root** - Runs as an unprivileged user

## 🔧 Quick Start with Docker Compose

Save as `docker-compose.yml`:

```yaml
services:
  api-service:
    image: lferrarotti74/hdhomerun-api:${TAG:-latest}
    container_name: hdhomerun-api
    environment:
      API_SERVICE_KEY: ${API_SERVICE_KEY:-}
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
    healthcheck:
      test: ["CMD", "curl", "-f", "http://127.0.0.1:8000/health"]
      interval: 10s
      timeout: 3s
      retries: 3
      start_period: 10s
    restart: unless-stopped

  web-ui:
    image: lferrarotti74/hdhomerun-web:${TAG:-latest}
    container_name: hdhomerun-web
    environment:
      API_SERVICE_KEY: ${API_SERVICE_KEY:-}
    ports:
      - "3000:3000"
    depends_on:
      api-service:
        condition: service_healthy
    restart: unless-stopped
```

Then, in the same folder:

```bash
# A version to run, and a random key shared by both containers
echo "TAG=latest" > .env
echo "API_SERVICE_KEY=$(openssl rand -hex 32)" >> .env
chmod 600 .env

docker compose up -d
```

Open `http://localhost:3000`. If no device is listed, enter your tuner's IP address: automatic discovery usually cannot
reach your LAN from Docker's default network.

To upgrade, set `TAG` in `.env` to the new version and run `docker compose pull && docker compose up -d`.

## ⚙️ Configuration

| Variable | Default | Purpose |
|---|---|---|
| `API_BASE_URL` | `http://hdhomerun-api:8000` | Where the web server reaches the API |
| `API_SERVICE_KEY` | empty | Must match the API's key |
| `NEXT_REDIRECT_BASE` | empty | Public address, needed when a reverse proxy changes the host name |

## 🔒 Security

**The dashboard has no login.** Anyone who can open it can control your tuner, including restarting it. Keep it on a
trusted network, or put it behind a reverse proxy with authentication. Do not expose it directly to the internet.

## 🏷️ Tags

- `vX.Y.Z` - a release; never overwritten, recommended
- `latest` - the most recent release

Also published to `ghcr.io/lferrarotti74/hdhomerun-web`.

## 📈 Supported Architectures

- `linux/amd64`
- `linux/arm64`

## ⚖️ License

MIT licensed. This project is not affiliated with or endorsed by Silicondust. HDHomeRun is a trademark of its owner.
