"""Config flow: pick a car from a Tesla integration already set up."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
    OptionsFlowWithReload,
)
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.selector import (
    DeviceSelector,
    DeviceSelectorConfig,
    EntitySelector,
    EntitySelectorConfig,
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
    CONF_LOCATION,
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
    STYLE_CHOICES,
    STYLES,
)
from .discovery import Vehicle, async_find_vehicles, async_get_vehicle, async_same_car
from .roles import BODIES, guess_body, vehicle_vin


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
                    options=[
                        *STYLE_CHOICES,
                        *([style] if style not in STYLE_CHOICES else []),
                    ],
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


def lacks_coordinates(hass: HomeAssistant, entity_id: str) -> bool:
    """Tell whether a tracker only says where it is by zone (router, Bluetooth)."""
    state = hass.states.get(entity_id)
    if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
        return False  # cannot tell now
    return state.attributes.get("latitude") is None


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

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Read the car from another integration that sees it (same device or VIN).

        The entry keeps its id, so its position history, last known values and the
        cards that point to it stay as they are.
        """
        entry = self._get_reconfigure_entry()
        current = async_get_vehicle(
            self.hass, entry.data[CONF_SOURCE], entry.data[CONF_IDENTIFIER]
        )
        if current is not None:
            same = async_same_car(self.hass, current)
        elif vin := vehicle_vin(
            entry.data[CONF_SOURCE], entry.data[CONF_IDENTIFIER], []
        ):
            # The integration the car came from is gone: find it by its VIN.
            same = [v for v in async_find_vehicles(self.hass) if v.vin == vin]
        else:
            same = []
        choices = {v.source: v for v in same}
        if not set(choices) - {entry.data[CONF_SOURCE]}:
            return self.async_abort(
                reason="no_other_source",
                description_placeholders={
                    "source": SOURCE_NAMES.get(
                        entry.data[CONF_SOURCE], entry.data[CONF_SOURCE]
                    )
                },
            )

        errors: dict[str, str] = {}
        if user_input is not None:
            chosen = choices[user_input[CONF_SOURCE]]
            if chosen.source == entry.data[CONF_SOURCE]:
                return self.async_abort(reason="source_unchanged")
            taken = {
                other.unique_id
                for other in self._async_current_entries(include_ignore=False)
                if other.entry_id != entry.entry_id
            }
            if chosen.unique_id in taken:
                errors[CONF_SOURCE] = "already_configured"
            else:
                # A position tracker that is the new source's own one needs no option.
                options = dict(entry.options)
                if er.async_resolve_entity_id(
                    er.async_get(self.hass), options.get(CONF_LOCATION, "")
                ) == chosen.roles.get("location"):
                    options.pop(CONF_LOCATION, None)
                return self.async_update_reload_and_abort(
                    entry,
                    options=options,
                    unique_id=chosen.unique_id,
                    data_updates={
                        CONF_SOURCE: chosen.source,
                        CONF_IDENTIFIER: chosen.identifier,
                    },
                )

        options = [
            SelectOptionDict(value=source, label=SOURCE_NAMES.get(source, source))
            for source in choices
        ]
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=vol.Schema(
                {
                    vol.Required(
                        CONF_SOURCE,
                        default=(user_input or {}).get(
                            CONF_SOURCE, entry.data[CONF_SOURCE]
                        ),
                    ): SelectSelector(
                        SelectSelectorConfig(
                            options=options, mode=SelectSelectorMode.LIST
                        )
                    )
                }
            ),
            errors=errors,
            description_placeholders={"name": entry.title},
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        """Return the options flow."""
        return TeslaDashboardOptionsFlow()


class TeslaDashboardOptionsFlow(OptionsFlowWithReload):
    """Change the look of a car; the entry is reloaded when the options change."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the appearance form and the position tracker."""
        errors: dict[str, str] = {}
        registry = er.async_get(self.hass)
        options = self.config_entry.options
        if user_input is not None:
            tracker = user_input.get(CONF_LOCATION)
            if tracker and lacks_coordinates(self.hass, tracker):
                errors[CONF_LOCATION] = "no_coordinates"
            else:
                data = appearance_options(user_input)
                if tracker:
                    # The registry id follows the entity if it is renamed.
                    entry = registry.async_get(tracker)
                    data[CONF_LOCATION] = entry.id if entry else tracker
                return self.async_create_entry(data=data)
        current = user_input or {
            **options,
            CONF_LOCATION: er.async_resolve_entity_id(
                registry, options.get(CONF_LOCATION, "")
            ),
        }
        schema = appearance_schema(
            current.get(CONF_BODY, BODIES[0]),
            current.get(CONF_COLOR, DEFAULT_COLOR),
            # "photo" no longer exists: entries that had it get the default.
            style if (style := current.get(CONF_STYLE)) in STYLES else DEFAULT_STYLE,
            current.get(CONF_ESPHOME_DEVICE, ""),
            current.get(CONF_TRACK_DAYS, DEFAULT_TRACK_DAYS),
        ).extend(
            {
                # Empty: the tracker of the integration the car is read from.
                vol.Optional(
                    CONF_LOCATION,
                    description={"suggested_value": current.get(CONF_LOCATION)},
                ): EntitySelector(EntitySelectorConfig(domain="device_tracker")),
            }
        )
        source = self.config_entry.data[CONF_SOURCE]
        return self.async_show_form(
            step_id="init",
            data_schema=schema,
            errors=errors,
            description_placeholders={"source": SOURCE_NAMES.get(source, source)},
        )
