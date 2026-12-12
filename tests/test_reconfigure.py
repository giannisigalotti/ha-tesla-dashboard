"""Reconfigure: read a car from another integration that sees it."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.tesla_dashboard.const import DOMAIN

from .conftest import CUSTOM_ID, CUSTOM_VIN, FLEET_VIN, Sources

TWIN_VIN = CUSTOM_VIN.upper()
CUSTOM_TRACKER = "device_tracker.test_model_y_location_tracker"
CUSTOM_BATTERY = "sensor.test_model_y_battery"  # says the car answered
CUSTOM_RANGE = "sensor.test_model_y_range"
TWIN_FRUNK = "cover.twin_vehicle_state_ft"
TWIN_TRACKER = "device_tracker.twin_location"
TWIN_BATTERY = "sensor.twin_charge_state_battery_level"
HOME = (41.9000, 12.5000)


@pytest.fixture
def twin(hass: HomeAssistant, sources: Sources) -> dr.DeviceEntry:
    """The Tesla Custom car, seen by Tesla Fleet too (same VIN)."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    fleet_entry = hass.config_entries.async_entries("tesla_fleet")[0]
    device = dev_reg.async_get_or_create(
        config_entry_id=fleet_entry.entry_id,
        identifiers={("tesla_fleet", TWIN_VIN)},
        manufacturer="Tesla",
        model="Model Y",
        name="Twin",
    )
    for domain, key in (
        ("sensor", "charge_state_battery_level"),
        ("cover", "vehicle_state_ft"),
        ("device_tracker", "location"),
    ):
        ent_reg.async_get_or_create(
            domain,
            "tesla_fleet",
            f"{TWIN_VIN}-{key}",
            config_entry=fleet_entry,
            device_id=device.id,
            translation_key=key,
            suggested_object_id=f"twin_{key}",
        )
    return device


def _custom_entry() -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        title="My Model Y",
        unique_id=f"tesla_custom:{CUSTOM_ID}",
        data={"source": "tesla_custom", "identifier": str(CUSTOM_ID)},
        options={"body": "model_y", "color": "red"},
    )


async def _setup(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)


def _where(north_m: float) -> dict:
    return {"latitude": HOME[0] + north_m / 111_195, "longitude": HOME[1]}


async def _vehicles(hass_ws_client, hass: HomeAssistant) -> list[dict]:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "tesla_dashboard/vehicles"})
    msg = await client.receive_json()
    assert msg["success"]
    return msg["result"]


async def _track_points(hass_ws_client, hass: HomeAssistant, entry_id: str) -> list:
    client = await hass_ws_client(hass)
    now = dt_util.utcnow().timestamp()
    await client.send_json_auto_id(
        {
            "type": "tesla_dashboard/track",
            "entry_id": entry_id,
            "start": now - 86400,
            "end": now + 86400,
        }
    )
    msg = await client.receive_json()
    assert msg["success"], msg
    return msg["result"]["points"]


async def test_switch_from_tesla_custom_to_fleet(
    hass: HomeAssistant, twin: dr.DeviceEntry, hass_ws_client, freezer
) -> None:
    """The same entry reads the car from Fleet and keeps history and last values."""
    entry = _custom_entry()
    await _setup(hass, entry)
    entry_id = entry.entry_id

    # While read from Tesla Custom: a position and a real range value, which then
    # becomes unavailable (it is only in the memory, not yet written to disk).
    hass.states.async_set(CUSTOM_TRACKER, "not_home", _where(0))
    hass.states.async_set(CUSTOM_BATTERY, "60")
    hass.states.async_set(CUSTOM_RANGE, "300")
    await hass.async_block_till_done(wait_background_tasks=True)
    hass.states.async_set(CUSTOM_RANGE, "unavailable")
    await hass.async_block_till_done(wait_background_tasks=True)
    assert len(await _track_points(hass_ws_client, hass, entry_id)) == 1

    result = await entry.start_reconfigure_flow(hass)
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "reconfigure"
    options = result["data_schema"].schema["source"].config["options"]
    assert {o["value"] for o in options} == {"tesla_custom", "tesla_fleet"}

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"source": "tesla_fleet"}
    )
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "reconfigure_successful"
    await hass.async_block_till_done(wait_background_tasks=True)

    entry = hass.config_entries.async_get_entry(entry_id)
    assert entry is not None
    assert entry.data == {"source": "tesla_fleet", "identifier": TWIN_VIN}
    assert entry.unique_id == f"tesla_fleet:{TWIN_VIN}"
    assert entry.title == "My Model Y"
    assert entry.options["color"] == "red"
    assert entry.state is ConfigEntryState.LOADED

    [car] = await _vehicles(hass_ws_client, hass)
    assert car["entry_id"] == entry_id
    assert car["source"] == "tesla_fleet"
    assert car["entities"]["battery_level"] == TWIN_BATTERY
    # The value saved from Tesla Custom is still there, under its own entity.
    assert car["last_known"][CUSTOM_RANGE]["state"] == "300"
    assert TWIN_FRUNK not in car["last_known"]

    # The history goes on with the tracker of Tesla Fleet.
    freezer.tick(timedelta(minutes=5))
    hass.states.async_set(TWIN_TRACKER, "not_home", _where(500))
    hass.states.async_set(TWIN_BATTERY, "61")
    hass.states.async_set(TWIN_FRUNK, "closed")
    await hass.async_block_till_done(wait_background_tasks=True)
    assert len(await _track_points(hass_ws_client, hass, entry_id)) == 2
    [car] = await _vehicles(hass_ws_client, hass)
    assert car["last_known"][TWIN_FRUNK]["state"] == "closed"
    assert car["last_known"][CUSTOM_RANGE]["state"] == "300"


async def test_taken_source_is_refused(
    hass: HomeAssistant, twin: dr.DeviceEntry
) -> None:
    """The car already has an entry from Tesla Fleet: no second one on the same source."""
    entry = _custom_entry()
    await _setup(hass, entry)
    other = MockConfigEntry(
        domain=DOMAIN,
        title="Twin",
        unique_id=f"tesla_fleet:{TWIN_VIN}",
        data={"source": "tesla_fleet", "identifier": TWIN_VIN},
        options={"body": "model_y", "color": "white"},
    )
    await _setup(hass, other)

    result = await entry.start_reconfigure_flow(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"source": "tesla_fleet"}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"source": "already_configured"}
    assert entry.data == {"source": "tesla_custom", "identifier": str(CUSTOM_ID)}
    assert entry.unique_id == f"tesla_custom:{CUSTOM_ID}"


async def test_same_source_changes_nothing(
    hass: HomeAssistant, twin: dr.DeviceEntry
) -> None:
    """Confirming the current source leaves the entry alone."""
    entry = _custom_entry()
    await _setup(hass, entry)
    result = await entry.start_reconfigure_flow(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"source": "tesla_custom"}
    )
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "source_unchanged"
    assert entry.unique_id == f"tesla_custom:{CUSTOM_ID}"


async def test_only_one_source(hass: HomeAssistant, sources: Sources) -> None:
    """A car seen by a single integration has nothing to switch to."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Fleet car",
        unique_id=f"tesla_fleet:{FLEET_VIN}",
        data={"source": "tesla_fleet", "identifier": FLEET_VIN},
        options={"body": "model_3", "color": "red"},
    )
    await _setup(hass, entry)
    result = await entry.start_reconfigure_flow(hass)
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "no_other_source"


async def test_source_gone_found_by_vin(hass: HomeAssistant, sources: Sources) -> None:
    """The integration the car came from is gone: the car is found again by its VIN."""
    dev_reg = dr.async_get(hass)
    ent_reg = er.async_get(hass)
    teslemetry = MockConfigEntry(domain="teslemetry", title="Teslemetry")
    teslemetry.add_to_hass(hass)
    device = dev_reg.async_get_or_create(
        config_entry_id=teslemetry.entry_id,
        identifiers={("teslemetry", "VINGONE0000000003")},
        manufacturer="Tesla",
        model="Model 3",
        name="Moved",
    )
    ent_reg.async_get_or_create(
        "sensor",
        "teslemetry",
        "VINGONE0000000003-charge_state_battery_level",
        config_entry=teslemetry,
        device_id=device.id,
        translation_key="charge_state_battery_level",
    )
    # Added from Tessie, which is no longer set up.
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Moved",
        unique_id="tessie:VINGONE0000000003",
        data={"source": "tessie", "identifier": "VINGONE0000000003"},
        options={"body": "model_3", "color": "red"},
    )
    entry.add_to_hass(hass)

    result = await entry.start_reconfigure_flow(hass)
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"source": "teslemetry"}
    )
    assert result["reason"] == "reconfigure_successful"
    assert entry.data == {"source": "teslemetry", "identifier": "VINGONE0000000003"}


@pytest.mark.parametrize(
    ("tracker", "kept"),
    [(TWIN_TRACKER, False), ("device_tracker.phone", True)],
)
async def test_position_option_after_reconfigure(
    hass: HomeAssistant, twin: dr.DeviceEntry, tracker: str, kept: bool
) -> None:
    """The chosen tracker is kept, unless it becomes the one of the new source."""
    registry = er.async_get(hass)
    known = registry.async_get(tracker)
    entry = _custom_entry()
    hass_options = {**entry.options, "location_entity": known.id if known else tracker}
    entry = MockConfigEntry(
        domain=DOMAIN,
        title=entry.title,
        unique_id=entry.unique_id,
        data=dict(entry.data),
        options=hass_options,
    )
    await _setup(hass, entry)

    result = await entry.start_reconfigure_flow(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"source": "tesla_fleet"}
    )
    assert result["reason"] == "reconfigure_successful"
    await hass.async_block_till_done(wait_background_tasks=True)
    assert ("location_entity" in entry.options) is kept
