"""Tests for the pure role mapping."""

from __future__ import annotations

import pytest

from custom_components.tesla_dashboard import roles
from custom_components.tesla_dashboard.roles import EntityInfo, resolve_roles


def test_fleet_by_translation_key() -> None:
    """Fleet entities are matched by translation key."""
    entities = [
        EntityInfo("sensor.a", "VIN-x", "charge_state_battery_level"),
        EntityInfo("cover.f", "VIN-y", "vehicle_state_ft"),
        EntityInfo("sensor.unrelated", "VIN-z", "something_else"),
    ]
    assert resolve_roles("tesla_fleet", entities) == {
        roles.BATTERY_LEVEL: "sensor.a",
        roles.FRUNK: "cover.f",
    }


def test_fleet_family_by_unique_id() -> None:
    """Without a translation key the unique_id suffix is used."""
    entities = [EntityInfo("sensor.b", "VIN-charge_state_battery_level")]
    for source in roles.FLEET_FAMILY:
        assert resolve_roles(source, entities) == {roles.BATTERY_LEVEL: "sensor.b"}


def test_tessie_usable_battery_level() -> None:
    """Tessie has no plain battery level: the usable level makes it a car."""
    entities = [
        EntityInfo("sensor.t", "VIN-charge_state_usable_battery_level"),
        EntityInfo("climate.t", "VIN-primary", "primary"),
        EntityInfo("update.t", "VIN-update", "update"),
    ]
    found = resolve_roles("tessie", entities)
    assert found[roles.BATTERY_LEVEL] == "sensor.t"
    assert found[roles.CLIMATE] == "climate.t"
    assert found[roles.SOFTWARE_UPDATE] == "update.t"
    assert roles.is_vehicle(found)


def test_domain_must_match() -> None:
    """The same key on another entity domain does not count."""
    entities = [EntityInfo("binary_sensor.c", "VIN-charge_state_charging_state")]
    assert resolve_roles("tesla_fleet", entities) == {}


def test_tesla_custom() -> None:
    """tesla_custom entities are matched by the unique_id after ``<vin>_``."""
    entities = [
        EntityInfo("sensor.battery", "vin123_battery"),
        EntityInfo("lock.doors", "vin123_doors"),
        EntityInfo("binary_sensor.doors", "vin123_doors"),
        EntityInfo("climate.hvac", "vin123_hvac_climate_system", "car_climate"),
        EntityInfo("device_tracker.loc", "vin123_location_tracker"),
        EntityInfo("button.refresh", "vin123_force_data_update"),
        EntityInfo("button.wake", "vin123_wake_up"),
    ]
    assert resolve_roles("tesla_custom", entities) == {
        roles.BATTERY_LEVEL: "sensor.battery",
        roles.LOCK: "lock.doors",
        roles.DOORS: "binary_sensor.doors",
        roles.CLIMATE: "climate.hvac",
        roles.LOCATION: "device_tracker.loc",
        roles.REFRESH: "button.refresh",
        roles.WAKE: "button.wake",
    }


def test_disabled_and_unknown_source() -> None:
    """Disabled entities and unknown sources give no roles."""
    disabled = [EntityInfo("sensor.a", "VIN-charge_state_battery_level", disabled=True)]
    assert resolve_roles("tesla_fleet", disabled) == {}
    enabled = [EntityInfo("sensor.a", "VIN-charge_state_battery_level")]
    assert resolve_roles("other", enabled) == {}


def test_every_role_is_known() -> None:
    """Adapters only use declared role names."""
    declared = {v for k, v in vars(roles).items() if k.isupper() and isinstance(v, str)}
    for adapter in roles.ADAPTERS.values():
        assert set(adapter) <= declared


def test_guess_body() -> None:
    """Sedans get the Model 3 drawing, everything else the Model Y one."""
    assert roles.guess_body("Model 3") == roles.BODY_MODEL_3
    assert roles.guess_body("Model S") == roles.BODY_MODEL_3
    assert roles.guess_body("Model Y") == roles.BODY_MODEL_Y
    assert roles.guess_body("Model X") == roles.BODY_MODEL_Y
    assert roles.guess_body(None) == roles.BODY_MODEL_Y


def test_vehicle_vin() -> None:
    """The VIN comes from the identifier or, for tesla_custom, the unique ids."""
    vin = "5YJ3E7EB0LF000001"
    assert roles.vehicle_vin("tesla_fleet", vin.lower(), []) == vin
    custom = [
        EntityInfo("sensor.car_battery", f"{vin.lower()}_battery"),
        EntityInfo("sensor.car_other", "something_else"),
    ]
    assert roles.vehicle_vin("tesla_custom", "1234567890", custom) == vin
    fleet = [EntityInfo("sensor.car_battery", f"{vin}-charge_state_battery_level")]
    assert roles.vehicle_vin("tessie", "car", fleet) == vin
    assert roles.vehicle_vin("tesla_custom", "1234567890", []) is None


def test_esphome_tesla_ble() -> None:
    """ESPHome entities are matched by the name part of their unique id."""
    mac = "AA:BB:CC:DD:EE:FF/0"
    entities = [
        EntityInfo("sensor.ble_battery", f"{mac}/sensor/Battery"),
        EntityInfo("sensor.ble_charging", f"{mac}/text_sensor/Charging"),
        EntityInfo("switch.ble_charging", f"{mac}/switch/Charging"),
        EntityInfo("number.ble_amps", f"{mac}/number/Charging Amps"),
        EntityInfo("number.ble_limit", f"{mac}/number/Charging Limit"),
        EntityInfo("binary_sensor.ble_flap", f"{mac}/binary_sensor/Charge Flap"),
        EntityInfo("button.ble_refresh", f"{mac}/button/Force data update"),
        EntityInfo("sensor.ble_uptime", f"{mac}/sensor/Uptime"),
    ]
    assert resolve_roles("esphome", entities) == {
        roles.BATTERY_LEVEL: "sensor.ble_battery",
        roles.CHARGING: "sensor.ble_charging",
        roles.CHARGE_CURRENT: "number.ble_amps",
        roles.CHARGE_LIMIT: "number.ble_limit",
        roles.CHARGE_PORT_DOOR: "binary_sensor.ble_flap",
        roles.CHARGE_SWITCH: "switch.ble_charging",
        roles.REFRESH: "button.ble_refresh",
    }
    # It is not a source of cars.
    assert "esphome" not in roles.SUPPORTED_SOURCES


@pytest.mark.parametrize(
    ("source", "unique_id", "translation_key"),
    [
        ("tesla_fleet", "VIN-charge_state_user_charge_enable_request", None),
        ("teslemetry", "VIN-x", "charge_state_charging_state"),
        ("tessie", "VIN-charge_state_charge_enable_request", None),
        ("tesla_custom", "vin_charger", None),
        ("esphome", "AA:BB/0/switch/Charging", None),
    ],
)
def test_charge_switch(source, unique_id, translation_key) -> None:
    """Every source has a switch that starts and stops charging."""
    entity = EntityInfo("switch.car_charge", unique_id, translation_key)
    assert resolve_roles(source, [entity]) == {"charge_switch": "switch.car_charge"}
