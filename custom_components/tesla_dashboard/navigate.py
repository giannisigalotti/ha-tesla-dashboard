"""The navigate action: send a destination to the navigation of the car.

Each source integration has its own public way to do it, or none:

- Tesla Fleet, from Home Assistant 2026.11, and Teslemetry have an action that takes
  coordinates. The one of Tesla Fleet can only replace the trip: to add a stop the
  connection that integration keeps open is used. That is an internal part of Home
  Assistant: every step is checked, to fail with a clear message if it changes;
- Tessie has a text entity, that can only replace the trip;
- Tesla Custom Integration has none: the same car is looked for in the others.

The command goes to one integration only. When it fails it is not sent again through
another one: the car may have received it anyway.
"""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import (
    ATTR_DEVICE_ID,
    ATTR_ENTITY_ID,
    ATTR_LATITUDE,
    ATTR_LONGITUDE,
    STATE_UNAVAILABLE,
)
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import (
    config_validation as cv,
    device_registry as dr,
    entity_registry as er,
)
from homeassistant.helpers.importlib import async_import_module
import voluptuous as vol

from .const import DOMAIN
from .discovery import Vehicle, async_find_vehicles, async_same_car
from .roles import SOURCE_TESLA_FLEET, SOURCE_TESLEMETRY, SOURCE_TESSIE

SERVICE_NAVIGATE = "navigate"
ATTR_MODE = "mode"
MODE_REPLACE = "replace"
MODE_NEXT_STOP = "next_stop"
MODE_LAST_STOP = "last_stop"
# How the Fleet API numbers what to do with the trip already set in the car.
MODES = {MODE_REPLACE: 1, MODE_NEXT_STOP: 2, MODE_LAST_STOP: 3}
# Signed commands number the same choices from 0.
SIGNED_MODES = {MODE_NEXT_STOP: 1, MODE_LAST_STOP: 2}
# From version 2 the library of Tesla Fleet takes names, and does the numbers itself.
NAMED_MODES = {MODE_NEXT_STOP: "prepend", MODE_LAST_STOP: "append"}

# The actions that take coordinates.
ACTIONS = {
    SOURCE_TESLA_FLEET: "navigate_to_coordinates",
    SOURCE_TESLEMETRY: "navigation_gps_request",
}
TESSIE_KEY = "navigation_destination"

SCHEMA = vol.Schema(
    {
        vol.Required(ATTR_DEVICE_ID): cv.string,
        vol.Required(ATTR_LATITUDE): cv.latitude,
        vol.Required(ATTR_LONGITUDE): cv.longitude,
        vol.Optional(ATTR_MODE, default=MODE_REPLACE): vol.In(MODES),
    }
)


@callback
def async_register(hass: HomeAssistant) -> None:
    """Register the action."""
    hass.services.async_register(DOMAIN, SERVICE_NAVIGATE, _async_navigate, SCHEMA)


async def _async_navigate(call: ServiceCall) -> None:
    """Send the destination through the first integration that can do it."""
    hass, mode = call.hass, call.data[ATTR_MODE]
    everything = async_find_vehicles(hass)
    chosen = next(
        (car for car in everything if car.device_id == call.data[ATTR_DEVICE_ID]), None
    )
    if chosen is None:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="not_a_car"
        )
    # The integration the user picked comes first, then the others with the same car.
    cars = sorted(
        async_same_car(hass, chosen, everything), key=lambda car: car is not chosen
    )
    only_replaces = False
    for car in cars:
        if (command := _command(hass, car, call.data)) is None:
            continue
        if mode != MODE_REPLACE and car.source == SOURCE_TESSIE:
            only_replaces = True
            continue
        if mode != MODE_REPLACE and car.source == SOURCE_TESLA_FLEET:
            await _async_add_fleet_stop(hass, car, call.data)
            return
        await hass.services.async_call(*command, blocking=True, context=call.context)
        return
    raise ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key="only_replaces" if only_replaces else "cannot_navigate",
        translation_placeholders={"name": chosen.name},
    )


def _command(
    hass: HomeAssistant, car: Vehicle, data: dict[str, Any]
) -> tuple[str, str, dict[str, Any]] | None:
    """Return the action to call for this car, None when it cannot be used now."""
    lat, lon = data[ATTR_LATITUDE], data[ATTR_LONGITUDE]
    if car.source == SOURCE_TESSIE:
        entity_id = er.async_get(hass).async_get_entity_id(
            "text", SOURCE_TESSIE, f"{car.identifier}-{TESSIE_KEY}"
        )
        state = hass.states.get(entity_id) if entity_id else None
        if state is None or state.state == STATE_UNAVAILABLE:
            return None
        place = f"{lat:.6f},{lon:.6f}"
        return "text", "set_value", {ATTR_ENTITY_ID: entity_id, "value": place}

    action = ACTIONS.get(car.source)
    if (
        action is None
        or not hass.services.has_service(car.source, action)
        or _loaded_entry(hass, car) is None
    ):
        return None
    values: dict[str, Any] = {
        ATTR_DEVICE_ID: car.device_id,
        "gps": {ATTR_LATITUDE: lat, ATTR_LONGITUDE: lon},
    }
    if car.source == SOURCE_TESLEMETRY:
        values["order"] = MODES[data[ATTR_MODE]]
    return car.source, action, values


def _loaded_entry(hass: HomeAssistant, car: Vehicle) -> ConfigEntry[Any] | None:
    """Return the entry of the integration of this car, while it runs."""
    registry = dr.async_get(hass)
    for entry in hass.config_entries.async_entries(car.source):
        if entry.state is ConfigEntryState.LOADED and any(
            device.id == car.device_id
            for device in dr.async_entries_for_config_entry(registry, entry.entry_id)
        ):
            return entry
    return None


async def _async_add_fleet_stop(
    hass: HomeAssistant, car: Vehicle, data: dict[str, Any]
) -> None:
    """Add a stop through the connection of Tesla Fleet, as its own action would."""
    entry = _loaded_entry(hass, car)
    # Not plain imports: Tesla Fleet and its library are there only for who uses it.
    try:
        helpers = await async_import_module(
            hass, "homeassistant.components.tesla_fleet.helpers"
        )
        library = await async_import_module(hass, "tesla_fleet_api.const")
        wake_up, handle = helpers.wake_up_vehicle, helpers.handle_vehicle_command
        allowed = library.Scope.VEHICLE_CMDS in entry.runtime_data.scopes
        [vehicle] = [v for v in entry.runtime_data.vehicles if v.vin == car.identifier]
        send = vehicle.api.navigation_gps_request
        if names := getattr(library, "NavigationOrder", None):
            order = names(NAMED_MODES[data[ATTR_MODE]])
        else:
            order = (SIGNED_MODES if vehicle.signing else MODES)[data[ATTR_MODE]]
    except (ImportError, AttributeError, ValueError) as err:
        raise HomeAssistantError(
            translation_domain=DOMAIN, translation_key="fleet_changed"
        ) from err
    if not allowed:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="commands_not_allowed"
        )
    await wake_up(vehicle)
    await handle(send(lat=data[ATTR_LATITUDE], lon=data[ATTR_LONGITUDE], order=order))
