"""WebSocket command used by the dashboard card and strategy."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, callback

from .const import (
    CONF_BODY,
    CONF_COLOR,
    CONF_IDENTIFIER,
    CONF_IMAGE_FOLDER,
    CONF_SOURCE,
    CONF_STYLE,
    DEFAULT_STYLE,
    DOMAIN,
)
from .discovery import async_find_vehicles, async_get_vehicle

WS_VEHICLES = f"{DOMAIN}/vehicles"


@callback
def async_register(hass: HomeAssistant) -> None:
    """Register the WebSocket commands."""
    websocket_api.async_register_command(hass, ws_vehicles)


@callback
def vehicles_payload(hass: HomeAssistant) -> list[dict[str, Any]]:
    """Describe every configured car: drawing, colour, entities by role and sources."""
    payload: list[dict[str, Any]] = []
    everything = async_find_vehicles(hass)
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry.state is not ConfigEntryState.LOADED:
            continue
        vehicle = async_get_vehicle(
            hass, entry.data[CONF_SOURCE], entry.data[CONF_IDENTIFIER]
        )
        payload.append(
            {
                "entry_id": entry.entry_id,
                "name": entry.title,
                "source": entry.data[CONF_SOURCE],
                "body": entry.options.get(CONF_BODY),
                "color": entry.options.get(CONF_COLOR),
                "style": entry.options.get(CONF_STYLE, DEFAULT_STYLE),
                "image_folder": entry.options.get(CONF_IMAGE_FOLDER),
                "device_id": vehicle.device_id if vehicle else None,
                "model": vehicle.model if vehicle else None,
                "entities": vehicle.roles if vehicle else {},
                # The same car in every source integration (matched by VIN):
                # the card can take its commands from another one.
                "sources": [
                    {"source": other.source, "entities": other.roles}
                    for other in everything
                    if vehicle
                    and (
                        other.device_id == vehicle.device_id
                        or (vehicle.vin is not None and other.vin == vehicle.vin)
                    )
                ],
            }
        )
    return payload


@websocket_api.websocket_command({"type": WS_VEHICLES})
@callback
def ws_vehicles(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Return the configured cars."""
    connection.send_result(msg["id"], vehicles_payload(hass))
