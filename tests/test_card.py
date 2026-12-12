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
