"""Tests for setup and the WebSocket API."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.tesla_dashboard.const import DOMAIN, FRONTEND_URL

from .conftest import CUSTOM_ID, CUSTOM_VIN, FLEET_VIN, Sources


def _entry(source: str, identifier: str, body: str, color: str) -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        title=f"{source} car",
        unique_id=f"{source}:{identifier}",
        data={"source": source, "identifier": identifier},
        options={"body": body, "color": color},
    )


async def test_websocket_vehicles(
    hass: HomeAssistant, sources: Sources, hass_ws_client
) -> None:
    """The card gets drawing, colour and entities by role for every car."""
    fleet = _entry("tesla_fleet", FLEET_VIN, "model_3", "red")
    custom = _entry("tesla_custom", str(CUSTOM_ID), "model_y", "blue")
    for entry in (fleet, custom):
        entry.add_to_hass(hass)
        assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "tesla_dashboard/vehicles"})
    msg = await client.receive_json()
    assert msg["success"]
    cars = {car["source"]: car for car in msg["result"]}

    fleet_car = cars["tesla_fleet"]
    assert fleet_car["body"] == "model_3"
    assert fleet_car["color"] == "red"
    assert fleet_car["style"] == "auto"
    assert fleet_car["device_id"] == sources.fleet_device.id
    assert fleet_car["entities"]["battery_level"] == (
        "sensor.test_model_3_charge_state_battery_level"
    )
    assert fleet_car["entities"]["door_front_left"] == (
        "binary_sensor.test_model_3_vehicle_state_df"
    )
    assert "doors" not in fleet_car["entities"]

    custom_car = cars["tesla_custom"]
    assert custom_car["entities"]["battery_level"] == "sensor.test_model_y_battery"
    assert custom_car["entities"]["doors"] == "binary_sensor.test_model_y_doors"
    assert custom_car["entities"]["lock"] == "lock.test_model_y_doors"
    assert custom_car["entities"]["asleep"] == "binary_sensor.test_model_y_asleep"


async def test_same_car_in_two_sources(
    hass: HomeAssistant, sources: Sources, hass_ws_client
) -> None:
    """A car also seen by Tesla Fleet can take its commands from there."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    fleet_entry = hass.config_entries.async_entries("tesla_fleet")[0]
    twin = dev_reg.async_get_or_create(
        config_entry_id=fleet_entry.entry_id,
        identifiers={("tesla_fleet", CUSTOM_VIN.upper())},
        manufacturer="Tesla",
        model="Model Y",
        name="Twin",
    )
    for domain, key in (
        ("sensor", "charge_state_battery_level"),
        ("cover", "vehicle_state_ft"),
    ):
        ent_reg.async_get_or_create(
            domain,
            "tesla_fleet",
            f"{CUSTOM_VIN.upper()}-{key}",
            config_entry=fleet_entry,
            device_id=twin.id,
            translation_key=key,
            suggested_object_id=f"twin_{key}",
        )
    entry = _entry("tesla_custom", str(CUSTOM_ID), "model_y", "red")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "tesla_dashboard/vehicles"})
    msg = await client.receive_json()
    car = msg["result"][0]
    sources_by_name = {s["source"]: s["entities"] for s in car["sources"]}
    assert set(sources_by_name) == {"tesla_custom", "tesla_fleet"}
    assert sources_by_name["tesla_fleet"]["frunk"] == "cover.twin_vehicle_state_ft"
    assert sources_by_name["tesla_custom"]["frunk"] == "cover.test_model_y_frunk"


async def test_missing_vehicle_retries(hass: HomeAssistant) -> None:
    """If the source car is gone the entry waits for it."""
    entry = _entry("tesla_fleet", FLEET_VIN, "model_3", "white")
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_RETRY


async def test_card_is_served(
    hass: HomeAssistant, sources: Sources, hass_client
) -> None:
    """The card and strategy module is served and loaded by the frontend."""
    entry = _entry("tesla_fleet", FLEET_VIN, "model_3", "white")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    client = await hass_client()
    resp = await client.get(FRONTEND_URL)
    assert resp.status == 200
    assert "tesla-dashboard-card" in await resp.text()


async def test_websocket_esphome_source(
    hass: HomeAssistant, sources: Sources, hass_ws_client
) -> None:
    """An ESPHome device linked in the options shows up as one more source."""
    esphome_entry = MockConfigEntry(domain="esphome", title="BLE")
    esphome_entry.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=esphome_entry.entry_id,
        identifiers={("esphome", "AA:BB:CC:DD:EE:FF")},
        name="Tesla BLE",
    )
    er.async_get(hass).async_get_or_create(
        "number",
        "esphome",
        "AA:BB:CC:DD:EE:FF/0/number/Charging Limit",
        config_entry=esphome_entry,
        device_id=device.id,
        suggested_object_id="ble_charging_limit",
    )
    car = _entry("tesla_fleet", FLEET_VIN, "model_3", "red")
    car.add_to_hass(hass)
    hass.config_entries.async_update_entry(
        car, options={**car.options, "esphome_device": device.id}
    )
    assert await hass.config_entries.async_setup(car.entry_id)
    await hass.async_block_till_done()

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "tesla_dashboard/vehicles"})
    msg = await client.receive_json()
    (result,) = msg["result"]
    by_source = {s["source"]: s["entities"] for s in result["sources"]}
    assert by_source["esphome"] == {"charge_limit": "number.ble_charging_limit"}
    assert "tesla_fleet" in by_source
