"""The position of a car taken from another tracker."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.tesla_dashboard.const import DOMAIN
from custom_components.tesla_dashboard.track import Point, should_record, thin

from .conftest import FLEET_VIN, Sources

OWN = "device_tracker.test_model_3_location"
FAST = "device_tracker.teslamate"
BATTERY = "sensor.test_model_3_charge_state_battery_level"
HOME = (41.9000, 12.5000)


def _where(north_m: float) -> dict:
    return {"latitude": HOME[0] + north_m / 111_195, "longitude": HOME[1]}


def _entry(options: dict | None = None) -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        title="Fleet car",
        unique_id=f"tesla_fleet:{FLEET_VIN}",
        data={"source": "tesla_fleet", "identifier": FLEET_VIN},
        options={"body": "model_3", "color": "red", **(options or {})},
    )


async def _setup(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)


async def _set(hass: HomeAssistant, entity_id: str, state: str, attrs=None) -> None:
    hass.states.async_set(entity_id, state, attrs or {})
    await hass.async_block_till_done(wait_background_tasks=True)


async def _ws(hass_ws_client, hass: HomeAssistant, message: dict):
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(message)
    msg = await client.receive_json()
    assert msg["success"], msg
    return msg["result"]


async def _car(hass_ws_client, hass: HomeAssistant) -> dict:
    [car] = await _ws(hass_ws_client, hass, {"type": "tesla_dashboard/vehicles"})
    return car


async def _points(hass_ws_client, hass: HomeAssistant, entry_id: str) -> list:
    now = dt_util.utcnow().timestamp()
    result = await _ws(
        hass_ws_client,
        hass,
        {
            "type": "tesla_dashboard/track",
            "entry_id": entry_id,
            "start": now - 86400,
            "end": now + 86400,
        },
    )
    return [round((p[1] - HOME[0]) * 111_195) for p in result["points"]]


async def _choose(hass: HomeAssistant, entry: MockConfigEntry, tracker: str | None):
    result = await hass.config_entries.options.async_init(entry.entry_id)
    user_input = {"body": "model_3", "color": "red", "style": "auto", "track_days": 365}
    if tracker:
        user_input["location_entity"] = tracker
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], user_input
    )
    await hass.async_block_till_done(wait_background_tasks=True)
    return result


async def test_option_keeps_history_and_only_moves_the_position(
    hass: HomeAssistant, sources: Sources, hass_ws_client, freezer
) -> None:
    """The chosen tracker replaces the position only; the history goes on."""
    entry = _entry()
    await _setup(hass, entry)
    await _set(hass, OWN, "not_home", _where(0))
    freezer.tick(timedelta(minutes=1))
    await _set(hass, FAST, "not_home", _where(100))
    assert await _points(hass_ws_client, hass, entry.entry_id) == [0]

    result = await _choose(hass, entry, FAST)
    assert result["type"] is FlowResultType.CREATE_ENTRY
    car = await _car(hass_ws_client, hass)
    assert car["entities"]["location"] == FAST
    assert car["location_fallback"] == OWN
    assert car["entities"]["battery_level"] == BATTERY
    assert await _points(hass_ws_client, hass, entry.entry_id) == [0, 100]

    freezer.tick(timedelta(minutes=1))
    await _set(hass, FAST, "not_home", _where(200))
    # While the chosen tracker works, the one of the car is ignored.
    freezer.tick(timedelta(minutes=1))
    await _set(hass, OWN, "not_home", _where(900))
    assert await _points(hass_ws_client, hass, entry.entry_id) == [0, 100, 200]
    car = await _car(hass_ws_client, hass)
    assert car["last_known"][FAST]["attributes"]["latitude"] == _where(200)["latitude"]

    # Back to empty: the tracker of the car again.
    await _choose(hass, entry, None)
    assert "location_entity" not in entry.options
    car = await _car(hass_ws_client, hass)
    assert car["entities"]["location"] == OWN
    assert car["location_fallback"] is None


async def test_fallback_while_the_chosen_tracker_is_unavailable(
    hass: HomeAssistant, sources: Sources, hass_ws_client, freezer
) -> None:
    """Without a position from the chosen tracker the car's own one is used."""
    entry = _entry({"location_entity": FAST})
    await _set(hass, FAST, "not_home", _where(0))
    await _setup(hass, entry)
    freezer.tick(timedelta(minutes=1))
    await _set(hass, FAST, "unavailable")
    await _set(hass, OWN, "not_home", _where(300))
    freezer.tick(timedelta(minutes=1))
    await _set(hass, FAST, "not_home", _where(400))
    assert await _points(hass_ws_client, hass, entry.entry_id) == [0, 300, 400]


async def test_tracker_gone(
    hass: HomeAssistant, sources: Sources, hass_ws_client
) -> None:
    """A tracker removed from the registry: the car's own one."""
    entry = _entry({"location_entity": "0123456789abcdef0123456789abcdef"})
    await _setup(hass, entry)
    car = await _car(hass_ws_client, hass)
    assert car["entities"]["location"] == OWN
    assert car["location_fallback"] is None


async def test_renamed_tracker_is_followed(
    hass: HomeAssistant, sources: Sources, hass_ws_client
) -> None:
    """The option stores the registry id."""
    registry = er.async_get(hass)
    tracker = registry.async_get_or_create(
        "device_tracker", "mqtt", "car-gps", suggested_object_id="teslamate"
    )
    entry = _entry()
    await _setup(hass, entry)
    await _choose(hass, entry, tracker.entity_id)
    assert entry.options["location_entity"] == tracker.id

    registry.async_update_entity(
        tracker.entity_id, new_entity_id="device_tracker.renamed"
    )
    car = await _car(hass_ws_client, hass)
    assert car["entities"]["location"] == "device_tracker.renamed"


async def test_tracker_without_coordinates_is_refused(
    hass: HomeAssistant, sources: Sources
) -> None:
    """A router tracker cannot draw a route."""
    entry = _entry()
    await _setup(hass, entry)
    await _set(hass, "device_tracker.router", "home", {"source_type": "router"})
    result = await _choose(hass, entry, "device_tracker.router")
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"location_entity": "no_coordinates"}
    assert "location_entity" not in entry.options


def test_one_position_a_second_is_thinned() -> None:
    """Ten minutes at one position a second (20 m/s) keep one point every 10 s."""
    drive = [
        Point(t, HOME[0] + t * 20 / 111_195, HOME[1], "not_home") for t in range(600)
    ]
    assert len(thin(drive)) == 60
    parked = [Point(600 + t, HOME[0], HOME[1], "home") for t in range(3600)]
    assert len(thin(parked)) == 1
    assert not should_record(parked[0], parked[-1])
