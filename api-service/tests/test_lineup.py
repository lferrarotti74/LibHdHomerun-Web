import json

import pytest
from fastapi.testclient import TestClient

import lineup_store
import main

IP = "192.0.2.1"
BEFORE = [{"GuideNumber": "1", "GuideName": "One"}, {"GuideNumber": "2", "GuideName": "Two"},
          {"GuideNumber": "10", "GuideName": "Ten"}]


@pytest.fixture
def device(monkeypatch, tmp_path):
    """A fake device whose lineup and scan state the test can change."""
    state = {"id": "1234ABCD", "lineup": BEFORE, "scan": "complete"}

    async def discover(ip):
        return {"data": {"DeviceID": state["id"]}}

    async def lineup(ip):
        return {"data": state["lineup"]}

    async def parse(ip):
        return {"state": state["scan"]}

    monkeypatch.setenv("LINEUP_DIR", str(tmp_path))
    main.changes_cache.clear()
    monkeypatch.setattr(main, "API_SERVICE_KEY", "")
    monkeypatch.setattr(main.cli, "get_discover_json", discover)
    monkeypatch.setattr(main.cli, "get_lineup_json", lineup)
    monkeypatch.setattr(main.cli, "parse_lineup_scan", parse)
    return state


@pytest.fixture
def client():
    return TestClient(main.app)


def save(client):
    return client.post(f"/lineup/snapshot?ip={IP}")


def changes(client):
    return client.get(f"/lineup/changes?ip={IP}").json()


def test_the_first_visit_saves_the_list(device, client):
    assert changes(client) == {"available": False, "reason": "no_snapshot", "after": 3}
    result = changes(client)
    assert result["available"] is True
    assert result["lines"] == []


def test_an_unfinished_scan_is_not_saved_on_a_visit(device, client):
    device["scan"] = "failed"
    assert changes(client)["after"] == 3
    assert lineup_store.load("1234ABCD") is None


def test_changes_after_a_scan(device, client):
    assert save(client).json()["channels"] == 3
    device["lineup"] = [{"GuideNumber": "1", "GuideName": "Uno"}, {"GuideNumber": "10", "GuideName": "Ten"},
                        {"GuideNumber": "3", "GuideName": "Three"}]
    result = changes(client)
    assert result["available"] is True
    assert (result["before"], result["after"]) == (3, 3)
    assert result["added"] == [{"number": "3", "name": "Three"}]
    assert result["removed"] == [{"number": "2", "name": "Two"}]
    assert result["renamed"] == [{"number": "1", "from": "One", "name": "Uno"}]


@pytest.mark.parametrize("state", ["running", "failed"])
def test_an_unfinished_scan_is_not_compared(device, client, state):
    save(client)
    device["scan"] = state
    reason = "scan_running" if state == "running" else "scan_not_complete"
    assert changes(client)["reason"] == reason


@pytest.mark.parametrize("change", [{"lineup": []}, {"scan": "running"}])
def test_a_good_list_is_not_overwritten(device, client, change):
    save(client)
    device.update(change)
    assert save(client).status_code == 409
    assert len(lineup_store.load("1234ABCD")["channels"]) == 3


def test_device_id_cannot_leave_the_folder(device, client, tmp_path):
    device["id"] = "../../evil"
    assert save(client).status_code == 500
    assert list(tmp_path.iterdir()) == []


def test_device_errors_are_reported(device, client, monkeypatch):
    async def broken(ip):
        raise RuntimeError("no device")

    monkeypatch.setattr(main.cli, "get_discover_json", broken)
    assert save(client).json() == {"error": "no device"}
    assert client.get(f"/lineup/changes?ip={IP}").status_code == 500


def test_comparison_is_reused_until_a_new_list_is_saved(device, client):
    save(client)
    assert changes(client)["after"] == 3
    device["lineup"] = BEFORE[:1]
    assert changes(client)["after"] == 3
    save(client)
    assert changes(client)["after"] == 1


def test_diff_lines_show_changes_with_context():
    before = {str(n): f"c{n}" for n in range(1, 11)}
    after = {**before, "5": "new5"}
    del after["10"]
    lines = lineup_store.diff_lines(before, after, context=1)
    assert [(line["op"], line["number"]) for line in lines] == [
        ("gap", ""), (" ", "4"), ("-", "5"), ("+", "5"), (" ", "6"), ("gap", ""), (" ", "9"), ("-", "10")]


def test_channels_are_sorted_by_number():
    after = {"10.1": "c", "2": "a", "10": "b"}
    assert [c["number"] for c in lineup_store.compare({}, after)["added"]] == ["2", "10", "10.1"]


def test_each_save_is_logged(device, client, caplog):
    with caplog.at_level("INFO", logger="uvicorn.error"):
        changes(client)
    assert "Saved the channel list of device" in caplog.text
    assert "3 channels" in caplog.text
