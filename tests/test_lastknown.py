"""Tests for the memory of last known values."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)

from custom_components.tesla_dashboard.const import DOMAIN
from custom_components.tesla_dashboard.lastknown import (
    SAVE_DELAY,
    LastKnown,
    storage_key,
)

from .conftest import FLEET_VIN, Sources

BATTERY = "sensor.test_model_3_charge_state_battery_level"
LOCK = "lock.test_model_3_lock"


async def test_records_only_real_values(hass: HomeAssistant) -> None:
    """Unknown and unavailable states do not replace a saved value."""
    memory = LastKnown(hass, "e1", [BATTERY, LOCK])
    hass.states.async_set(BATTERY, "54", {"unit_of_measurement": "%", "icon": "x"})
    stop = await memory.async_start()

    assert memory.data[BATTERY]["state"] == "54"
    assert memory.data[BATTERY]["attributes"] == {"unit_of_measurement": "%"}

    hass.states.async_set(BATTERY, "unknown")
    hass.states.async_set(LOCK, "unavailable")
    await hass.async_block_till_done()
    assert memory.data[BATTERY]["state"] == "54"
    assert LOCK not in memory.data

    hass.states.async_set(BATTERY, "55", {"unit_of_measurement": "%"})
    await hass.async_block_till_done()
    assert memory.data[BATTERY]["state"] == "55"
    stop()


async def test_survives_a_restart(hass: HomeAssistant, hass_storage: dict) -> None:
    """The values are written to disk and read back; other entities are dropped."""
    memory = LastKnown(hass, "e1", [BATTERY])
    hass.states.async_set(BATTERY, "40", {"unit_of_measurement": "%"})
    stop = await memory.async_start()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=SAVE_DELAY + 5))
    await hass.async_block_till_done()
    stop()

    saved: dict[str, Any] = hass_storage[storage_key("e1")]["data"]
    assert saved[BATTERY]["state"] == "40"

    # After a restart the entity is "unknown": the saved value is still there.
    hass.states.async_set(BATTERY, "unknown")
    later = LastKnown(hass, "e1", [BATTERY, "sensor.other"])
    stop = await later.async_start()
    assert later.data[BATTERY]["state"] == "40"
    assert later.data[BATTERY]["at"]
    stop()

    # An entity the car no longer has is forgotten.
    gone = LastKnown(hass, "e1", ["sensor.other"])
    stop = await gone.async_start()
    assert gone.data == {}
    stop()


async def test_vehicles_payload_has_last_known(
    hass: HomeAssistant, sources: Sources, hass_ws_client
) -> None:
    """The card receives the values saved while the entity is unknown."""
    hass.states.async_set(BATTERY, "63", {"unit_of_measurement": "%"})
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Fleet car",
        unique_id=f"tesla_fleet:{FLEET_VIN}",
        data={"source": "tesla_fleet", "identifier": FLEET_VIN},
        options={"body": "model_3", "color": "red"},
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    hass.states.async_set(BATTERY, "unknown")
    await hass.async_block_till_done()

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "tesla_dashboard/vehicles"})
    msg = await client.receive_json()
    last = msg["result"][0]["last_known"]
    assert last[BATTERY]["state"] == "63"

    # Removing the car deletes its file.
    assert await hass.config_entries.async_remove(entry.entry_id)
