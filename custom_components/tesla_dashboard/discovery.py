"""Find the cars exposed by the supported Tesla integrations."""

from __future__ import annotations

from dataclasses import dataclass, field

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er

from .roles import (
    SOURCE_ESPHOME,
    SUPPORTED_SOURCES,
    EntityInfo,
    is_vehicle,
    resolve_roles,
    vehicle_vin,
)


@dataclass(slots=True)
class Vehicle:
    """A car of a source integration, with its entities sorted by role."""

    device_id: str
    source: str
    identifier: str
    name: str
    model: str | None
    roles: dict[str, str] = field(default_factory=dict)
    vin: str | None = None

    @property
    def unique_id(self) -> str:
        """Stable id of the car within its source integration."""
        return f"{self.source}:{self.identifier}"


def _vehicle_from_device(
    ent_reg: er.EntityRegistry, device: dr.DeviceEntry, source: str
) -> Vehicle | None:
    identifier = next((i[1] for i in device.identifiers if i[0] == source), None)
    if identifier is None:
        return None
    entities = [
        EntityInfo(
            entity_id=entry.entity_id,
            unique_id=entry.unique_id,
            translation_key=entry.translation_key,
            disabled=entry.disabled,
        )
        for entry in er.async_entries_for_device(
            ent_reg, device.id, include_disabled_entities=True
        )
        if entry.platform == source
    ]
    roles = resolve_roles(source, entities)
    if not is_vehicle(roles):
        return None
    return Vehicle(
        device_id=device.id,
        source=source,
        identifier=str(identifier),
        name=device.name_by_user or device.name or str(identifier),
        model=device.model,
        roles=roles,
        vin=vehicle_vin(source, str(identifier), entities),
    )


def async_esphome_roles(hass: HomeAssistant, device_id: str) -> dict[str, str]:
    """Roles of an ESPHome (Tesla BLE) device the user linked to a car."""
    ent_reg = er.async_get(hass)
    entities = [
        EntityInfo(
            entity_id=entry.entity_id,
            unique_id=entry.unique_id,
            translation_key=entry.translation_key,
            disabled=entry.disabled,
        )
        for entry in er.async_entries_for_device(ent_reg, device_id)
        if entry.platform == "esphome"
    ]
    return resolve_roles(SOURCE_ESPHOME, entities)


def async_find_vehicles(hass: HomeAssistant) -> list[Vehicle]:
    """Return every car of every supported source integration."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    vehicles: list[Vehicle] = []
    seen: set[str] = set()
    for source in SUPPORTED_SOURCES:
        for entry in hass.config_entries.async_entries(source):
            for device in dr.async_entries_for_config_entry(dev_reg, entry.entry_id):
                if device.id in seen:
                    continue
                seen.add(device.id)
                if vehicle := _vehicle_from_device(ent_reg, device, source):
                    vehicles.append(vehicle)
    return vehicles


def async_get_vehicle(
    hass: HomeAssistant, source: str, identifier: str
) -> Vehicle | None:
    """Return one car, looked up by its source identifier.

    Identifiers are compared as text: some integrations (tesla_custom) store
    the numeric vehicle id as an integer.
    """
    dev_reg = dr.async_get(hass)
    for entry in hass.config_entries.async_entries(source):
        for device in dr.async_entries_for_config_entry(dev_reg, entry.entry_id):
            if any(
                i[0] == source and str(i[1]) == identifier for i in device.identifiers
            ):
                return _vehicle_from_device(er.async_get(hass), device, source)
    return None
