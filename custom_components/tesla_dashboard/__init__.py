"""Tesla Dashboard: a ready-made dashboard for cars of other Tesla integrations."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from . import websocket
from .const import CONF_IDENTIFIER, CONF_SOURCE, DOMAIN
from .discovery import async_get_vehicle

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the WebSocket API."""
    websocket.async_register(hass)
    return True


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
