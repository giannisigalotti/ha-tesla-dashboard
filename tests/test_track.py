"""Tests for the thinned-out position history."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.tesla_dashboard.const import DOMAIN
from custom_components.tesla_dashboard.track import (
    Point,
    TrackStore,
    async_backfill,
    distance_m,
    downsample,
    should_record,
    thin,
)

from .conftest import FLEET_VIN, Sources

HOME = (41.9000, 12.5000)


def _point(ts: float, north_m: float = 0.0, place: str = "not_home") -> Point:
    """A point ``north_m`` metres north of HOME (1 degree is about 111 km)."""
    return Point(ts, HOME[0] + north_m / 111_195, HOME[1], place)


def test_distance() -> None:
    """The haversine distance is about right."""
    assert distance_m(_point(0), _point(0, 1000)) == pytest.approx(1000, rel=0.01)
    assert distance_m(_point(0), _point(0)) == 0


def test_should_record_rules() -> None:
    """A position is kept when the car moved enough, after enough time, or changed place."""
    first = _point(1000)
    assert should_record(None, first)
    assert not should_record(first, _point(1030, 5))  # parked, GPS jitter
    assert not should_record(first, _point(1003, 500))  # too soon
    assert should_record(first, _point(1030, 40))  # moved
    assert should_record(first, _point(1001, 0, "home"))  # changed place
    assert not should_record(first, _point(900, 500))  # older than the last one


def test_thin_keeps_only_movement() -> None:
    """A parked car stores nothing; a drive stores a point every 25 m or so."""
    parked = [_point(1000 + 60 * i, (i % 2) * 3) for i in range(100)]
    assert len(thin(parked)) == 1
    drive = [_point(5000 + 10 * i, 30 * i) for i in range(50)]
    assert len(thin(drive)) == 50
    assert len(thin(drive, last=drive[0])) == 49


def test_downsample() -> None:
    """At most ``limit`` rows come out, first and last included."""
    rows = [(float(i), 0.0, 0.0) for i in range(1000)]
    out = downsample(rows, 100)
    assert len(out) == 100
    assert out[0] == rows[0]
    assert out[-1] == rows[-1]
    assert downsample(rows[:10], 100) == rows[:10]


async def test_store_roundtrip(hass: HomeAssistant, tmp_path: Path) -> None:
    """Points are stored, queried by range, purged and deleted."""
    store = TrackStore(tmp_path / "t.db")
    await store.async_setup(hass)
    now = dt_util.utcnow().timestamp()
    points = [_point(now - 86400 * d, 100 * d) for d in (400, 40, 3, 1)]
    await store.async_add(hass, points)

    result = await store.async_query(hass, now - 86400 * 10, now)
    assert [row[0] for row in result["points"]] == [now - 86400 * 3, now - 86400]
    assert result["total"] == 2
    assert result["oldest"] == now - 86400 * 400

    assert await store.async_purge(hass, 365) == 1
    result = await store.async_query(hass, 0, now)
    assert result["total"] == 3

    # A second store on the same file sees the last point kept.
    again = TrackStore(tmp_path / "t.db")
    await again.async_setup(hass)
    assert again.last is not None
    assert again.last.ts == now - 86400

    await store.async_delete(hass)
    assert not (tmp_path / "t.db").exists()


async def test_backfill_without_recorder(hass: HomeAssistant) -> None:
    """Without a recorder there is nothing to import, and nothing breaks."""
    assert await async_backfill(hass, "device_tracker.nobody", 30) == []


def _entry(options: dict | None = None) -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        title="Fleet car",
        unique_id=f"tesla_fleet:{FLEET_VIN}",
        data={"source": "tesla_fleet", "identifier": FLEET_VIN},
        options={"body": "model_3", "color": "red", **(options or {})},
    )


async def _track(client, entry_id: str, start: float, end: float) -> dict:
    await client.send_json_auto_id(
        {
            "type": "tesla_dashboard/track",
            "entry_id": entry_id,
            "start": start,
            "end": end,
        }
    )
    msg = await client.receive_json()
    assert msg["success"], msg
    return msg["result"]


async def test_car_history_follows_the_tracker(
    hass: HomeAssistant, sources: Sources, hass_ws_client, freezer
) -> None:
    """Positions of the tracker are kept thinned out and served by the WebSocket API."""
    entry = _entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)

    tracker = "device_tracker.test_model_3_location"
    start = dt_util.utcnow().timestamp()
    # Home, then a drive of 30 m steps, then the car parks with GPS jitter.
    for i, north in enumerate([0, 0, 40, 80, 120, 125, 126]):
        freezer.tick(timedelta(seconds=30))
        hass.states.async_set(
            tracker,
            "home" if i < 1 else "not_home",
            {"latitude": HOME[0] + north / 111_195, "longitude": HOME[1]},
        )
        await hass.async_block_till_done(wait_background_tasks=True)

    client = await hass_ws_client(hass)
    result = await _track(client, entry.entry_id, start, start + 3600)
    assert result["enabled"]
    # home, the change to not_home, and the three 40 m moves; the jitter is dropped
    assert len(result["points"]) == 5
    assert result["total"] == 5
    assert result["oldest"] is not None
    _ts, lat, lon = result["points"][-1]
    assert lat > HOME[0] and lon == HOME[1]

    # Another range has nothing, but the history is known to start before it.
    empty = await _track(client, entry.entry_id, start - 7200, start - 3600)
    assert empty["enabled"]
    assert empty["points"] == []

    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    database = Path(hass.config.path(".storage", f"{DOMAIN}_{entry.entry_id}_track.db"))
    assert not await hass.async_add_executor_job(database.exists)


async def test_history_can_be_turned_off(
    hass: HomeAssistant, sources: Sources, hass_ws_client
) -> None:
    """With zero days the car keeps no history and the card reads the recorder."""
    entry = _entry({"track_days": 0})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    client = await hass_ws_client(hass)
    result = await _track(client, entry.entry_id, 0, 10**10)
    assert result == {"enabled": False, "oldest": None, "points": [], "total": 0}

    await client.send_json_auto_id({"type": "tesla_dashboard/vehicles"})
    msg = await client.receive_json()
    assert msg["result"][0]["track_days"] == 0
    await hass.config_entries.async_remove(entry.entry_id)
