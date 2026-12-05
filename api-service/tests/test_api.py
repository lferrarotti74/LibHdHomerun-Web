import asyncio
import json

import pytest
from fastapi.testclient import TestClient

import libhdhomerun_api
import main


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "API_SERVICE_KEY", "")
    return TestClient(main.app)


@pytest.fixture
def starts(monkeypatch):
    """Records every lineup scan start sent to the device."""
    calls = []

    async def start(ip, source=None):
        calls.append((ip, source))
        return {"ok": True}

    monkeypatch.setattr(main.cli, "start_lineup_scan_http", start)
    return calls


def fake_states(monkeypatch, *states):
    remaining = list(states)

    async def parse(ip):
        return {"state": remaining.pop(0)}

    monkeypatch.setattr(main.cli, "parse_lineup_scan", parse)


def events(response):
    lines = response.text.splitlines()
    return [line.split(":", 1)[1].strip() for line in lines if line.startswith("event:")]


@pytest.mark.parametrize("end", ["complete", "failed"])
def test_scan_stream_reports_and_ends_without_starting_a_scan(client, starts, monkeypatch, end):
    async def no_wait(_seconds):
        return None

    monkeypatch.setattr(main.asyncio, "sleep", no_wait)
    fake_states(monkeypatch, "running", end)
    response = client.get("/lineup/scan/sse?ip=192.0.2.1")
    assert events(response) == ["progress", "progress", "complete"]
    assert starts == []


def test_scan_start_is_sent_once(client, starts):
    assert client.post("/lineup/scan/start?ip=192.0.2.1").status_code == 200
    assert starts == [("192.0.2.1", "Antenna")]


@pytest.mark.parametrize("url", [
    "/discover/json?ip=a.example/path",
    "/discover/json?ip=127.0.0.1:8000",
    "/sys/model?device=--help",
    "/lineup/scan/sse?ip=192.0.2.1&interval=0",
])
def test_invalid_input_is_rejected(client, url):
    assert client.get(url).status_code == 422


@pytest.mark.parametrize("query", ["timeout=999999", "interval=0", "target=a%20b"])
def test_restart_limits(client, query):
    assert client.post(f"/sys/restart/wait?device=192.0.2.1&{query}").status_code == 422


def test_api_key_is_required_when_set(monkeypatch):
    monkeypatch.setattr(main, "API_SERVICE_KEY", "secret")
    client = TestClient(main.app)
    assert client.get("/devices").status_code == 401
    assert client.get("/health").status_code == 200


def test_scan_start_fails_on_device_errors_and_does_not_hang(monkeypatch):
    seen = []

    class Process:
        returncode = 22

        async def communicate(self):
            return b"", b"curl: (22) error"

    async def spawn(*args, **kwargs):
        seen.extend(args)
        return Process()

    monkeypatch.setattr(libhdhomerun_api.asyncio, "create_subprocess_exec", spawn)
    result = asyncio.run(libhdhomerun_api.HDHomeRunCLI().start_lineup_scan_http("192.0.2.1"))
    assert result["ok"] is False
    assert "--fail" in seen
    assert "--max-time" in seen


def run_cli(monkeypatch, output, call):
    cli = libhdhomerun_api.HDHomeRunCLI()

    async def run(args, timeout=10):
        return output

    monkeypatch.setattr(cli, "_run", run)
    return asyncio.run(call(cli))


def test_parse_lineup_scan(monkeypatch):
    parsed = run_cli(monkeypatch, "state=running progress=8% found=129\n",
                     lambda cli: cli.parse_lineup_scan("192.0.2.1"))
    assert (parsed["state"], parsed["progress_percent"], parsed["found"]) == ("running", 8, 129)


def test_parse_streaminfo(monkeypatch):
    output = "2124: 40 Boing HD\nprogram 41 Cine HD\nprogram=42\n\nsomething else\ntsid=0x0001\nonid=0x013E\n"
    info = run_cli(monkeypatch, output, lambda cli: cli.get_tuner_streaminfo("192.0.2.1", 0))
    assert (info["tsid"], info["onid"]) == ("0x0001", "0x013E")
    assert json.dumps(info["programs"], sort_keys=True) == json.dumps([
        {"program": 2124, "service_id": 2124, "vchannel": 40, "name": "Boing HD", "raw": "2124: 40 Boing HD"},
        {"program": 41, "name": "Cine HD", "raw": "program 41 Cine HD"},
        {"program": 42, "name": "", "raw": "program=42"},
        {"raw": "something else"},
    ], sort_keys=True)


@pytest.mark.parametrize("line, expected", [
    ("2124:40 Boing HD", {"program": 2124, "service_id": 2124, "vchannel": 40, "name": "Boing HD"}),
    ("  7:  5   Rai   Uno  ", {"program": 7, "service_id": 7, "vchannel": 5, "name": "Rai   Uno"}),
    ("2124:\t40\tBoing", {"program": 2124, "service_id": 2124, "vchannel": 40, "name": "Boing"}),
    ("program   41    Cine HD", {"program": 41, "name": "Cine HD"}),
    ("program 41", {"program": 41, "name": ""}),
    ("program=42 Cine HD", {"program": 42, "name": "Cine HD"}),
    # Not a recognised format: kept as it is
    ("2124: 40", {}),
    ("program=x", {}),
    ("program= 42", {}),
    ("program41", {}),
])
def test_parse_program_line_formats(monkeypatch, line, expected):
    info = run_cli(monkeypatch, line, lambda cli: cli.get_tuner_streaminfo("192.0.2.1", 0))
    assert info["programs"] == [{**expected, "raw": line.strip()}]


@pytest.mark.parametrize("output, expected", [
    ("state=complete progress=100% found=322", ("complete", "100%", 100, 322)),
    ("state=running progress=x% found=y", ("running", "x%", None, None)),
    ("state=running progress=8", ("running", "8", None, None)),
    ("found=3 found=bad", (None, None, None, None)),
    ("", (None, None, None, None)),
])
def test_parse_lineup_scan_values(monkeypatch, output, expected):
    parsed = run_cli(monkeypatch, output, lambda cli: cli.parse_lineup_scan("192.0.2.1"))
    assert tuple(parsed[k] for k in ("state", "progress", "progress_percent", "found")) == expected


def test_streaminfo_of_an_idle_tuner_has_no_programs(monkeypatch):
    info = run_cli(monkeypatch, "none\n", lambda cli: cli.get_tuner_streaminfo("192.0.2.1", 0))
    assert info == {"programs": [], "tsid": None, "onid": None}
