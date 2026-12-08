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

COLORS = ("white", "black", "silver", "grey", "blue", "red")
DEFAULT_COLOR = "white"

SOURCE_NAMES = {
    "tesla_fleet": "Tesla Fleet",
    "teslemetry": "Teslemetry",
    "tessie": "Tessie",
    "tesla_custom": "Tesla Custom Integration",
}
