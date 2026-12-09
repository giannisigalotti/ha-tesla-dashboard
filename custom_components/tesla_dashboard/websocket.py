"""WebSocket command used by the dashboard card and strategy."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, callback
import voluptuous as vol

from .const import (
    CONF_BODY,
    CONF_COLOR,
    CONF_ESPHOME_DEVICE,
    CONF_IDENTIFIER,
    CONF_SOURCE,
    CONF_STYLE,
    CONF_TRACK_DAYS,
    DEFAULT_STYLE,
    DEFAULT_TRACK_DAYS,
    DOMAIN,
)
from .discovery import async_esphome_roles, async_find_vehicles, async_get_vehicle
from .roles import SOURCE_ESPHOME
from .track import DEFAULT_LIMIT, TrackStore

WS_VEHICLES = f"{DOMAIN}/vehicles"
WS_TRACK = f"{DOMAIN}/track"


@callback
def async_register(hass: HomeAssistant) -> None:
    """Register the WebSocket commands."""
    websocket_api.async_register_command(hass, ws_vehicles)
    websocket_api.async_register_command(hass, ws_track)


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
        sources = [
            {"source": other.source, "entities": other.roles}
            for other in everything
            if vehicle
            and (
                other.device_id == vehicle.device_id
                or (vehicle.vin is not None and other.vin == vehicle.vin)
            )
        ]
        # An ESPHome (Tesla BLE) device the user linked to this car in the options.
        device_id = entry.options.get(CONF_ESPHOME_DEVICE)
        if device_id and (roles := async_esphome_roles(hass, device_id)):
            sources.append({"source": SOURCE_ESPHOME, "entities": roles})
        payload.append(
            {
                "entry_id": entry.entry_id,
                "name": entry.title,
                "source": entry.data[CONF_SOURCE],
                "body": entry.options.get(CONF_BODY),
                "color": entry.options.get(CONF_COLOR),
                "style": entry.options.get(CONF_STYLE, DEFAULT_STYLE),
                "track_days": entry.options.get(CONF_TRACK_DAYS, DEFAULT_TRACK_DAYS),
                "device_id": vehicle.device_id if vehicle else None,
                "model": vehicle.model if vehicle else None,
                "entities": vehicle.roles if vehicle else {},
                # The same car in every source integration (matched by VIN):
                # the card can take its commands from another one.
                "sources": sources,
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


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_TRACK,
        vol.Required("entry_id"): str,
        vol.Required("start"): vol.Coerce(float),
        vol.Required("end"): vol.Coerce(float),
        vol.Optional("limit", default=DEFAULT_LIMIT): vol.All(
            vol.Coerce(int), vol.Range(min=2)
        ),
    }
)
@websocket_api.async_response
async def ws_track(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Positions of a car between two moments (seconds since the epoch).

    ``enabled`` is false when the car keeps no history of its own (the card then
    reads the recorder); ``oldest`` is when the history starts.
    """
    store: TrackStore | None = hass.data.get(DOMAIN, {}).get(msg["entry_id"])
    if store is None:
        connection.send_result(
            msg["id"], {"enabled": False, "oldest": None, "points": [], "total": 0}
        )
        return
    result = await store.async_query(hass, msg["start"], msg["end"], msg["limit"])
    connection.send_result(
        msg["id"],
        {
            "enabled": True,
            "oldest": result["oldest"],
            "total": result["total"],
            "points": [list(row) for row in result["points"]],
        },
    )
