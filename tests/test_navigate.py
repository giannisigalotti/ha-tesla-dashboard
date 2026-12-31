"""The navigate action, with the commands of every integration mocked."""

from __future__ import annotations

from collections.abc import Iterator
from enum import StrEnum
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, Mock, patch

from homeassistant.components.tesla_fleet.models import (
    TeslaFleetData,
    TeslaFleetVehicleData,
)
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import device_registry as dr, entity_registry as er
import pytest
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_mock_service,
)
from tesla_fleet_api.const import Scope
from tesla_fleet_api.tesla import VehicleFleet
import voluptuous as vol

from custom_components.tesla_dashboard import navigate
from custom_components.tesla_dashboard.const import DOMAIN
from custom_components.tesla_dashboard.discovery import async_find_vehicles

from .conftest import FLEET_VIN, Sources
from .test_tessie import tessie  # noqa: F401

PLACE = {"latitude": 45.5, "longitude": 9.25}
DONE = {"response": {"result": True, "reason": ""}}


@pytest.fixture(autouse=True)
def action(hass: HomeAssistant) -> Iterator[None]:
    """Register the action alone, without the card."""
    navigate.async_register(hass)
    yield
    # These integrations only look loaded: there is nothing to unload.
    for source in ("tesla_fleet", "teslemetry"):
        for entry in hass.config_entries.async_entries(source):
            entry.mock_state(hass, ConfigEntryState.NOT_LOADED)


async def send(hass: HomeAssistant, device_id: str, **values: Any) -> None:
    """Call the action."""
    await hass.services.async_call(
        DOMAIN, "navigate", {"device_id": device_id, **PLACE, **values}, blocking=True
    )


def start_fleet(hass: HomeAssistant) -> list[ServiceCall]:
    """Run Tesla Fleet with its action; return the calls it gets."""
    [entry] = hass.config_entries.async_entries("tesla_fleet")
    entry.mock_state(hass, ConfigEntryState.LOADED)
    return async_mock_service(hass, "tesla_fleet", "navigate_to_coordinates")


def add_car(hass: HomeAssistant, source: str, vin: str) -> dr.DeviceEntry:
    """Add a car of another integration of the Fleet family."""
    entry = MockConfigEntry(domain=source)
    entry.add_to_hass(hass)
    entry.mock_state(hass, ConfigEntryState.LOADED)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={(source, vin)}, name="Test"
    )
    for domain, key in (
        ("sensor", "charge_state_battery_level"),
        ("lock", "vehicle_state_locked"),
        ("device_tracker", "location"),
    ):
        er.async_get(hass).async_get_or_create(
            domain,
            source,
            f"{vin}-{key}",
            config_entry=entry,
            device_id=device.id,
            translation_key=key,
        )
    return device


async def test_tesla_fleet(hass: HomeAssistant, sources: Sources) -> None:
    """Tesla Fleet is used through its own action."""
    calls = start_fleet(hass)
    await send(hass, sources.fleet_device.id)
    assert [call.data for call in calls] == [
        {"device_id": sources.fleet_device.id, "gps": PLACE}
    ]


def connect_fleet(
    hass: HomeAssistant, *, signing: bool = False, state: str = "online"
) -> AsyncMock:
    """Give Tesla Fleet a car, with its real classes; return the requests to Tesla."""
    request = AsyncMock(return_value=DONE)
    api = VehicleFleet(Mock(_request=request), FLEET_VIN)
    if signing:
        api = SimpleNamespace(navigation_gps_request=request)
    [entry] = hass.config_entries.async_entries("tesla_fleet")
    car = TeslaFleetVehicleData(
        api=api,
        coordinator=SimpleNamespace(data={"state": state}),
        vin=FLEET_VIN,
        device={},
        signing=signing,
    )
    entry.runtime_data = TeslaFleetData([car], [], [Scope.VEHICLE_CMDS])
    return request


@pytest.fixture
def library_with_numbers(monkeypatch: pytest.MonkeyPatch) -> None:
    """Make the library of Tesla Fleet, of any version, look older than version 2."""
    monkeypatch.delattr("tesla_fleet_api.const.NavigationOrder", raising=False)


@pytest.mark.parametrize(("mode", "order"), [("next_stop", 2), ("last_stop", 3)])
async def test_tesla_fleet_stop(
    hass: HomeAssistant, sources: Sources, mode: str, order: int
) -> None:
    """A stop goes through the connection of Tesla Fleet, not through its action."""
    calls = start_fleet(hass)
    request = connect_fleet(hass)
    await send(hass, sources.fleet_device.id, mode=mode)
    request.assert_awaited_once()
    assert request.await_args.args[1].endswith("/command/navigation_gps_request")
    assert request.await_args.kwargs["json"] == {
        "lat": 45.5,
        "lon": 9.25,
        "order": order,
    }
    assert not calls


@pytest.mark.usefixtures("library_with_numbers")
@pytest.mark.parametrize(("mode", "order"), [("next_stop", 1), ("last_stop", 2)])
async def test_tesla_fleet_signed_stop(
    hass: HomeAssistant, sources: Sources, mode: str, order: int
) -> None:
    """Signed commands number the same choices in another way."""
    start_fleet(hass)
    request = connect_fleet(hass, signing=True)
    await send(hass, sources.fleet_device.id, mode=mode)
    request.assert_awaited_once_with(lat=45.5, lon=9.25, order=order)


@pytest.mark.parametrize("signing", [False, True])
async def test_tesla_fleet_stop_with_names(
    hass: HomeAssistant, sources: Sources, signing: bool
) -> None:
    """From version 2 the library takes names, whatever the connection."""

    class NavigationOrder(StrEnum):
        REPLACE = "replace"
        PREPEND = "prepend"
        APPEND = "append"

    start_fleet(hass)
    connect_fleet(hass, signing=signing)
    [entry] = hass.config_entries.async_entries("tesla_fleet")
    request = AsyncMock(return_value=DONE)
    entry.runtime_data.vehicles[0].api = SimpleNamespace(navigation_gps_request=request)
    with patch("tesla_fleet_api.const.NavigationOrder", NavigationOrder, create=True):
        await send(hass, sources.fleet_device.id, mode="next_stop")
    assert request.await_args.kwargs["order"] is NavigationOrder.PREPEND


async def test_tesla_fleet_stop_wakes_the_car_up(
    hass: HomeAssistant, sources: Sources
) -> None:
    """A car that sleeps is woken up first."""
    start_fleet(hass)
    request = connect_fleet(hass, state="asleep")
    request.side_effect = [{"response": {"state": "online"}}, DONE]
    await send(hass, sources.fleet_device.id, mode="next_stop")
    paths = [call.args[1].rsplit("/", 1)[1] for call in request.await_args_list]
    assert paths == ["wake_up", "navigation_gps_request"]


async def test_tesla_fleet_stop_refused(hass: HomeAssistant, sources: Sources) -> None:
    """A refusal is an error, and the trip is never replaced instead."""
    calls = start_fleet(hass)
    request = connect_fleet(hass)
    request.return_value = {"response": {"result": False, "reason": "no"}}
    with pytest.raises(HomeAssistantError):
        await send(hass, sources.fleet_device.id, mode="next_stop")
    request.assert_awaited_once()
    [entry] = hass.config_entries.async_entries("tesla_fleet")
    entry.runtime_data.scopes = []
    with pytest.raises(ServiceValidationError) as error:
        await send(hass, sources.fleet_device.id, mode="next_stop")
    assert error.value.translation_key == "commands_not_allowed"
    request.assert_awaited_once()
    assert not calls


@pytest.mark.usefixtures("library_with_numbers")
@pytest.mark.parametrize("missing", ["signing", "vin", "api"])
async def test_tesla_fleet_changed(
    hass: HomeAssistant, sources: Sources, missing: str
) -> None:
    """If its internal parts are not the known ones nothing is sent."""
    calls = start_fleet(hass)
    request = connect_fleet(hass)
    [entry] = hass.config_entries.async_entries("tesla_fleet")
    delattr(entry.runtime_data.vehicles[0], missing)
    with pytest.raises(HomeAssistantError) as error:
        await send(hass, sources.fleet_device.id, mode="next_stop")
    assert error.value.translation_key == "fleet_changed"
    request.assert_not_awaited()
    assert not calls


async def test_a_failure_is_not_sent_again(
    hass: HomeAssistant, sources: Sources
) -> None:
    """A refused command is told, and not sent again through Teslemetry."""
    start_fleet(hass)
    fleet = async_mock_service(
        hass,
        "tesla_fleet",
        "navigate_to_coordinates",
        raise_exception=HomeAssistantError("refused"),
    )
    add_car(hass, "teslemetry", FLEET_VIN)
    other = async_mock_service(hass, "teslemetry", "navigation_gps_request")
    with pytest.raises(HomeAssistantError, match="refused"):
        await send(hass, sources.fleet_device.id)
    assert len(fleet) == 1
    assert not other


async def test_older_home_assistant(hass: HomeAssistant, sources: Sources) -> None:
    """Before 2026.11 Tesla Fleet has no action."""
    start_fleet(hass)
    hass.services.async_remove("tesla_fleet", "navigate_to_coordinates")
    with pytest.raises(ServiceValidationError) as error:
        await send(hass, sources.fleet_device.id)
    assert error.value.translation_key == "cannot_navigate"


async def test_teslemetry(hass: HomeAssistant) -> None:
    """Teslemetry is used through its own action."""
    device = add_car(hass, "teslemetry", "VINTEST0000000003")
    calls = async_mock_service(hass, "teslemetry", "navigation_gps_request")
    await send(hass, device.id, mode="next_stop")
    assert [call.data for call in calls] == [
        {"device_id": device.id, "gps": PLACE, "order": 2}
    ]


async def test_the_chosen_integration_comes_first(
    hass: HomeAssistant, sources: Sources
) -> None:
    """With the same car in two integrations the picked one sends the command."""
    fleet = start_fleet(hass)
    device = add_car(hass, "teslemetry", FLEET_VIN)
    calls = async_mock_service(hass, "teslemetry", "navigation_gps_request")
    await send(hass, device.id)
    assert len(calls) == 1
    assert not fleet


async def test_another_integration_when_the_chosen_one_is_off(
    hass: HomeAssistant, sources: Sources
) -> None:
    """Tesla Fleet is not running: the same car is reached through Teslemetry."""
    add_car(hass, "teslemetry", FLEET_VIN)
    calls = async_mock_service(hass, "teslemetry", "navigation_gps_request")
    await send(hass, sources.fleet_device.id)
    assert len(calls) == 1


async def test_tessie(
    hass: HomeAssistant,
    tessie: MockConfigEntry,  # noqa: F811
) -> None:
    """The real Tessie integration gets the coordinates as text."""
    [car] = async_find_vehicles(hass)
    with patch(
        "tesla_fleet_api.tessie.Vehicle.navigation_request",
        new_callable=AsyncMock,
        return_value=DONE,
    ) as request:
        await send(hass, car.device_id)
        request.assert_awaited_once_with("45.500000,9.250000")
        with pytest.raises(ServiceValidationError) as error:
            await send(hass, car.device_id, mode="next_stop")
        assert error.value.translation_key == "only_replaces"
        request.assert_awaited_once()


async def test_cars_that_cannot(hass: HomeAssistant, sources: Sources) -> None:
    """Tesla Custom alone, and Tesla Fleet while it is not running."""
    for device in (sources.custom_device, sources.fleet_device):
        with pytest.raises(ServiceValidationError) as error:
            await send(hass, device.id)
        assert error.value.translation_key == "cannot_navigate"


async def test_wrong_calls(hass: HomeAssistant, sources: Sources) -> None:
    """What is not a car, and places that do not exist."""
    with pytest.raises(ServiceValidationError) as error:
        await send(hass, "missing")
    assert error.value.translation_key == "not_a_car"
    with pytest.raises(vol.Invalid):
        await send(hass, sources.fleet_device.id, latitude=91)
    with pytest.raises(vol.Invalid):
        await send(hass, sources.fleet_device.id, mode="other")
    assert hass.services.supports_response(DOMAIN, "navigate") is SupportsResponse.NONE
