"""Tesla Dashboard: a ready-made dashboard for cars of other Tesla integrations."""

from __future__ import annotations

import hashlib
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from . import navigate, websocket
from .const import (
    CONF_ESPHOME_DEVICE,
    CONF_IDENTIFIER,
    CONF_LOCATION,
    CONF_SOURCE,
    CONF_TRACK_DAYS,
    DEFAULT_TRACK_DAYS,
    DOMAIN,
    FRONTEND_3D_FILE,
    FRONTEND_3D_URL,
    FRONTEND_FILE,
    FRONTEND_URL,
    KEY_LAST_KNOWN,
)
from .discovery import (
    Vehicle,
    async_get_vehicle,
    async_location_trackers,
    async_vehicle_sources,
)
from .lastknown import LastKnown, async_delete_saved
from .track import TrackRecorder, TrackStore

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the WebSocket API, the action and the dashboard card."""
    websocket.async_register(hass)
    navigate.async_register(hass)
    integration = await async_get_integration(hass, DOMAIN)
    path = Path(__file__).parent / "frontend" / FRONTEND_FILE
    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(FRONTEND_URL, str(path), cache_headers=False),
            # three.js and the car models: the card asks for them with its version.
            StaticPathConfig(
                FRONTEND_3D_URL, str(path.parent / "3d"), cache_headers=True
            ),
        ]
    )
    # The fingerprint makes browsers load a new card after every update; the card
    # asks for its 3D module with the same one.
    digest = await hass.async_add_executor_job(
        _fingerprint, path, path.parent / "3d" / FRONTEND_3D_FILE
    )
    add_extra_js_url(hass, f"{FRONTEND_URL}?v={integration.version}-{digest}")
    return True


def _fingerprint(*paths: Path) -> str:
    """Short hash of some files (those missing are left out)."""
    sha = hashlib.sha256()
    for path in paths:
        if path.is_file():
            sha.update(path.read_bytes())
    return sha.hexdigest()[:8]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up a car: it only needs to exist in its source integration."""
    vehicle = async_get_vehicle(
        hass, entry.data[CONF_SOURCE], entry.data[CONF_IDENTIFIER]
    )
    if vehicle is None:
        raise ConfigEntryNotReady(
            translation_domain=DOMAIN,
            translation_key="vehicle_not_found",
            translation_placeholders={"source": entry.data[CONF_SOURCE]},
        )
    location, fallback = async_location_trackers(
        hass, vehicle, entry.options.get(CONF_LOCATION)
    )
    await _async_setup_track(hass, entry, location, fallback)
    await _async_setup_last_known(hass, entry, vehicle, location)
    return True


def track_path(hass: HomeAssistant, entry_id: str) -> Path:
    """Return the file with the position history of a car."""
    return Path(hass.config.path(".storage", f"{DOMAIN}_{entry_id}_track.db"))


async def _async_setup_track(
    hass: HomeAssistant,
    entry: ConfigEntry,
    location: str | None,
    fallback: str | None,
) -> None:
    """Keep a thinned-out position history of the car, longer than the recorder."""
    days = int(entry.options.get(CONF_TRACK_DAYS, DEFAULT_TRACK_DAYS))
    store = TrackStore(track_path(hass, entry.entry_id))
    if days <= 0 or not location:
        # Turned off: the points saved so far are deleted.
        await store.async_delete(hass)
        return
    tracks = hass.data.setdefault(DOMAIN, {})
    tracks[entry.entry_id] = store
    recorder = TrackRecorder(hass, store, location, days, fallback)
    entry.async_on_unload(recorder.async_stop)

    @callback
    def _forget() -> None:
        tracks.pop(entry.entry_id, None)

    entry.async_on_unload(_forget)
    entry.async_create_background_task(
        hass, recorder.async_run(), f"tesla_dashboard track {entry.entry_id}"
    )


async def _async_setup_last_known(
    hass: HomeAssistant, entry: ConfigEntry, vehicle: Vehicle, location: str | None
) -> None:
    """Remember the last real values of the car, to show them while it is asleep."""
    sources = async_vehicle_sources(
        hass, vehicle, entry.options.get(CONF_ESPHOME_DEVICE)
    )
    # Per source integration: its entities and the one that says the car answered.
    groups = [
        (
            source["entities"].get("online") or source["entities"].get("battery_level"),
            source["entities"].values(),
        )
        for source in sources
    ]
    # A position tracker from outside the car's integrations is remembered too.
    if location:
        groups.append((None, [location]))
    memory = LastKnown(hass, entry.entry_id, groups)
    stop = await memory.async_start()
    remembered = hass.data.setdefault(KEY_LAST_KNOWN, {})
    remembered[entry.entry_id] = memory

    @callback
    def _forget() -> None:
        stop()
        remembered.pop(entry.entry_id, None)

    entry.async_on_unload(_forget)
    # A reload (new options or another source) must not lose what is not saved yet.
    entry.async_on_unload(memory.async_flush)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry (the listeners are removed by their own callbacks)."""
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Delete the saved data of a car that is removed."""
    await TrackStore(track_path(hass, entry.entry_id)).async_delete(hass)
    await async_delete_saved(hass, entry.entry_id)
