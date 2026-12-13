"""The few rules of the card about the position, run with Node when it is there."""

from __future__ import annotations

import json
from pathlib import Path
import shutil
import subprocess

import pytest

CARD = (
    Path(__file__).parents[1]
    / "custom_components/tesla_dashboard/frontend/tesla-dashboard.js"
)

SCRIPT = """
globalThis.HTMLElement = class {};
const { withSource, liveTracker } = await import(process.argv[1]);
const car = {
  source: "tesla_fleet",
  entities: { location: "device_tracker.chosen", lock: "lock.fleet" },
  sources: [
    { source: "tesla_custom", entities: { location: "device_tracker.custom", lock: "lock.custom" } },
  ],
};
const states = {
  "device_tracker.router": { state: "home", attributes: {} },
  "device_tracker.gps": { state: "home", attributes: { latitude: 1 } },
};
console.log(JSON.stringify({
  overridden: withSource(car, "tesla_custom").entities,
  noCoordinates: liveTracker(states, "device_tracker.router", "device_tracker.gps"),
  missing: liveTracker(states, "device_tracker.nowhere", "device_tracker.gps"),
  working: liveTracker(states, "device_tracker.gps", "device_tracker.router"),
  neither: liveTracker(states, "device_tracker.nowhere", null),
}));
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="Node is not installed")
def test_position_rules() -> None:
    """A card source keeps the chosen position; a tracker without one gives way."""
    out = subprocess.run(
        ["node", "--input-type=module", "-e", SCRIPT, CARD.as_uri()],
        capture_output=True,
        check=True,
        text=True,
    )
    assert json.loads(out.stdout) == {
        "overridden": {"location": "device_tracker.chosen", "lock": "lock.custom"},
        "noCoordinates": "device_tracker.gps",
        "missing": "device_tracker.gps",
        "working": "device_tracker.gps",
        "neither": "device_tracker.nowhere",
    }


TIRES_SCRIPT = """
globalThis.HTMLElement = class {};
const { tirePressures } = await import(process.argv[1]);
const entities = Object.fromEntries(
  ["front_left", "front_right", "rear_left", "rear_right"].map((k) => [`tire_pressure_${k}`, `sensor.${k}`]),
);
const state = (value, unit) => ({ state: String(value), attributes: { unit_of_measurement: unit } });
const states = {
  "sensor.front_left": state(45.6869, "psi"),
  "sensor.front_right": state(2.56, "bar"),
  "sensor.rear_left": state(240, "kPa"),
  "sensor.rear_right": state("unknown", "psi"),
};
const hass = (length, data = states) => ({ language: "en", config: { unit_system: { length } }, states: data });
console.log(JSON.stringify({
  metric: tirePressures(hass("km"), entities),
  imperial: tirePressures(hass("mi"), entities).tires.map((t) => t.text),
  none: tirePressures(hass("km", {}), entities),
}));
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="Node is not installed")
def test_tire_pressures() -> None:
    """Pressures in any unit are written in bar or psi, the low ones marked."""
    out = subprocess.run(
        ["node", "--input-type=module", "-e", TIRES_SCRIPT, CARD.as_uri()],
        capture_output=True,
        check=True,
        text=True,
    )
    result = json.loads(out.stdout)
    assert result["metric"]["unit"] == "bar"
    assert [(t["text"], t["low"]) for t in result["metric"]["tires"]] == [
        ("3.1", False),
        ("2.6", False),
        ("2.4", True),
        ("\u2013", False),
    ]
    assert result["imperial"] == ["46", "37", "35", "\u2013"]
    assert result["none"] is None
