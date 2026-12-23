"""Constants for the Tesla Dashboard integration."""

from __future__ import annotations

DOMAIN = "tesla_dashboard"

FRONTEND_FILE = "tesla-dashboard.js"
FRONTEND_URL = f"/{DOMAIN}/{FRONTEND_FILE}"
# The 3D style (three.js and the car models), next to the card.
FRONTEND_3D_URL = f"/{DOMAIN}/3d"
FRONTEND_3D_FILE = "tesla-dashboard-3d.js"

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

# How the card shows the car: "auto" and "3d" are pictures made from 3D models
# (the drawing when the browser cannot do 3D), "studio" is Tesla's configurator
# picture (the drawing when it cannot be loaded), "drawing" always draws it. The
# drawing is no longer offered, but entries that chose it keep it.
STYLES = ("auto", "studio", "3d", "drawing")
STYLE_CHOICES = ("auto", "studio", "3d")
DEFAULT_STYLE = "auto"

SOURCE_NAMES = {
    "tesla_fleet": "Tesla Fleet",
    "teslemetry": "Teslemetry",
    "tessie": "Tessie",
    "tesla_custom": "Tesla Custom Integration",
    "esphome": "ESPHome (Bluetooth)",
}
