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
CHARGING = "sensor.test_model_3_charge_state_charging_state"
LOCK = "lock.test_model_3_lock"
FRUNK = "cover.test_model_3_frunk"
PROBE = "binary_sensor.test_model_3_status"


async def test_records_only_real_values(hass: HomeAssistant) -> None:
    """Unknown and unavailable states do not replace a saved value."""
    memory = LastKnown(hass, "e1", [(None, [BATTERY, LOCK])])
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


async def test_nothing_is_saved_until_the_car_answers(hass: HomeAssistant) -> None:
    """A made-up value reported before the car answered is not kept."""
    hass.states.async_set(PROBE, "unknown")
    hass.states.async_set(FRUNK, "open")  # Fleet: "open" only because there is no data
    memory = LastKnown(hass, "e1", [(PROBE, [FRUNK, BATTERY])])
    stop = await memory.async_start()
    assert memory.data == {}

    hass.states.async_set(BATTERY, "50", {"unit_of_measurement": "%"})
    await hass.async_block_till_done()
    assert memory.data == {}

    # The car answers: what its entities say now is saved, including entities
    # that were written before the "online" one in the same refresh.
    hass.states.async_set(FRUNK, "closed")
    hass.states.async_set(PROBE, "on")
    await hass.async_block_till_done()
    assert memory.data[FRUNK]["state"] == "closed"
    assert memory.data[BATTERY]["state"] == "50"
    assert PROBE not in memory.data

    # Asleep (a value, not "unknown"): the entities keep real data and are kept.
    hass.states.async_set(PROBE, "off")
    hass.states.async_set(BATTERY, "49", {"unit_of_measurement": "%"})
    await hass.async_block_till_done()
    assert memory.data[BATTERY]["state"] == "49"
    stop()


async def test_survives_a_restart(hass: HomeAssistant, hass_storage: dict) -> None:
    """The values are written to disk and read back; other entities are dropped."""
    memory = LastKnown(hass, "e1", [(None, [BATTERY])])
    hass.states.async_set(BATTERY, "40", {"unit_of_measurement": "%"})
    stop = await memory.async_start()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=SAVE_DELAY + 5))
    await hass.async_block_till_done()
    stop()

    saved: dict[str, Any] = hass_storage[storage_key("e1")]["data"]
    assert saved[BATTERY]["state"] == "40"

    # After a restart the entity is "unknown": the saved value is still there.
    hass.states.async_set(BATTERY, "unknown")
    later = LastKnown(hass, "e1", [(None, [BATTERY, "sensor.other"])])
    stop = await later.async_start()
    assert later.data[BATTERY]["state"] == "40"
    assert later.data[BATTERY]["at"]
    stop()

    # An entity the car no longer has is forgotten.
    gone = LastKnown(hass, "e1", [(None, ["sensor.other"])])
    stop = await gone.async_start()
    assert gone.data == {}
    stop()


async def test_vehicles_payload_has_last_known(
    hass: HomeAssistant, sources: Sources, hass_ws_client
) -> None:
    """The card receives the values saved while the entity is unknown."""
    # Without an "online" entity the battery says whether the car answered.
    hass.states.async_set(BATTERY, "63", {"unit_of_measurement": "%"})
    hass.states.async_set(CHARGING, "charging")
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

    hass.states.async_set(CHARGING, "unknown")
    await hass.async_block_till_done()

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "tesla_dashboard/vehicles"})
    msg = await client.receive_json()
    last = msg["result"][0]["last_known"]
    assert last[CHARGING]["state"] == "charging"

    # Removing the car deletes its file.
    assert await hass.config_entries.async_remove(entry.entry_id)
