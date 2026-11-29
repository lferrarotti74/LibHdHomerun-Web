# HDHomeRun API Service

A REST, server-sent events and WebSocket API for SiliconDust HDHomeRun TV tuners, built with FastAPI on top of
[libhdhomerun](https://github.com/Silicondust/libhdhomerun).

Use it on its own, or with the dashboard image
[lferrarotti74/hdhomerun-web](https://hub.docker.com/r/lferrarotti74/hdhomerun-web).

Source and full documentation:
**[https://github.com/lferrarotti74/LibHdHomerun-Web](https://github.com/lferrarotti74/LibHdHomerun-Web)**

## 🚀 Key Features

- **Device information** - Model, firmware version, features and `discover.json`
- **Tuner control** - Status, signal quality, channel tuning and stream information
- **Lineup scan** - Start a scan and follow its progress live
- **Live updates** - Server-sent events and WebSocket
- **Optional API key** - Protect every endpoint with a shared secret
- **Non-root** - Runs as user `1001`

## 🔧 Quick Start

```bash
docker run -d --name hdhomerun-api -p 8000:8000 \
  -e API_SERVICE_KEY=change-me \
  lferrarotti74/hdhomerun-api:latest

# Health check (no key needed)
curl http://localhost:8000/health

# Ask a tuner for its model (replace the IP with your device's)
curl -H "X-API-Key: change-me" "http://localhost:8000/sys/model?device=192.168.1.50"
```

Interactive documentation is at `http://localhost:8000/docs` when no API key is set. All endpoints are listed in the
[API reference](https://github.com/lferrarotti74/LibHdHomerun-Web/blob/main/API.md).

**Note:** with Docker's default bridge network, automatic discovery usually cannot reach your LAN. Pass the device's IP
address instead.

## ⚙️ Configuration

| Variable | Default | Purpose |
|---|---|---|
| `API_SERVICE_KEY` | empty | Required key, sent as `X-API-Key` header or `api_key` query parameter. **Empty disables authentication.** |

## 🔒 Security

Set `API_SERVICE_KEY` and keep the API on a trusted network. Do not expose it to the internet. It can retune and restart
your device.

## 🏷️ Tags

- `vX.Y.Z` - a release; never overwritten, recommended
- `latest` - the most recent release

Also published to `ghcr.io/lferrarotti74/hdhomerun-api`.

## 📈 Supported Architectures

- `linux/amd64`
- `linux/arm64`

## ⚖️ License

The project is MIT licensed. The image also contains libhdhomerun and `hdhomerun_config`, copyright Silicondust, under
LGPL-2.1-or-later; see the
[third-party notices](https://github.com/lferrarotti74/LibHdHomerun-Web/blob/main/THIRD_PARTY_NOTICES.md).

This project is not affiliated with or endorsed by Silicondust. HDHomeRun is a trademark of its owner.
