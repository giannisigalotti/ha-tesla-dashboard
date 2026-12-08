"""Tests for the pure role mapping."""

from __future__ import annotations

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
    ]
    assert resolve_roles("tesla_custom", entities) == {
        roles.BATTERY_LEVEL: "sensor.battery",
        roles.LOCK: "lock.doors",
        roles.DOORS: "binary_sensor.doors",
        roles.CLIMATE: "climate.hvac",
        roles.LOCATION: "device_tracker.loc",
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
