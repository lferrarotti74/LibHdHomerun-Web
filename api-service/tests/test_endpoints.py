import asyncio

import pytest
from fastapi.testclient import TestClient

import main

DEVICE = "192.0.2.1"

# method, url, name of the HDHomeRunCLI method, key wrapping the result (None: returned as it is)
ENDPOINTS = [
    ("get", "/devices", "discover", "devices"),
    ("get", f"/tuner/status?device={DEVICE}", "get_tuner_status", None),
    ("post", f"/tuner/channel?device={DEVICE}&channel=auto:1", "set_channel", "result"),
    ("get", f"/sys/features?device={DEVICE}", "get_sys_features", None),
    ("get", f"/sys/hwmodel?device={DEVICE}", "get_sys_hwmodel", "hwmodel"),
    ("get", f"/sys/model?device={DEVICE}", "get_sys_model", "model"),
    ("get", f"/sys/version?device={DEVICE}", "get_sys_version", "version"),
    ("get", f"/sys/copyright?device={DEVICE}", "get_sys_copyright", "copyright"),
    ("get", f"/sys/debug?device={DEVICE}", "get_sys_debug", "debug"),
    ("get", f"/sys/dvbc_modulation?device={DEVICE}", "get_sys_dvbc_modulation", "dvbc_modulation"),
    ("post", f"/sys/restart?device={DEVICE}", "set_sys_restart", "result"),
    ("post", f"/sys/restart/wait?device={DEVICE}", "restart_and_wait", None),
    ("get", f"/tuner/streaminfo?device={DEVICE}", "get_tuner_streaminfo", None),
    ("get", f"/lineup/json?ip={DEVICE}", "get_lineup_json", None),
    ("get", f"/discover/json?ip={DEVICE}", "get_discover_json", None),
    ("get", f"/tuner/program?device={DEVICE}", "get_tuner_program_current", "program"),
    ("get", f"/lineup/network_id?device={DEVICE}", "get_lineup_network_id", "network_id"),
    ("get", f"/lineup/scan?device={DEVICE}", "get_lineup_scan", "scan"),
    ("get", f"/lineup/scan/parsed?device={DEVICE}", "parse_lineup_scan", None),
    ("post", f"/lineup/scan/start?ip={DEVICE}", "start_lineup_scan_http", None),
    ("get", f"/tuner/channel?device={DEVICE}", "get_tuner_channel", "channel"),
    ("get", f"/tuner/channelmap?device={DEVICE}", "get_tuner_channelmap", "channelmap"),
    ("get", f"/tuner/debug?device={DEVICE}", "get_tuner_debug", "debug"),
    ("get", f"/tuner/filter?device={DEVICE}", "get_tuner_filter", "filter"),
    ("get", f"/tuner/lockkey?device={DEVICE}", "get_tuner_lockkey", "lockkey"),
    ("get", f"/tuner/plpinfo?device={DEVICE}", "get_tuner_plpinfo", "plpinfo"),
    ("get", f"/tuner/target?device={DEVICE}", "get_tuner_target", "target"),
    ("get", f"/tuner/vchannel?device={DEVICE}", "get_tuner_vchannel", "vchannel"),
    ("get", f"/tuner/program/by_vchannel?device={DEVICE}&vchannel=40", "get_program_by_vchannel", None),
]


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "API_SERVICE_KEY", "")
    return TestClient(main.app)


def fake(monkeypatch, name, result=None, error=None):
    async def call(*args, **kwargs):
        if error:
            raise error
        return result

    monkeypatch.setattr(main.cli, name, call)


@pytest.mark.parametrize("method, url, name, key", ENDPOINTS)
def test_endpoint_returns_the_device_result(client, monkeypatch, method, url, name, key):
    fake(monkeypatch, name, result={"value": "x"})
    response = client.request(method, url)
    assert response.status_code == 200
    assert response.json() == ({key: {"value": "x"}} if key else {"value": "x"})


@pytest.mark.parametrize("method, url, name, key", ENDPOINTS)
def test_endpoint_reports_a_device_error(client, monkeypatch, method, url, name, key):
    fake(monkeypatch, name, error=RuntimeError("no device"))
    response = client.request(method, url)
    assert response.status_code == 500
    assert response.json() == {"error": "no device"}


@pytest.mark.parametrize("ready, status", [(True, 200), (False, 503)])
def test_readiness_status_code(client, monkeypatch, ready, status):
    fake(monkeypatch, "readiness_check", result={"ready": ready})
    assert client.get("/readiness").status_code == status


def first_event(response):
    async def read():
        return await anext(response.body_iterator)

    return asyncio.run(read())


@pytest.mark.parametrize("error, event", [(None, "tuner_status"), (RuntimeError("busy"), "error")])
def test_tuner_events(monkeypatch, error, event):
    fake(monkeypatch, "get_tuner_status", result={"lock": "8vsb"}, error=error)
    # The stream never ends, so read it directly instead of through the test client
    response = asyncio.run(main.events_sse(DEVICE, 0, 1.0))
    assert first_event(response)["event"] == event


def test_scan_stream_survives_a_device_error(monkeypatch):
    fake(monkeypatch, "parse_lineup_scan", error=RuntimeError("busy"))
    response = asyncio.run(main.lineup_scan_sse(DEVICE, 2.0))
    assert first_event(response)["event"] == "error"


def test_websocket_status_and_invalid_device(client, monkeypatch):
    fake(monkeypatch, "get_tuner_status", result={"lock": "8vsb"})
    with client.websocket_connect("/ws/tuner") as ws:
        ws.send_json({"device": "--help"})
        assert ws.receive_json() == {"event": "error", "data": "invalid device"}
        ws.send_json({"device": DEVICE, "tuner": 1})
        assert ws.receive_json() == {"event": "tuner_status", "data": {"lock": "8vsb"}}


def test_websocket_reports_a_device_error(client, monkeypatch):
    fake(monkeypatch, "get_tuner_status", error=RuntimeError("no device"))
    with client.websocket_connect("/ws/tuner") as ws:
        ws.send_json({"device": DEVICE})
        assert ws.receive_json() == {"event": "error", "data": "no device"}


def test_websocket_requires_the_api_key(monkeypatch):
    monkeypatch.setattr(main, "API_SERVICE_KEY", "secret")
    client = TestClient(main.app)
    with pytest.raises(main.WebSocketDisconnect) as closed:
        with client.websocket_connect("/ws/tuner"):
            pass
    assert closed.value.code == 1008
    with client.websocket_connect("/ws/tuner", headers={"X-API-Key": "secret"}):
        pass
    assert client.get("/sys/model?device=a", headers={"X-API-Key": "wrong"}).status_code == 401
    fake(monkeypatch, "get_sys_model", result="m")
    assert client.get("/sys/model?device=a", headers={"X-API-Key": "secret"}).status_code == 200


def test_tuner_events_report_a_device_error_and_go_on(monkeypatch):
    fake(monkeypatch, "get_tuner_status", error=RuntimeError("no device"))
    waits = []

    async def no_wait(seconds):
        waits.append(seconds)

    monkeypatch.setattr(main.asyncio, "sleep", no_wait)

    async def two_events():
        response = await main.events_sse(DEVICE, 0, 1.0)
        events = response.body_iterator
        try:
            return [await anext(events), await anext(events)]
        finally:
            await events.aclose()

    error = {"event": "error", "data": '{"error": "no device"}'}
    assert asyncio.run(two_events()) == [error, error]
    assert waits == [1.0]
