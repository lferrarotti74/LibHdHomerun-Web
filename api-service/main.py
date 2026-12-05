import asyncio
from typing import List, Dict, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, Request
from fastapi.responses import JSONResponse
from sse_starlette.sse import EventSourceResponse

import lineup_store
from libhdhomerun_api import HDHomeRunCLI
from fastapi.middleware.cors import CORSMiddleware

import json
import logging
import os
import re
import time
from datetime import datetime, timezone

# Accepted input. Values end up in URLs and in hdhomerun_config arguments, so a device
# is a device id, an IPv4 address or a plain hostname, and nothing else.
HOST_PATTERN = r"^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$"
WORD_PATTERN = r"^[A-Za-z0-9_-]{1,32}$"

# Uvicorn's logger, so that messages reach the container log
logger = logging.getLogger("uvicorn.error")

app = FastAPI()
cli = HDHomeRunCLI()
API_SERVICE_KEY = os.getenv("API_SERVICE_KEY", "")

@app.middleware("http")
async def api_key_middleware(request: Request, call_next):
    # Enforce API key if configured, but allow health/readiness without a key
    if not API_SERVICE_KEY:
        return await call_next(request)
    path = request.url.path
    if path in ("/health", "/readiness"):
        return await call_next(request)
    req_key = request.query_params.get("api_key") or request.headers.get("X-API-Key")
    if req_key != API_SERVICE_KEY:
        return JSONResponse(status_code=401, content={"error": "unauthorized"})
    return await call_next(request)

@app.get("/health")
async def health():
    return {"status": "ok"}

@app.get("/devices")
async def list_devices(ip: Optional[str] = Query(None, pattern=HOST_PATTERN)):
    try:
        devices = await cli.discover(ip=ip)
        return {"devices": devices}
    except Exception as e:
        # Should not generally happen because discover returns [] on errors
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/status")
async def tuner_status(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        status = await cli.get_tuner_status(device, tuner)
        return status
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.post("/tuner/channel")
async def set_channel(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0), channel: str = Query(...)):
    try:
        out = await cli.set_channel(device, tuner, channel)
        return {"result": out}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/events/sse")
async def events_sse(
    device: str = Query(..., pattern=HOST_PATTERN),
    tuner: int = 0,
    interval: float = Query(1.0, ge=0.5, le=60),
):
    async def event_generator():
        while True:
            try:
                status = await cli.get_tuner_status(device, tuner)
                yield {
                    "event": "tuner_status",
                    "id": None,
                    "retry": 1500,
                    "data": json.dumps(status),
                }
            except Exception as e:
                yield {
                    "event": "error",
                    "data": json.dumps({"error": str(e)})
                }
            await asyncio.sleep(interval)
    return EventSourceResponse(event_generator())

@app.websocket("/ws/tuner")
async def ws_tuner(websocket: WebSocket):
    # API key check for WebSocket handshake
    if API_SERVICE_KEY:
        req_key = websocket.query_params.get("api_key") or websocket.headers.get("X-API-Key")
        if req_key != API_SERVICE_KEY:
            await websocket.close(code=1008)
            return
    await websocket.accept()
    try:
        while True:
            # Expect messages like {"device": "12345678", "tuner": 0}
            msg = await websocket.receive_json()
            device = str(msg.get("device") or "")
            if not re.fullmatch(HOST_PATTERN, device):
                await websocket.send_json({"event": "error", "data": "invalid device"})
                continue
            tuner = int(msg.get("tuner", 0))
            status = await cli.get_tuner_status(device, tuner)
            await websocket.send_json({"event": "tuner_status", "data": status})
    except WebSocketDisconnect:
        pass
    except Exception as e:
        await websocket.send_json({"event": "error", "data": str(e)})
@app.get("/readiness")
async def readiness():
    result = await cli.readiness_check()
    status_code = 200 if result.get("ready") else 503
    return JSONResponse(status_code=status_code, content=result)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/sys/features")
async def sys_features(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        features = await cli.get_sys_features(device)
        return features
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/sys/hwmodel")
async def sys_hwmodel(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return {"hwmodel": await cli.get_sys_hwmodel(device)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/sys/model")
async def sys_model(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return {"model": await cli.get_sys_model(device)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/sys/version")
async def sys_version(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return {"version": await cli.get_sys_version(device)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/streaminfo")
async def tuner_streaminfo(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return await cli.get_tuner_streaminfo(device, tuner)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/lineup/json")
async def lineup_json(ip: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return await cli.get_lineup_json(ip)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/discover/json")
async def discover_json(ip: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return await cli.get_discover_json(ip)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/program")
async def tuner_program(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return {"program": await cli.get_tuner_program_current(device, tuner)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/lineup/network_id")
async def lineup_network_id(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return {"network_id": await cli.get_lineup_network_id(device)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/lineup/scan")
async def lineup_scan(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return {"scan": await cli.get_lineup_scan(device)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/lineup/scan/parsed")
async def lineup_scan_parsed(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return await cli.parse_lineup_scan(device)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/lineup/scan/sse")
async def lineup_scan_sse(ip: str = Query(..., pattern=HOST_PATTERN), interval: float = Query(2.0, ge=0.5, le=60)):
    # Reports progress only. A GET must not change the device: use POST /lineup/scan/start.
    async def event_generator():
        while True:
            try:
                parsed = await cli.parse_lineup_scan(ip)
                yield {"event": "progress", "data": json.dumps(parsed)}
                if parsed.get("state") in ("complete", "failed"):
                    yield {"event": "complete", "data": json.dumps(parsed)}
                    break
            except Exception as e:
                # Keep the stream alive: the device may report transient states during a scan
                yield {"event": "error", "data": json.dumps({"error": str(e)})}
            await asyncio.sleep(interval)
    return EventSourceResponse(event_generator())

async def current_lineup(ip: str):
    device_id = str((await cli.get_discover_json(ip))["data"]["DeviceID"])
    channels = lineup_store.channel_map((await cli.get_lineup_json(ip))["data"])
    return device_id, channels

# The device page refreshes every few seconds: reuse a comparison for a while
CHANGES_TTL = 30
changes_cache: Dict[str, tuple] = {}

def save_lineup(device_id: str, channels: Dict[str, str]) -> str:
    saved_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    lineup_store.save(device_id, channels, saved_at)
    changes_cache.clear()
    logger.info("Saved the channel list of device %s: %d channels", device_id, len(channels))
    return saved_at

@app.post("/lineup/snapshot")
async def lineup_snapshot(ip: str = Query(..., pattern=HOST_PATTERN)):
    try:
        # A list read during a scan is partial: keep the one already saved
        if (await cli.parse_lineup_scan(ip)).get("state") == "running":
            return JSONResponse(status_code=409, content={"error": "scan running"})
        device_id, channels = await current_lineup(ip)
        if not channels:
            return JSONResponse(status_code=409, content={"error": "empty lineup"})
        return {"saved_at": save_lineup(device_id, channels), "channels": len(channels)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/lineup/changes")
async def lineup_changes(ip: str = Query(..., pattern=HOST_PATTERN)):
    cached = changes_cache.get(ip)
    if cached and time.monotonic() - cached[0] < CHANGES_TTL:
        return cached[1]
    try:
        device_id, channels = await current_lineup(ip)
        saved = lineup_store.load(device_id)
        state = (await cli.parse_lineup_scan(ip)).get("state")
        if state == "running":
            return {"available": False, "reason": "scan_running"}
        if not saved:
            # First visit: this list is what a later scan is compared with
            if state == "complete" and channels:
                save_lineup(device_id, channels)
            return {"available": False, "reason": "no_snapshot", "after": len(channels)}
        if state != "complete":
            return {"available": False, "reason": "scan_not_complete", "after": len(channels)}
        result = {
            "available": True,
            "saved_at": saved["saved_at"],
            "before": len(saved["channels"]),
            "after": len(channels),
            **lineup_store.compare(saved["channels"], channels),
            "lines": lineup_store.diff_lines(saved["channels"], channels),
        }
        changes_cache[ip] = (time.monotonic(), result)
        return result
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.post("/lineup/scan/start")
async def lineup_scan_start(ip: str = Query(..., pattern=HOST_PATTERN), source: Optional[str] = Query("Antenna", pattern=WORD_PATTERN)):
    try:
        return await cli.start_lineup_scan_http(ip, source)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.post("/sys/restart/wait")
async def sys_restart_wait(device: str = Query(..., pattern=HOST_PATTERN), target: Optional[str] = Query("self", pattern=WORD_PATTERN), timeout: int = Query(60, ge=1, le=120), interval: float = Query(2.0, ge=0.5, le=10)):
    try:
        return await cli.restart_and_wait(device, target or "self", timeout=timeout, interval=interval)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/sys/copyright")
async def sys_copyright(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return {"copyright": await cli.get_sys_copyright(device)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/sys/debug")
async def sys_debug(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return {"debug": await cli.get_sys_debug(device)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/sys/dvbc_modulation")
async def sys_dvbc_modulation(device: str = Query(..., pattern=HOST_PATTERN)):
    try:
        return {"dvbc_modulation": await cli.get_sys_dvbc_modulation(device)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.post("/sys/restart")
async def sys_restart_post(device: str = Query(..., pattern=HOST_PATTERN), target: Optional[str] = Query("self", pattern=WORD_PATTERN)):
    try:
        result = await cli.set_sys_restart(device, target)
        return {"result": result}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/channel")
async def tuner_channel(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return {"channel": await cli.get_tuner_channel(device, tuner)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/channelmap")
async def tuner_channelmap(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return {"channelmap": await cli.get_tuner_channelmap(device, tuner)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/debug")
async def tuner_debug(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return {"debug": await cli.get_tuner_debug(device, tuner)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/filter")
async def tuner_filter(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return {"filter": await cli.get_tuner_filter(device, tuner)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/lockkey")
async def tuner_lockkey(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return {"lockkey": await cli.get_tuner_lockkey(device, tuner)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/plpinfo")
async def tuner_plpinfo(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return {"plpinfo": await cli.get_tuner_plpinfo(device, tuner)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/target")
async def tuner_target(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0)):
    try:
        return {"target": await cli.get_tuner_target(device, tuner)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/vchannel")
async def tuner_vchannel(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0), vchannel: Optional[str] = Query(None)):
    try:
        return {"vchannel": await cli.get_tuner_vchannel(device, tuner, vchannel)}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/tuner/program/by_vchannel")
async def tuner_program_by_vchannel(device: str = Query(..., pattern=HOST_PATTERN), tuner: int = Query(0), vchannel: int = Query(...)):
    try:
        return await cli.get_program_by_vchannel(device, tuner, vchannel)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})