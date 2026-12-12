"""A thinned-out position history of a car, kept longer than the recorder keeps it.

Home Assistant's recorder deletes states after ``purge_keep_days`` and cannot thin
them out. This module keeps its own, much smaller history: a position is stored
only when the car moved or changed place, so a year of driving stays small.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from contextlib import closing
from dataclasses import dataclass
from datetime import timedelta
from functools import partial
import logging
import math
from pathlib import Path
import sqlite3
from typing import Any

from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, HomeAssistant, State, callback
from homeassistant.helpers.event import (
    EventStateChangedData,
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.util import dt as dt_util

_LOGGER = logging.getLogger(__name__)

# A position is kept when the car moved at least this far since the last one kept...
MIN_DISTANCE_M = 25.0
# ...and at least this long ago; a change of place (home, not_home, a zone) is always kept.
MIN_INTERVAL_S = 10.0

PURGE_EVERY = timedelta(hours=24)
DEFAULT_LIMIT = 5000
MAX_LIMIT = 20000

_SCHEMA = """
CREATE TABLE IF NOT EXISTS points (
    ts REAL PRIMARY KEY,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    place TEXT
);
"""


@dataclass(frozen=True)
class Point:
    """One position of the car."""

    ts: float
    lat: float
    lon: float
    place: str | None = None


def distance_m(a: Point, b: Point) -> float:
    """Distance between two points, in metres (haversine)."""
    p1, p2 = math.radians(a.lat), math.radians(b.lat)
    dp = p2 - p1
    dl = math.radians(b.lon - a.lon)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * 6371000.0 * math.asin(min(1.0, math.sqrt(h)))


def should_record(last: Point | None, new: Point) -> bool:
    """Whether a new position is worth keeping after the last one kept."""
    if last is None:
        return True
    if new.ts < last.ts:
        return False
    if new.place != last.place:
        return True
    if new.ts - last.ts < MIN_INTERVAL_S:
        return False
    return distance_m(last, new) >= MIN_DISTANCE_M


def point_from_state(state: State | None) -> Point | None:
    """Return the position in a device tracker state, if it has one."""
    if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
        return None
    lat = state.attributes.get("latitude")
    lon = state.attributes.get("longitude")
    if lat is None or lon is None:
        return None
    try:
        return Point(
            state.last_updated.timestamp(), float(lat), float(lon), state.state
        )
    except (TypeError, ValueError):
        return None


def thin(points: list[Point], last: Point | None = None) -> list[Point]:
    """Apply the recording rule to a list of positions (oldest first)."""
    kept: list[Point] = []
    for point in points:
        if should_record(last, point):
            kept.append(point)
            last = point
    return kept


def downsample(rows: list[tuple[float, float, float]], limit: int) -> list[tuple]:
    """At most ``limit`` rows, evenly spread, keeping the first and the last."""
    if limit < 2 or len(rows) <= limit:
        return rows
    step = (len(rows) - 1) / (limit - 1)
    picked = {round(i * step) for i in range(limit)}
    return [row for i, row in enumerate(rows) if i in picked]


class TrackStore:
    """The thinned history of one car, in a small SQLite file."""

    def __init__(self, path: Path) -> None:
        """Initialize the store; ``path`` is the database file."""
        self.path = path
        self._last: Point | None = None

    # --- blocking helpers, run in the executor ------------------------------

    def _connect(self) -> sqlite3.Connection:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.path)
        db.executescript(_SCHEMA)
        return db

    def _setup(self) -> Point | None:
        with closing(self._connect()) as db:
            row = db.execute(
                "SELECT ts, lat, lon, place FROM points ORDER BY ts DESC LIMIT 1"
            ).fetchone()
        return Point(*row) if row else None

    def _insert(self, points: list[Point]) -> None:
        with closing(self._connect()) as db, db:
            db.executemany(
                "INSERT OR REPLACE INTO points (ts, lat, lon, place) VALUES (?, ?, ?, ?)",
                [(p.ts, p.lat, p.lon, p.place) for p in points],
            )

    def _query(self, start: float, end: float, limit: int) -> dict[str, Any]:
        with closing(self._connect()) as db:
            rows = db.execute(
                "SELECT ts, lat, lon FROM points WHERE ts >= ? AND ts <= ? ORDER BY ts",
                (start, end),
            ).fetchall()
            oldest = db.execute("SELECT MIN(ts) FROM points").fetchone()[0]
        return {"points": downsample(rows, limit), "total": len(rows), "oldest": oldest}

    def _purge(self, before: float) -> int:
        with closing(self._connect()) as db, db:
            return db.execute("DELETE FROM points WHERE ts < ?", (before,)).rowcount

    def _count(self) -> int:
        with closing(self._connect()) as db:
            return db.execute("SELECT COUNT(*) FROM points").fetchone()[0]

    def _delete(self) -> None:
        for suffix in ("", "-journal", "-wal", "-shm"):
            Path(f"{self.path}{suffix}").unlink(missing_ok=True)

    # --- API for the event loop ---------------------------------------------

    async def async_setup(self, hass: HomeAssistant) -> None:
        """Create the file and remember the last position kept."""
        self._last = await hass.async_add_executor_job(self._setup)

    @property
    def last(self) -> Point | None:
        """The last position kept."""
        return self._last

    async def async_count(self, hass: HomeAssistant) -> int:
        """How many positions are stored."""
        return await hass.async_add_executor_job(self._count)

    async def async_add(self, hass: HomeAssistant, new: list[Point]) -> None:
        """Store positions already thinned out."""
        if new:
            await hass.async_add_executor_job(self._insert, new)
            self._last = (
                new[-1]
                if self._last is None
                else max(new[-1], self._last, key=lambda p: p.ts)
            )

    async def async_query(
        self, hass: HomeAssistant, start: float, end: float, limit: int = DEFAULT_LIMIT
    ) -> dict[str, Any]:
        """Positions between two timestamps, plus how far back the history goes."""
        return await hass.async_add_executor_job(
            self._query, start, end, min(max(limit, 2), MAX_LIMIT)
        )

    async def async_purge(self, hass: HomeAssistant, keep_days: int) -> int:
        """Delete positions older than ``keep_days``."""
        before = (dt_util.utcnow() - timedelta(days=keep_days)).timestamp()
        return await hass.async_add_executor_job(self._purge, before)

    async def async_delete(self, hass: HomeAssistant) -> None:
        """Remove the file."""
        self._last = None
        await hass.async_add_executor_job(self._delete)


async def async_backfill(
    hass: HomeAssistant, entity_id: str, days: int, after: Point | None = None
) -> list[Point]:
    """Positions the recorder still has, thinned out (empty if it has none).

    With ``after`` only the positions that follow that point are returned, thinned
    out from it.
    """
    if "recorder" not in hass.config.components:
        return []
    try:
        from homeassistant.components.recorder import get_instance, history  # noqa: PLC0415

        now = dt_util.utcnow()
        start = now - timedelta(days=days)
        if after is not None:
            start = max(start, dt_util.utc_from_timestamp(after.ts))
        states = await get_instance(hass).async_add_executor_job(
            partial(
                history.get_significant_states,
                hass,
                start,
                now,
                [entity_id],
                include_start_time_state=True,
                significant_changes_only=False,
            )
        )
    except Exception:
        _LOGGER.debug(
            "Could not read the recorder history of %s", entity_id, exc_info=True
        )
        return []
    points = [
        p
        for state in states.get(entity_id, [])
        if (p := point_from_state(state)) is not None
        and (after is None or p.ts > after.ts)
    ]
    return thin(points, after)


class TrackRecorder:
    """Follows the location tracker of a car and keeps its thinned-out positions."""

    def __init__(
        self,
        hass: HomeAssistant,
        store: TrackStore,
        entity_id: str,
        keep_days: int,
        fallback: str | None = None,
    ) -> None:
        """Initialize the recorder.

        ``fallback`` is another tracker of the car, used only while ``entity_id``
        has no position (gone, unavailable or without coordinates).
        """
        self.hass = hass
        self.store = store
        self.entity_id = entity_id
        self.fallback = fallback
        self.keep_days = keep_days
        self._lock = asyncio.Lock()
        self._unsubs: list[Callable[[], None]] = []

    async def async_run(self) -> None:
        """Open the store, import what the recorder has, then follow the tracker."""
        await self.store.async_setup(self.hass)
        # Everything the recorder has when the history is new; otherwise what came
        # after the last point kept (the tracker may also be a new one, when the car
        # is now read from another integration).
        points = await async_backfill(
            self.hass, self.entity_id, self.keep_days, self.store.last
        )
        if not points and self.fallback and self._position(self.entity_id) is None:
            points = await async_backfill(
                self.hass, self.fallback, self.keep_days, self.store.last
            )
        if points:
            _LOGGER.debug("Imported %s positions of %s", len(points), self.entity_id)
            await self.store.async_add(self.hass, points)
        await self.store.async_purge(self.hass, self.keep_days)
        trackers = [t for t in (self.entity_id, self.fallback) if t]
        self._unsubs = [
            async_track_state_change_event(self.hass, trackers, self._on_change),
            async_track_time_interval(self.hass, self._on_purge, PURGE_EVERY),
        ]
        # The tracker may have moved while the import ran: keep where it is now.
        await self._async_keep(
            self._position(self.entity_id) or self._position(self.fallback)
        )

    def _position(self, entity_id: str | None) -> Point | None:
        """Where a tracker says the car is now."""
        if not entity_id:
            return None
        return point_from_state(self.hass.states.get(entity_id))

    @callback
    def async_stop(self) -> None:
        """Stop following the tracker."""
        while self._unsubs:
            self._unsubs.pop()()

    async def _async_keep(self, point: Point | None) -> None:
        async with self._lock:
            if point is not None and should_record(self.store.last, point):
                await self.store.async_add(self.hass, [point])

    @callback
    def _on_change(self, event: Event[EventStateChangedData]) -> None:
        point = point_from_state(event.data["new_state"])
        if (
            event.data["entity_id"] == self.fallback
            and self._position(self.entity_id) is not None
        ):
            return  # the chosen tracker is working
        if event.data["entity_id"] == self.entity_id and point is None:
            point = self._position(self.fallback)
        if point is not None:
            self.hass.async_create_background_task(
                self._async_keep(point), f"tesla_dashboard track {self.entity_id}"
            )

    async def _on_purge(self, _now: Any) -> None:
        await self.store.async_purge(self.hass, self.keep_days)
