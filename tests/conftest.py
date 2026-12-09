"""Shared fixtures: synthetic cars of the supported source integrations."""

from __future__ import annotations

from dataclasses import dataclass

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

FLEET_VIN = "VINTEST0000000001"
CUSTOM_ID = 1234567890  # tesla_custom stores the numeric vehicle id as an int
CUSTOM_VIN = "vintest0000000002"

FLEET_ENTITIES = [
    ("sensor", "charge_state_battery_level"),
    ("sensor", "charge_state_battery_range"),
    ("sensor", "charge_state_charging_state"),
    ("cover", "charge_state_charge_port_door_open"),
    ("cover", "vehicle_state_ft"),
    ("cover", "vehicle_state_rt"),
    ("lock", "vehicle_state_locked"),
    ("binary_sensor", "vehicle_state_df"),
    ("binary_sensor", "vehicle_state_pf"),
    ("climate", "driver_temp"),
    ("device_tracker", "location"),
]
CUSTOM_ENTITIES = [
    ("sensor", "battery"),
    ("sensor", "range"),
    ("binary_sensor", "charging"),
    ("cover", "charger_door"),
    ("cover", "frunk"),
    ("cover", "trunk"),
    ("lock", "doors"),
    ("binary_sensor", "doors"),
    ("climate", "hvac_climate_system"),
    ("device_tracker", "location_tracker"),
    ("binary_sensor", "asleep"),
]


@dataclass
class Sources:
    """The synthetic source cars."""

    fleet_device: dr.DeviceEntry
    custom_device: dr.DeviceEntry


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations: None) -> None:
    """Load custom_components in every test."""


@pytest.fixture
def sources(hass: HomeAssistant) -> Sources:
    """Register one Tesla Fleet car, one Powerwall and one tesla_custom car."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)

    fleet_entry = MockConfigEntry(domain="tesla_fleet", title="Fleet")
    fleet_entry.add_to_hass(hass)
    fleet_device = dev_reg.async_get_or_create(
        config_entry_id=fleet_entry.entry_id,
        identifiers={("tesla_fleet", FLEET_VIN)},
        manufacturer="Tesla",
        model="Model 3",
        name="Test Model 3",
    )
    for domain, key in FLEET_ENTITIES:
        ent_reg.async_get_or_create(
            domain,
            "tesla_fleet",
            f"{FLEET_VIN}-{key}",
            config_entry=fleet_entry,
            device_id=fleet_device.id,
            translation_key=key,
            suggested_object_id=f"test_model_3_{key}",
        )
    # An energy site of the same account: not a car.
    powerwall = dev_reg.async_get_or_create(
        config_entry_id=fleet_entry.entry_id,
        identifiers={("tesla_fleet", "123")},
        manufacturer="Tesla",
        model="Powerwall 2",
        name="Casa",
    )
    ent_reg.async_get_or_create(
        "sensor",
        "tesla_fleet",
        "123-percentage_charged",
        config_entry=fleet_entry,
        device_id=powerwall.id,
        translation_key="percentage_charged",
    )

    custom_entry = MockConfigEntry(domain="tesla_custom", title="Custom")
    custom_entry.add_to_hass(hass)
    custom_device = dev_reg.async_get_or_create(
        config_entry_id=custom_entry.entry_id,
        identifiers={("tesla_custom", CUSTOM_ID)},  # type: ignore[arg-type]
        manufacturer="Tesla",
        model="Model Y",
        name="Test Model Y",
    )
    for domain, key in CUSTOM_ENTITIES:
        ent_reg.async_get_or_create(
            domain,
            "tesla_custom",
            f"{CUSTOM_VIN}_{key}",
            config_entry=custom_entry,
            device_id=custom_device.id,
            suggested_object_id=f"test_model_y_{key}",
        )
    return Sources(fleet_device=fleet_device, custom_device=custom_device)


@pytest.fixture
def expected_lingering_timers() -> bool:
    """The daily purge of the position history keeps a timer until the entry unloads."""
    return True
