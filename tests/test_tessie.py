"""The real Tessie integration, with its API mocked, seen by Tesla Dashboard.

``fixtures/tessie_vehicles.json`` is the vehicle list used by the Tessie tests of
Home Assistant core (Apache License 2.0): a synthetic Model 3 named "Test".
"""

from __future__ import annotations

from collections.abc import AsyncIterator
import json
from pathlib import Path
from unittest.mock import AsyncMock, patch

from homeassistant import config_entries
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.tesla_dashboard import roles
from custom_components.tesla_dashboard.const import DOMAIN
from custom_components.tesla_dashboard.discovery import async_find_vehicles

FIXTURE = Path(__file__).parent / "fixtures" / "tessie_vehicles.json"
VIN = "VINVINVIN"


@pytest.fixture
async def tessie(hass: HomeAssistant) -> AsyncIterator[MockConfigEntry]:
    """Set up the Tessie integration of Home Assistant with one synthetic car."""
    vehicles = json.loads(FIXTURE.read_text())
    entry = MockConfigEntry(domain="tessie", data={"access_token": "token"})
    entry.add_to_hass(hass)
    with (
        patch(
            "tesla_fleet_api.tessie.Tessie.list_vehicles",
            new_callable=AsyncMock,
            return_value=vehicles,
        ),
        patch(
            "homeassistant.components.tessie.Tessie.scopes",
            new_callable=AsyncMock,
            return_value=["openid", "offline_access", "vehicle_device_data"],
        ),
        patch(
            "tesla_fleet_api.tessie.Vehicle.state",
            new_callable=AsyncMock,
            return_value=vehicles["results"][0]["last_state"],
        ),
    ):
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
        yield entry


async def test_tessie_car_is_found(
    hass: HomeAssistant, tessie: MockConfigEntry
) -> None:
    """The Tessie car is a car, with every role of the Fleet family."""
    found = async_find_vehicles(hass)
    assert len(found) == 1
    car = found[0]
    assert (car.source, car.identifier, car.model) == ("tessie", VIN, "Model 3")
    assert roles.guess_body(car.model) == roles.BODY_MODEL_3
    assert sorted(set(roles.FLEET_ADAPTER) - set(car.roles)) == []

    def state(role: str) -> str:
        return hass.states.get(car.roles[role]).state

    assert state(roles.BATTERY_LEVEL) == "75"
    assert state(roles.CHARGING) == "charging"
    assert car.roles[roles.CHARGE_SWITCH].startswith("switch.")
    assert state(roles.CHARGE_SWITCH) == "on"
    assert state(roles.ONLINE) == "on"
    assert state(roles.LOCK) == "locked"
    assert state(roles.FRUNK) == "closed"
    assert state(roles.TRUNK) == "closed"
    assert state(roles.CHARGE_PORT_DOOR) == "open"
    assert state(roles.SHIFT_STATE) == "p"
    assert state(roles.CLIMATE) == "off"
    assert car.roles[roles.REFRESH].startswith("button.")


async def test_tessie_car_through_the_flow(
    hass: HomeAssistant, tessie: MockConfigEntry, hass_ws_client
) -> None:
    """The Tessie car can be added and reaches the card with its entities."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    options = result["data_schema"].schema["vehicle"].config["options"]
    assert len(options) == 1

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"vehicle": options[0]["value"]}
    )
    assert result["step_id"] == "appearance"
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"body": "model_3", "color": "white"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"] == {"source": "tessie", "identifier": VIN}
    await hass.async_block_till_done()

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "tesla_dashboard/vehicles"})
    msg = await client.receive_json()
    assert msg["success"]
    [car] = msg["result"]
    assert car["source"] == "tessie"
    assert set(roles.FLEET_ADAPTER) <= set(car["entities"])
    battery = hass.states.get(car["entities"]["battery_level"])
    assert battery.state == "75"
