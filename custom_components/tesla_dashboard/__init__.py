"""Tesla Dashboard: a ready-made dashboard for cars of other Tesla integrations."""

from __future__ import annotations

import hashlib
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from . import websocket
from .const import CONF_IDENTIFIER, CONF_SOURCE, DOMAIN, FRONTEND_FILE, FRONTEND_URL
from .discovery import async_get_vehicle

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the WebSocket API and the dashboard card."""
    websocket.async_register(hass)
    integration = await async_get_integration(hass, DOMAIN)
    path = Path(__file__).parent / "frontend" / FRONTEND_FILE
    await hass.http.async_register_static_paths(
        [StaticPathConfig(FRONTEND_URL, str(path), cache_headers=False)]
    )
    # The file fingerprint makes browsers load a new card after every update.
    digest = await hass.async_add_executor_job(_fingerprint, path)
    add_extra_js_url(hass, f"{FRONTEND_URL}?v={integration.version}-{digest}")
    return True


def _fingerprint(path: Path) -> str:
    """Short hash of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()[:8]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up a car: it only needs to exist in its source integration."""
    if (
        async_get_vehicle(hass, entry.data[CONF_SOURCE], entry.data[CONF_IDENTIFIER])
        is None
    ):
        raise ConfigEntryNotReady(
            translation_domain=DOMAIN,
            translation_key="vehicle_not_found",
            translation_placeholders={"source": entry.data[CONF_SOURCE]},
        )
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    return True


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload after the appearance changed."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry (nothing to tear down)."""
    return True
