"""Tests for setup and the WebSocket API."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.tesla_dashboard.const import DOMAIN, FRONTEND_URL

from .conftest import CUSTOM_ID, FLEET_VIN, Sources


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
    assert fleet_car["image_folder"] is None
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
