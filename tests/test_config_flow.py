"""Tests for the config and options flows."""

from __future__ import annotations

from homeassistant import config_entries
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
import voluptuous as vol

from custom_components.tesla_dashboard.const import DOMAIN

from .conftest import CUSTOM_ID, FLEET_VIN, Sources


async def test_no_vehicles(hass: HomeAssistant) -> None:
    """Without a source integration the flow aborts."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "no_vehicles"


async def test_full_flow(hass: HomeAssistant, sources: Sources) -> None:
    """Pick the Fleet car, keep the guessed drawing, choose a colour."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    options = result["data_schema"].schema["vehicle"].config["options"]
    # Two cars, the Powerwall is left out.
    assert {o["value"] for o in options} == {
        sources.fleet_device.id,
        sources.custom_device.id,
    }

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"vehicle": sources.fleet_device.id}
    )
    assert result["step_id"] == "appearance"
    defaults = {
        str(k): k.default()
        for k in result["data_schema"].schema
        if k.default is not vol.UNDEFINED
    }
    assert defaults == {
        "body": "model_3",
        "color": "white",
        "style": "auto",
        "track_days": 365,
    }

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"body": "model_3", "color": "red"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Test Model 3"
    assert result["data"] == {"source": "tesla_fleet", "identifier": FLEET_VIN}
    assert result["options"] == {
        "body": "model_3",
        "color": "red",
        "style": "auto",
        "track_days": 365,
    }
    assert result["result"].unique_id == f"tesla_fleet:{FLEET_VIN}"

    # The configured car is no longer offered.
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    options = result["data_schema"].schema["vehicle"].config["options"]
    assert [o["value"] for o in options] == [sources.custom_device.id]


async def test_tesla_custom_car(hass: HomeAssistant, sources: Sources) -> None:
    """The tesla_custom car uses its numeric id and gets the Model Y drawing."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"vehicle": sources.custom_device.id}
    )
    defaults = {
        str(k): k.default()
        for k in result["data_schema"].schema
        if k.default is not vol.UNDEFINED
    }
    assert defaults["body"] == "model_y"
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"body": "model_y", "color": "blue"}
    )
    assert result["data"] == {"source": "tesla_custom", "identifier": str(CUSTOM_ID)}
    await hass.async_block_till_done()
    assert result["result"].state is config_entries.ConfigEntryState.LOADED


async def test_options_flow(hass: HomeAssistant, sources: Sources) -> None:
    """The drawing and the colour can be changed later."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"vehicle": sources.fleet_device.id}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"body": "model_3", "color": "white"}
    )
    entry = result["result"]
    await hass.async_block_till_done()

    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            "body": "model_y",
            "color": "black",
            "style": "3d",
        },
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert entry.options == {
        "body": "model_y",
        "color": "black",
        "style": "3d",
        "track_days": 365,
    }
    assert entry.state is config_entries.ConfigEntryState.LOADED

    # The form shows the current choice.
    result = await hass.config_entries.options.async_init(entry.entry_id)
    schema = {str(k): k for k in result["data_schema"].schema}
    assert schema["style"].default() == "3d"
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {"body": "model_y", "color": "black", "style": "studio", "track_days": 365},
    )
    await hass.async_block_till_done()
    assert entry.options == {
        "body": "model_y",
        "color": "black",
        "style": "studio",
        "track_days": 365,
    }


def test_style_choices() -> None:
    """The drawing is no longer offered, but an entry that has it keeps it."""
    from custom_components.tesla_dashboard.config_flow import appearance_schema

    def options(style: str) -> list[str]:
        schema = {
            str(k): v
            for k, v in appearance_schema("model_3", "white", style).schema.items()
        }
        return schema["style"].config["options"]

    assert options("auto") == ["auto", "studio", "3d"]
    assert options("drawing") == ["auto", "studio", "3d", "drawing"]
