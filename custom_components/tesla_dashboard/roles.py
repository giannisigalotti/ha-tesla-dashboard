"""Map the entities of the supported Tesla integrations to semantic roles.

Pure module (no Home Assistant imports) so it can be tested on its own.

Every supported source integration exposes the same car with different entity
keys. A *role* is what the dashboard needs ("battery level", "frunk", ...); each
source adapter says which ``(entity domain, key)`` plays that role.

The key of an entity is its ``translation_key`` when the integration sets one,
otherwise the part of its ``unique_id`` after the vehicle identifier:

- Fleet family (``tesla_fleet``, ``teslemetry``, ``tessie``): ``<VIN>-<key>``;
- ``tesla_custom`` (HACS): ``<vin>_<key>``.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
import re

# Sources -----------------------------------------------------------------

SOURCE_TESLA_FLEET = "tesla_fleet"
SOURCE_TESLEMETRY = "teslemetry"
SOURCE_TESSIE = "tessie"
SOURCE_TESLA_CUSTOM = "tesla_custom"
# Not a source of cars: an ESPHome device (Tesla BLE) the user links to a car.
SOURCE_ESPHOME = "esphome"

FLEET_FAMILY = (SOURCE_TESLA_FLEET, SOURCE_TESLEMETRY, SOURCE_TESSIE)
SUPPORTED_SOURCES = (*FLEET_FAMILY, SOURCE_TESLA_CUSTOM)

# Roles -------------------------------------------------------------------

BATTERY_LEVEL = "battery_level"
BATTERY_RANGE = "battery_range"
CHARGING = "charging"
CHARGER_POWER = "charger_power"
CHARGE_ENERGY_ADDED = "charge_energy_added"
CHARGE_LIMIT = "charge_limit"
CHARGE_CURRENT = "charge_current"
TIME_TO_FULL = "time_to_full"
CHARGE_COMPLETE_AT = "charge_complete_at"
CHARGE_CABLE = "charge_cable"
CHARGE_PORT_DOOR = "charge_port_door"
CHARGE_PORT_LATCH = "charge_port_latch"
CHARGE_SWITCH = "charge_switch"  # start and stop charging
LOCK = "lock"
DOORS = "doors"
DOOR_FRONT_LEFT = "door_front_left"
DOOR_FRONT_RIGHT = "door_front_right"
DOOR_REAR_LEFT = "door_rear_left"
DOOR_REAR_RIGHT = "door_rear_right"
WINDOWS = "windows"
WINDOWS_OPEN = "windows_open"
WINDOW_FRONT_LEFT = "window_front_left"
WINDOW_FRONT_RIGHT = "window_front_right"
WINDOW_REAR_LEFT = "window_rear_left"
WINDOW_REAR_RIGHT = "window_rear_right"
FRUNK = "frunk"
TRUNK = "trunk"
SUNROOF = "sunroof"
SENTRY_MODE = "sentry_mode"
CLIMATE = "climate"
INSIDE_TEMPERATURE = "inside_temperature"
OUTSIDE_TEMPERATURE = "outside_temperature"
ODOMETER = "odometer"
SHIFT_STATE = "shift_state"
SPEED = "speed"
LOCATION = "location"
TIRE_PRESSURE_FRONT_LEFT = "tire_pressure_front_left"
TIRE_PRESSURE_FRONT_RIGHT = "tire_pressure_front_right"
TIRE_PRESSURE_REAR_LEFT = "tire_pressure_rear_left"
TIRE_PRESSURE_REAR_RIGHT = "tire_pressure_rear_right"
ONLINE = "online"
ASLEEP = "asleep"
USER_PRESENT = "user_present"
PARKING_BRAKE = "parking_brake"
SOFTWARE_UPDATE = "software_update"
REFRESH = "refresh"
WAKE = "wake"
FLASH_LIGHTS = "flash_lights"
HONK = "honk"
KEYLESS_DRIVING = "keyless_driving"
DEFROST = "defrost"
SEAT_HEATER_FRONT_LEFT = "seat_heater_front_left"
SEAT_HEATER_FRONT_RIGHT = "seat_heater_front_right"
SEAT_HEATER_REAR_LEFT = "seat_heater_rear_left"
SEAT_HEATER_REAR_CENTER = "seat_heater_rear_center"
SEAT_HEATER_REAR_RIGHT = "seat_heater_rear_right"

# Adapters: role -> (entity domain, accepted keys) ------------------------

type Adapter = Mapping[str, tuple[str, tuple[str, ...]]]

FLEET_ADAPTER: Adapter = {
    BATTERY_LEVEL: (
        "sensor",
        # Tessie only exposes the usable level.
        ("charge_state_battery_level", "charge_state_usable_battery_level"),
    ),
    BATTERY_RANGE: ("sensor", ("charge_state_battery_range",)),
    CHARGING: ("sensor", ("charge_state_charging_state",)),
    CHARGER_POWER: ("sensor", ("charge_state_charger_power",)),
    CHARGE_ENERGY_ADDED: ("sensor", ("charge_state_charge_energy_added",)),
    CHARGE_LIMIT: ("number", ("charge_state_charge_limit_soc",)),
    CHARGE_CURRENT: ("number", ("charge_state_charge_current_request",)),
    TIME_TO_FULL: ("sensor", ("charge_state_minutes_to_full_charge",)),
    CHARGE_CABLE: ("binary_sensor", ("charge_state_conn_charge_cable",)),
    CHARGE_PORT_DOOR: ("cover", ("charge_state_charge_port_door_open",)),
    CHARGE_PORT_LATCH: ("lock", ("charge_state_charge_port_latch",)),
    CHARGE_SWITCH: (
        "switch",
        (
            "charge_state_charging_state",  # translation key
            "charge_state_user_charge_enable_request",
            "charge_state_charge_enable_request",  # Tessie
        ),
    ),
    LOCK: ("lock", ("vehicle_state_locked",)),
    DOOR_FRONT_LEFT: ("binary_sensor", ("vehicle_state_df",)),
    DOOR_FRONT_RIGHT: ("binary_sensor", ("vehicle_state_pf",)),
    DOOR_REAR_LEFT: ("binary_sensor", ("vehicle_state_dr",)),
    DOOR_REAR_RIGHT: ("binary_sensor", ("vehicle_state_pr",)),
    WINDOWS: ("cover", ("windows",)),
    WINDOW_FRONT_LEFT: ("binary_sensor", ("vehicle_state_fd_window",)),
    WINDOW_FRONT_RIGHT: ("binary_sensor", ("vehicle_state_fp_window",)),
    WINDOW_REAR_LEFT: ("binary_sensor", ("vehicle_state_rd_window",)),
    WINDOW_REAR_RIGHT: ("binary_sensor", ("vehicle_state_rp_window",)),
    FRUNK: ("cover", ("vehicle_state_ft",)),
    TRUNK: ("cover", ("vehicle_state_rt",)),
    SUNROOF: ("cover", ("vehicle_state_sun_roof_state",)),
    SENTRY_MODE: ("switch", ("vehicle_state_sentry_mode",)),
    CLIMATE: ("climate", ("driver_temp", "primary")),
    INSIDE_TEMPERATURE: ("sensor", ("climate_state_inside_temp",)),
    OUTSIDE_TEMPERATURE: ("sensor", ("climate_state_outside_temp",)),
    ODOMETER: ("sensor", ("vehicle_state_odometer",)),
    SHIFT_STATE: ("sensor", ("drive_state_shift_state",)),
    SPEED: ("sensor", ("drive_state_speed",)),
    LOCATION: ("device_tracker", ("location",)),
    TIRE_PRESSURE_FRONT_LEFT: ("sensor", ("vehicle_state_tpms_pressure_fl",)),
    TIRE_PRESSURE_FRONT_RIGHT: ("sensor", ("vehicle_state_tpms_pressure_fr",)),
    TIRE_PRESSURE_REAR_LEFT: ("sensor", ("vehicle_state_tpms_pressure_rl",)),
    TIRE_PRESSURE_REAR_RIGHT: ("sensor", ("vehicle_state_tpms_pressure_rr",)),
    ONLINE: ("binary_sensor", ("state",)),
    USER_PRESENT: ("binary_sensor", ("vehicle_state_is_user_present",)),
    SOFTWARE_UPDATE: ("update", ("vehicle_state_software_update_status", "update")),
    REFRESH: ("button", ("wake",)),
    FLASH_LIGHTS: ("button", ("flash_lights",)),
    HONK: ("button", ("honk",)),
    KEYLESS_DRIVING: ("button", ("enable_keyless_driving",)),
    DEFROST: ("switch", ("climate_state_defrost_mode",)),
    SEAT_HEATER_FRONT_LEFT: ("select", ("climate_state_seat_heater_left",)),
    SEAT_HEATER_FRONT_RIGHT: ("select", ("climate_state_seat_heater_right",)),
    SEAT_HEATER_REAR_LEFT: ("select", ("climate_state_seat_heater_rear_left",)),
    SEAT_HEATER_REAR_CENTER: ("select", ("climate_state_seat_heater_rear_center",)),
    SEAT_HEATER_REAR_RIGHT: ("select", ("climate_state_seat_heater_rear_right",)),
}

TESLA_CUSTOM_ADAPTER: Adapter = {
    BATTERY_LEVEL: ("sensor", ("battery",)),
    BATTERY_RANGE: ("sensor", ("range",)),
    CHARGING: ("binary_sensor", ("charging",)),
    CHARGER_POWER: ("sensor", ("charger_power",)),
    CHARGE_ENERGY_ADDED: ("sensor", ("energy_added",)),
    CHARGE_LIMIT: ("number", ("charge_limit",)),
    CHARGE_CURRENT: ("number", ("charging_amps",)),
    CHARGE_COMPLETE_AT: ("sensor", ("time_charge_complete",)),
    CHARGE_CABLE: ("binary_sensor", ("charger",)),
    CHARGE_PORT_DOOR: ("cover", ("charger_door",)),
    CHARGE_PORT_LATCH: ("lock", ("charge_port_latch",)),
    CHARGE_SWITCH: ("switch", ("charger",)),
    LOCK: ("lock", ("doors",)),
    DOORS: ("binary_sensor", ("doors",)),
    WINDOWS: ("cover", ("windows",)),
    WINDOWS_OPEN: ("binary_sensor", ("windows",)),
    FRUNK: ("cover", ("frunk",)),
    TRUNK: ("cover", ("trunk",)),
    SUNROOF: ("cover", ("sunroof",)),
    SENTRY_MODE: ("switch", ("sentry_mode",)),
    CLIMATE: ("climate", ("hvac_climate_system", "car_climate")),
    INSIDE_TEMPERATURE: ("sensor", ("temperature_inside",)),
    OUTSIDE_TEMPERATURE: ("sensor", ("temperature_outside",)),
    ODOMETER: ("sensor", ("odometer",)),
    SHIFT_STATE: ("sensor", ("shift_state",)),
    LOCATION: ("device_tracker", ("location_tracker",)),
    TIRE_PRESSURE_FRONT_LEFT: ("sensor", ("tpms_front_left",)),
    TIRE_PRESSURE_FRONT_RIGHT: ("sensor", ("tpms_front_right",)),
    TIRE_PRESSURE_REAR_LEFT: ("sensor", ("tpms_rear_left",)),
    TIRE_PRESSURE_REAR_RIGHT: ("sensor", ("tpms_rear_right",)),
    ONLINE: ("binary_sensor", ("online",)),
    ASLEEP: ("binary_sensor", ("asleep",)),
    USER_PRESENT: ("binary_sensor", ("user_present",)),
    PARKING_BRAKE: ("binary_sensor", ("parking_brake",)),
    SOFTWARE_UPDATE: ("update", ("software_update",)),
    REFRESH: ("button", ("force_data_update",)),
    WAKE: ("button", ("wake_up",)),
    FLASH_LIGHTS: ("button", ("flash_lights",)),
    HONK: ("button", ("horn",)),
    KEYLESS_DRIVING: ("button", ("remote_start",)),
    SEAT_HEATER_FRONT_LEFT: ("select", ("heated_seat_left",)),
    SEAT_HEATER_FRONT_RIGHT: ("select", ("heated_seat_right",)),
    SEAT_HEATER_REAR_LEFT: ("select", ("heated_seat_rear_left",)),
    SEAT_HEATER_REAR_CENTER: ("select", ("heated_seat_rear_center",)),
    SEAT_HEATER_REAR_RIGHT: ("select", ("heated_seat_rear_right",)),
}

# ESPHome "Tesla BLE" firmware (esphome-tesla-ble): the car over Bluetooth. It has
# no lock, climate or openings, so it only covers part of the roles.
ESPHOME_ADAPTER: Adapter = {
    BATTERY_LEVEL: ("sensor", ("battery",)),
    CHARGING: ("sensor", ("charging",)),
    CHARGER_POWER: ("sensor", ("charger_power",)),
    CHARGE_LIMIT: ("number", ("charging_limit",)),
    CHARGE_CURRENT: ("number", ("charging_amps",)),
    CHARGE_CABLE: ("binary_sensor", ("charger",)),
    CHARGE_PORT_DOOR: ("binary_sensor", ("charge_flap",)),
    CHARGE_SWITCH: ("switch", ("charging",)),
    DOORS: ("binary_sensor", ("doors",)),
    ASLEEP: ("binary_sensor", ("asleep",)),
    USER_PRESENT: ("binary_sensor", ("user_present",)),
    REFRESH: ("button", ("force_data_update",)),
    WAKE: ("button", ("wake_up",)),
}

ADAPTERS: Mapping[str, Adapter] = {
    **dict.fromkeys(FLEET_FAMILY, FLEET_ADAPTER),
    SOURCE_TESLA_CUSTOM: TESLA_CUSTOM_ADAPTER,
    SOURCE_ESPHOME: ESPHOME_ADAPTER,
}

# A device is a car (not a Powerwall or a Wall Connector) when it has this role.
REQUIRED_ROLE = BATTERY_LEVEL


@dataclass(frozen=True, slots=True)
class EntityInfo:
    """What the entity registry knows about one entity of the source device."""

    entity_id: str
    unique_id: str
    translation_key: str | None = None
    disabled: bool = False

    @property
    def domain(self) -> str:
        """Entity domain, e.g. ``sensor``."""
        return self.entity_id.split(".", 1)[0]


def entity_keys(source: str, entity: EntityInfo) -> set[str]:
    """Return the keys an entity can be matched by."""
    if source == SOURCE_ESPHOME:
        # ESPHome unique ids are "<mac>/<index>/<platform>/<name>".
        name = entity.unique_id.rsplit("/", 1)[-1]
        return {name.strip().lower().replace(" ", "_")}
    keys = {entity.translation_key} if entity.translation_key else set()
    separator = "_" if source == SOURCE_TESLA_CUSTOM else "-"
    if separator in entity.unique_id:
        keys.add(entity.unique_id.split(separator, 1)[1])
    return keys


def resolve_roles(source: str, entities: Iterable[EntityInfo]) -> dict[str, str]:
    """Return ``{role: entity_id}`` for the entities of one vehicle.

    Disabled entities are skipped; when several entities match a role, the
    first accepted key wins (keys are listed by preference).
    """
    adapter = ADAPTERS.get(source)
    if adapter is None:
        return {}
    index: dict[tuple[str, str], str] = {}
    for entity in entities:
        if entity.disabled:
            continue
        for key in entity_keys(source, entity):
            index.setdefault((entity.domain, key), entity.entity_id)
    roles: dict[str, str] = {}
    for role, (domain, keys) in adapter.items():
        for key in keys:
            if (domain, key) in index:
                roles[role] = index[(domain, key)]
                break
    return roles


_VIN = re.compile(r"[A-Z0-9]{17}", re.IGNORECASE)


def vehicle_vin(
    source: str, identifier: str, entities: Iterable[EntityInfo]
) -> str | None:
    """Return the VIN of a car, to recognise it in another source integration.

    The Fleet family uses the VIN as device identifier and as the first part of
    the unique ids (``<VIN>-<key>``); tesla_custom identifies the device by a
    numeric id but its unique ids start with the VIN too (``<vin>_<key>``).
    """
    if _VIN.fullmatch(identifier):
        return identifier.upper()
    separator = "_" if source == SOURCE_TESLA_CUSTOM else "-"
    for entity in entities:
        head = entity.unique_id.split(separator, 1)[0]
        if _VIN.fullmatch(head):
            return head.upper()
    return None


def is_vehicle(roles: Mapping[str, str]) -> bool:
    """Tell whether the resolved roles belong to a car."""
    return REQUIRED_ROLE in roles


# Body styles -------------------------------------------------------------

BODY_MODEL_3 = "model_3"
BODY_MODEL_Y = "model_y"
BODIES = (BODY_MODEL_3, BODY_MODEL_Y)


def guess_body(model: str | None) -> str:
    """Pick the drawing for a device model name.

    Only two generic drawings exist for now: sedans (Model 3, Model S) use the
    Model 3 one, SUVs and anything else (Model Y, Model X) the Model Y one.
    """
    text = (model or "").lower().replace(" ", "")
    if "model3" in text or "models" in text:
        return BODY_MODEL_3
    return BODY_MODEL_Y
