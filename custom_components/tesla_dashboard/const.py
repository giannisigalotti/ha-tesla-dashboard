"""Constants for the Tesla Dashboard integration."""

from __future__ import annotations

DOMAIN = "tesla_dashboard"

FRONTEND_FILE = "tesla-dashboard.js"
FRONTEND_URL = f"/{DOMAIN}/{FRONTEND_FILE}"

CONF_SOURCE = "source"
CONF_IDENTIFIER = "identifier"
CONF_VEHICLE = "vehicle"
CONF_BODY = "body"
CONF_COLOR = "color"
CONF_STYLE = "style"
CONF_ESPHOME_DEVICE = "esphome_device"
CONF_TRACK_DAYS = "track_days"
# Device tracker the position comes from, when it is not the one of the source
# integration (stored as entity registry id, or entity id if it has none).
CONF_LOCATION = "location_entity"

# hass.data key of the memory of last known values (entry id -> LastKnown).
KEY_LAST_KNOWN = f"{DOMAIN}_last_known"

# How long the thinned-out position history is kept (0 turns it off).
DEFAULT_TRACK_DAYS = 365
MAX_TRACK_DAYS = 3650

COLORS = ("white", "black", "silver", "grey", "blue", "red")
DEFAULT_COLOR = "white"

# How the card draws the car: "auto" is Tesla's configurator picture (drawn
# when it cannot be loaded), "drawing" always draws it.
STYLES = ("auto", "studio", "drawing")
DEFAULT_STYLE = "auto"

SOURCE_NAMES = {
    "tesla_fleet": "Tesla Fleet",
    "teslemetry": "Teslemetry",
    "tessie": "Tessie",
    "tesla_custom": "Tesla Custom Integration",
    "esphome": "ESPHome (Bluetooth)",
}
