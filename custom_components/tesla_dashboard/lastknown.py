"""Last known values of a car's entities, kept across restarts.

Some source integrations (Tesla Fleet, Teslemetry, Tessie) start empty when Home
Assistant restarts with the car asleep: most entities are "unknown" until the car is
awake during a refresh. The card shows these saved values, marked as old, in the
meantime.

A value is only saved once the car has answered (its "online" entity has a value):
before that some entities report made-up values (a front trunk "open" because there
is no data), which must never become the last known value.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from typing import Any

from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import (
    Event,
    EventStateChangedData,
    HomeAssistant,
    State,
    callback,
)
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.helpers.storage import Store

from .const import DOMAIN

STORAGE_VERSION = 1
# Changes are collected for this long before they are written to disk.
SAVE_DELAY = 120
# Attributes that are of no use to the card (and may be large).
SKIPPED_ATTRIBUTES = frozenset(
    {"entity_picture", "icon", "attribution", "restored", "supported_features"}
)


def storage_key(entry_id: str) -> str:
    """Name of the storage file of a car."""
    return f"{DOMAIN}_{entry_id}_known"


def is_known(state: State | None) -> bool:
    """Return whether a state holds a value (it is not unknown or unavailable)."""
    return state is not None and state.state not in (STATE_UNKNOWN, STATE_UNAVAILABLE)


class LastKnown:
    """Remember the last real state of some entities."""

    def __init__(
        self,
        hass: HomeAssistant,
        entry_id: str,
        groups: Iterable[tuple[str | None, Iterable[str]]],
    ) -> None:
        """Set up the memory of a car.

        ``groups`` are the entities of each source integration with the entity that
        tells whether the car answered (``None``: always trust the entities).
        """
        self._hass = hass
        self._probe_of: dict[str, str | None] = {}
        self._members: dict[str, list[str]] = {}
        for probe, entity_ids in groups:
            for entity_id in entity_ids:
                if entity_id != probe:
                    self._probe_of.setdefault(entity_id, probe)
            if probe:
                self._members.setdefault(probe, []).extend(
                    e for e in entity_ids if e != probe
                )
        self._entity_ids = sorted(
            set(self._probe_of) | {p for p in self._probe_of.values() if p}
        )
        self._store: Store[dict[str, dict[str, Any]]] = Store(
            hass, STORAGE_VERSION, storage_key(entry_id)
        )
        self._data: dict[str, dict[str, Any]] = {}

    @property
    def data(self) -> dict[str, dict[str, Any]]:
        """Entity id -> {"state", "attributes", "at"} (``at`` is an ISO time)."""
        return self._data

    async def async_start(self) -> Callable[[], None]:
        """Load what was saved, record the current states and follow the changes.

        Returns the function that stops following them.
        """
        saved = await self._store.async_load() or {}
        # Only entities the car still has.
        self._data = {k: v for k, v in saved.items() if k in self._entity_ids}
        for entity_id in self._probe_of:
            self._record(self._hass.states.get(entity_id))
        return async_track_state_change_event(
            self._hass, self._entity_ids, self._changed
        )

    @callback
    def _changed(self, event: Event[EventStateChangedData]) -> None:
        """Record a new state."""
        state = event.data["new_state"]
        if state is None:
            return
        if state.entity_id in self._members and is_known(state):
            # The car answered: what its entities say now is real.
            for entity_id in self._members[state.entity_id]:
                self._record(self._hass.states.get(entity_id))
        self._record(state)

    def _record(self, state: State | None) -> None:
        """Keep the state when it holds a value and the car has answered."""
        if (
            state is None
            or not is_known(state)
            or state.entity_id not in self._probe_of
        ):
            return
        probe = self._probe_of.get(state.entity_id)
        if probe and not is_known(self._hass.states.get(probe)):
            return
        attributes = {
            key: value
            for key, value in state.attributes.items()
            if key not in SKIPPED_ATTRIBUTES
        }
        previous = self._data.get(state.entity_id)
        if (
            previous
            and previous["state"] == state.state
            and previous["attributes"] == attributes
        ):
            return
        self._data[state.entity_id] = {
            "state": state.state,
            "attributes": attributes,
            "at": state.last_updated.isoformat(),
        }
        self._store.async_delay_save(lambda: self._data, SAVE_DELAY)

    async def async_flush(self) -> None:
        """Write what is waiting to be saved now (the entry is being unloaded)."""
        if self._data:
            await self._store.async_save(self._data)

    async def async_delete(self) -> None:
        """Forget everything, on disk too."""
        self._data = {}
        await self._store.async_remove()


async def async_delete_saved(hass: HomeAssistant, entry_id: str) -> None:
    """Delete the file of a car that is removed."""
    await Store(hass, STORAGE_VERSION, storage_key(entry_id)).async_remove()
