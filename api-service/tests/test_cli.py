import asyncio
import itertools
import time

import pytest

import libhdhomerun_api
from libhdhomerun_api import HDHomeRunCLI

DEVICE = "192.0.2.1"


class Process:
    def __init__(self, returncode=0, stdout=b"", stderr=b"", hang=False):
        self.returncode, self.out, self.err, self.hang = returncode, stdout, stderr, hang
        self.killed = False

    async def communicate(self):
        if self.hang:
            await asyncio.Event().wait()
        return self.out, self.err

    def kill(self):
        self.killed = True


def spawns(monkeypatch, process):
    """Replaces process creation and records each command line."""
    commands = []

    async def spawn(*args, **kwargs):
        commands.append(args)
        return process

    monkeypatch.setattr(libhdhomerun_api.asyncio, "create_subprocess_exec", spawn)
    return commands


def test_binary_prefers_an_existing_absolute_path(tmp_path, monkeypatch):
    binary = tmp_path / "hdhomerun_config"
    binary.write_text("")
    monkeypatch.delenv("HDHOMERUN_BIN", raising=False)
    assert HDHomeRunCLI(str(binary)).binary == str(binary)
    monkeypatch.setenv("HDHOMERUN_BIN", str(binary))
    assert HDHomeRunCLI().binary == str(binary)


def test_run_returns_output(monkeypatch):
    commands = spawns(monkeypatch, Process(stdout=b"out"))
    cli = HDHomeRunCLI()
    assert asyncio.run(cli._run(["a", "b"])) == "out"
    assert commands == [(cli.binary, "a", "b")]


def test_run_raises_on_failure(monkeypatch):
    spawns(monkeypatch, Process(returncode=1, stderr=b"bad\n"))
    call = HDHomeRunCLI()._run([])
    with pytest.raises(RuntimeError, match="hdhomerun_config error: bad"):
        asyncio.run(call)


def test_run_kills_a_hung_process(monkeypatch):
    process = Process(hang=True)
    spawns(monkeypatch, process)
    call = HDHomeRunCLI()._run([], timeout=0.01)
    with pytest.raises(asyncio.TimeoutError):
        asyncio.run(call)
    assert process.killed


@pytest.mark.parametrize("hang, timed_out", [(False, False), (True, True)])
def test_run_raw(monkeypatch, hang, timed_out):
    spawns(monkeypatch, Process(stdout=b"out", hang=hang))
    result = asyncio.run(HDHomeRunCLI()._run_raw([], timeout=0.01))
    assert result["timeout"] is timed_out


@pytest.mark.parametrize("process, expected", [
    (Process(stdout=b"hdhomerun device 1234ABCD found at 192.0.2.1\nnoise\n"), [{"id": "1234ABCD", "ip": DEVICE}]),
    (Process(returncode=1), []),
    (Process(hang=True), []),
])
def test_discover(monkeypatch, process, expected):
    spawns(monkeypatch, process)
    cli = HDHomeRunCLI()
    raw = cli._run_raw
    monkeypatch.setattr(cli, "_run_raw", lambda args: raw(args, timeout=0.01))
    assert asyncio.run(cli.discover(ip=DEVICE)) == expected


@pytest.mark.parametrize("name, args, command", [
    ("set_channel", (0, "auto:1"), ["set", "/tuner0/channel", "auto:1"]),
    ("get_sys_hwmodel", (), ["get", "/sys/hwmodel"]),
    ("get_sys_model", (), ["get", "/sys/model"]),
    ("get_sys_version", (), ["get", "/sys/version"]),
    ("get_lineup_network_id", (), ["get", "/lineup/network_id"]),
    ("get_lineup_scan", (), ["get", "/lineup/scan"]),
    ("get_sys_copyright", (), ["get", "/sys/copyright"]),
    ("get_sys_debug", (), ["get", "/sys/debug"]),
    ("get_sys_dvbc_modulation", (), ["get", "/sys/dvbc_modulation"]),
    ("get_sys_restart", ("tuner",), ["get", "/sys/restart", "tuner"]),
    ("set_sys_restart", (None,), ["set", "/sys/restart", "self"]),
    ("get_tuner_channel", (1,), ["get", "/tuner1/channel"]),
    ("get_tuner_channelmap", (1,), ["get", "/tuner1/channelmap"]),
    ("get_tuner_debug", (1,), ["get", "/tuner1/debug"]),
    ("get_tuner_filter", (1,), ["get", "/tuner1/filter"]),
    ("get_tuner_lockkey", (1,), ["get", "/tuner1/lockkey"]),
    ("get_tuner_plpinfo", (1,), ["get", "/tuner1/plpinfo"]),
    ("get_tuner_target", (1,), ["get", "/tuner1/target"]),
    ("get_tuner_vchannel", (1, "40"), ["get", "/tuner1/vchannel", "40"]),
    ("get_tuner_program_current", (1,), ["get", "/tuner1/program"]),
])
def test_device_commands(monkeypatch, name, args, command):
    commands = spawns(monkeypatch, Process(stdout=b" value \n"))
    cli = HDHomeRunCLI()
    result = asyncio.run(getattr(cli, name)(DEVICE, *args))
    assert commands == [(cli.binary, DEVICE, *command)]
    assert result.strip() == "value"


def test_tuner_status_and_features(monkeypatch):
    spawns(monkeypatch, Process(stdout=b"ch=8vsb:1 lock=8vsb\nss=100 junk\n"))
    status = asyncio.run(HDHomeRunCLI().get_tuner_status(DEVICE, 0))
    assert status == {"ch": "8vsb:1", "lock": "8vsb", "ss": "100"}
    spawns(monkeypatch, Process(stdout=b"channelmap: us-bcast us-cable\nnoise\n"))
    features = asyncio.run(HDHomeRunCLI().get_sys_features(DEVICE))
    assert features == {"channelmap": ["us-bcast", "us-cable"]}


@pytest.mark.parametrize("vchannel, name", [(40, "Boing"), (99, None)])
def test_program_by_vchannel(monkeypatch, vchannel, name):
    spawns(monkeypatch, Process(stdout=b"program=1\n2124: 40 Boing\n"))
    result = asyncio.run(HDHomeRunCLI().get_program_by_vchannel(DEVICE, 0, vchannel))
    assert (result["vchannel"], result["name"]) == (vchannel, name)


def test_program_by_vchannel_error(monkeypatch):
    spawns(monkeypatch, Process(returncode=1, stderr=b"bad"))
    result = asyncio.run(HDHomeRunCLI().get_program_by_vchannel(DEVICE, 0, 40))
    assert result == {"error": "hdhomerun_config error: bad"}


@pytest.mark.parametrize("name", ["get_lineup_json", "get_discover_json"])
def test_device_json(monkeypatch, name):
    call = lambda: asyncio.run(getattr(HDHomeRunCLI(), name)(DEVICE))
    spawns(monkeypatch, Process(stdout=b'{"a": 1}'))
    assert call()["data"] == {"a": 1}
    spawns(monkeypatch, Process(stdout=b"<html>"))
    with pytest.raises(RuntimeError, match="parse error"):
        call()
    spawns(monkeypatch, Process(returncode=7, stderr=b"refused"))
    with pytest.raises(RuntimeError, match="fetch failed: refused"):
        call()


@pytest.mark.parametrize("exists, hang, ready, reason", [
    (False, False, False, "binary_missing_or_not_executable"),
    (True, True, False, "timeout_running_binary"),
    (True, False, True, None),
])
def test_readiness(tmp_path, monkeypatch, exists, hang, ready, reason):
    binary = tmp_path / "hdhomerun_config"
    if exists:
        binary.write_text("")
        binary.chmod(0o700)
    spawns(monkeypatch, Process(hang=hang))
    cli = HDHomeRunCLI()
    cli.binary = str(binary)
    result = asyncio.run(cli.readiness_check(timeout=0.01))
    assert (result["ready"], result.get("reason")) == (ready, reason)


def restart(monkeypatch, set_error=None, model_error=None):
    cli = HDHomeRunCLI()
    # A fake clock, so that waiting takes no real time
    clock = itertools.count()
    monkeypatch.setattr(time, "time", lambda: next(clock))

    async def no_wait(_seconds):
        return None

    async def set_restart(device, target):
        if set_error:
            raise set_error
        return ""

    async def model(device):
        if model_error:
            raise model_error
        return "hdhomerun4_atsc"

    monkeypatch.setattr(libhdhomerun_api.asyncio, "sleep", no_wait)
    monkeypatch.setattr(cli, "set_sys_restart", set_restart)
    monkeypatch.setattr(cli, "get_sys_model", model)
    return asyncio.run(cli.restart_and_wait(DEVICE, timeout=3))


def test_restart_and_wait(monkeypatch):
    result = restart(monkeypatch)
    assert (result["ready"], result["model"]) == (True, "hdhomerun4_atsc")


@pytest.mark.parametrize("failure", ["set_error", "model_error"])
def test_restart_and_wait_reports_errors(monkeypatch, failure):
    result = restart(monkeypatch, **{failure: RuntimeError("gone")})
    assert (result["ready"], result["error"]) == (False, "gone")


def test_program_by_vchannel_skips_a_non_numeric_channel(monkeypatch):
    cli = HDHomeRunCLI()

    async def streaminfo(device, tuner):
        return {"programs": [{"vchannel": "x"}, {"vchannel": "40", "name": "News"}]}

    monkeypatch.setattr(cli, "get_tuner_streaminfo", streaminfo)
    assert asyncio.run(cli.get_program_by_vchannel(DEVICE, 0, 40))["name"] == "News"


def test_scan_parsing_ignores_words_without_a_value(monkeypatch):
    cli = HDHomeRunCLI()

    async def scan(device):
        return "noise state=complete"

    monkeypatch.setattr(cli, "get_lineup_scan", scan)
    assert asyncio.run(cli.parse_lineup_scan(DEVICE))["state"] == "complete"
