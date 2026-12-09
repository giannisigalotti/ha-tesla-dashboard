"""Config flow: pick a car from a Tesla integration already set up."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import callback
from homeassistant.helpers.selector import (
    DeviceSelector,
    DeviceSelectorConfig,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
)
import voluptuous as vol

from .const import (
    COLORS,
    CONF_BODY,
    CONF_COLOR,
    CONF_ESPHOME_DEVICE,
    CONF_IDENTIFIER,
    CONF_SOURCE,
    CONF_STYLE,
    CONF_TRACK_DAYS,
    CONF_VEHICLE,
    DEFAULT_COLOR,
    DEFAULT_STYLE,
    DEFAULT_TRACK_DAYS,
    DOMAIN,
    MAX_TRACK_DAYS,
    SOURCE_NAMES,
    STYLES,
)
from .discovery import Vehicle, async_find_vehicles
from .roles import BODIES, guess_body


def appearance_schema(
    body: str,
    color: str,
    style: str = DEFAULT_STYLE,
    esphome_device: str = "",
    track_days: int = DEFAULT_TRACK_DAYS,
) -> vol.Schema:
    """Form fields for the look of the car."""
    return vol.Schema(
        {
            vol.Required(CONF_BODY, default=body): SelectSelector(
                SelectSelectorConfig(
                    options=list(BODIES),
                    translation_key=CONF_BODY,
                    mode=SelectSelectorMode.LIST,
                )
            ),
            vol.Required(CONF_COLOR, default=color): SelectSelector(
                SelectSelectorConfig(
                    options=list(COLORS),
                    translation_key=CONF_COLOR,
                    mode=SelectSelectorMode.DROPDOWN,
                )
            ),
            vol.Required(CONF_STYLE, default=style): SelectSelector(
                SelectSelectorConfig(
                    options=list(STYLES),
                    translation_key=CONF_STYLE,
                    mode=SelectSelectorMode.LIST,
                )
            ),
            # The ESPHome Tesla BLE device of this car, if there is one.
            vol.Optional(
                CONF_ESPHOME_DEVICE, description={"suggested_value": esphome_device}
            ): DeviceSelector(DeviceSelectorConfig(integration="esphome")),
            # How long the position history of the map is kept; 0 turns it off.
            vol.Required(CONF_TRACK_DAYS, default=track_days): NumberSelector(
                NumberSelectorConfig(
                    min=0,
                    max=MAX_TRACK_DAYS,
                    step=1,
                    mode=NumberSelectorMode.BOX,
                    unit_of_measurement="d",
                )
            ),
        }
    )


def appearance_options(user_input: dict[str, Any]) -> dict[str, Any]:
    """Options of an entry from the appearance form."""
    options = {
        CONF_BODY: user_input[CONF_BODY],
        CONF_COLOR: user_input[CONF_COLOR],
        CONF_STYLE: user_input.get(CONF_STYLE, DEFAULT_STYLE),
        CONF_TRACK_DAYS: int(user_input.get(CONF_TRACK_DAYS, DEFAULT_TRACK_DAYS)),
    }
    if user_input.get(CONF_ESPHOME_DEVICE):
        options[CONF_ESPHOME_DEVICE] = user_input[CONF_ESPHOME_DEVICE]
    return options


class TeslaDashboardConfigFlow(ConfigFlow, domain=DOMAIN):
    """One config entry per car (and per source integration)."""

    VERSION = 1

    def __init__(self) -> None:
        """Initialize the flow."""
        self._vehicle: Vehicle | None = None
        self._choices: dict[str, Vehicle] = {}

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Choose the car and the integration to read it from."""
        configured = {
            entry.unique_id
            for entry in self._async_current_entries(include_ignore=False)
        }
        self._choices = {
            v.device_id: v
            for v in async_find_vehicles(self.hass)
            if v.unique_id not in configured
        }
        if not self._choices:
            return self.async_abort(reason="no_vehicles")

        if user_input is not None:
            self._vehicle = self._choices[user_input[CONF_VEHICLE]]
            await self.async_set_unique_id(self._vehicle.unique_id)
            self._abort_if_unique_id_configured()
            return await self.async_step_appearance()

        options = [
            SelectOptionDict(
                value=v.device_id,
                label=f"{v.name} — {SOURCE_NAMES.get(v.source, v.source)}",
            )
            for v in self._choices.values()
        ]
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_VEHICLE): SelectSelector(
                        SelectSelectorConfig(
                            options=options, mode=SelectSelectorMode.LIST
                        )
                    )
                }
            ),
        )

    async def async_step_appearance(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Choose the look of the car."""
        assert self._vehicle is not None
        if user_input is not None:
            return self.async_create_entry(
                title=self._vehicle.name,
                data={
                    CONF_SOURCE: self._vehicle.source,
                    CONF_IDENTIFIER: self._vehicle.identifier,
                },
                options=appearance_options(user_input),
            )
        return self.async_show_form(
            step_id="appearance",
            data_schema=appearance_schema(
                guess_body(self._vehicle.model), DEFAULT_COLOR
            ),
            description_placeholders={"name": self._vehicle.name},
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        """Return the options flow."""
        return TeslaDashboardOptionsFlow()


class TeslaDashboardOptionsFlow(OptionsFlow):
    """Change the look of a car: drawing, colour, style, picture folder."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the appearance form."""
        if user_input is not None:
            return self.async_create_entry(data=appearance_options(user_input))
        options = self.config_entry.options
        return self.async_show_form(
            step_id="init",
            data_schema=appearance_schema(
                options.get(CONF_BODY, BODIES[0]),
                options.get(CONF_COLOR, DEFAULT_COLOR),
                # "photo" no longer exists: entries that had it get the default.
                style
                if (style := options.get(CONF_STYLE)) in STYLES
                else DEFAULT_STYLE,
                options.get(CONF_ESPHOME_DEVICE, ""),
                options.get(CONF_TRACK_DAYS, DEFAULT_TRACK_DAYS),
            ),
        )
