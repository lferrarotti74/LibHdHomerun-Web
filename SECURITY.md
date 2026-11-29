# Security Policy

## Supported versions

Only the latest released version receives fixes.

## Reporting a vulnerability

Please do **not** open a public issue. Use GitHub's private reporting instead:
**Security** tab of this repository, then **Report a vulnerability**.

Include the affected version (shown in the web UI footer), the steps to
reproduce and the impact.

## Deployment model

This project is meant for a **trusted local network**.

- The web UI has no user login: anyone who can reach it can view and restart
  devices.
- `API_SERVICE_KEY` protects direct calls to the API only. It is read by the
  servers at runtime and is not sent to the browser.
- The API allows all CORS origins.
- Do not expose either port to the internet. If you need remote access, use a
  VPN or an authenticating reverse proxy.
