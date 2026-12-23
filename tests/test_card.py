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


BUTTONS_SCRIPT = """
globalThis.HTMLElement = class {};
const m = await import(process.argv[1]);
const config = {
  buttons: {
    lock: "lock.other",
    frunk: { hide: true },
    honk: { confirm: false, icon: "mdi:bullhorn" },
    trunk: { confirm: true, confirm_text: "Sure?" },
  },
  custom_buttons: [
    { name: "Gate", icon: "mdi:gate" },
    { name: "Lights", show: ["controls"] },
    {},
  ],
};
const U = { askUnlock: "unlock", askLock: "lock", askFrunk: "frunk", askGeneric: "generic" };
const car = { entities: { lock: "lock.car", frunk: "cover.frunk" } };
console.log(JSON.stringify({
  plain: m.buttonOption(config, "lock"),
  object: m.buttonOption(config, "frunk"),
  none: m.buttonOption(config, "windows"),
  entities: m.cardVehicle(car, config).entities,
  unlock: m.needsConfirm("lock", {}, "unlocked"),
  lockUp: m.needsConfirm("lock", {}, "locked"),
  frunkOpen: m.needsConfirm("frunk", {}, "open"),
  frunkButton: m.needsConfirm("frunk", {}, undefined),
  honkOff: m.needsConfirm("honk", m.buttonOption(config, "honk"), undefined),
  climate: m.needsConfirm("climate", {}, "heat_cool"),
  forced: m.needsConfirm("climate", { confirm: true }, "off"),
  textUnlock: m.confirmText("lock", {}, "unlocked", U),
  textLock: m.confirmText("lock", {}, "locked", U),
  textOwn: m.confirmText("trunk", m.buttonOption(config, "trunk"), "open", U),
  textOther: m.confirmText("climate", {}, "off", U),
  main: m.customButtons(config, "main").map((b) => b.index),
  controls: m.customButtons(config, "controls").map((b) => b.index),
  active: [{ state: "open" }, { state: "closed" }, { state: "on" }, { state: "0" }, undefined].map(m.isActive),
  editor: m.editorButtons(config, { lock: "lock.car", frunk: "cover.frunk" }),
}));
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="Node is not installed")
def test_button_options() -> None:
    """Buttons can be hidden, changed and confirmed; custom buttons pick their views."""
    out = subprocess.run(
        ["node", "--input-type=module", "-e", BUTTONS_SCRIPT, CARD.as_uri()],
        capture_output=True,
        check=True,
        text=True,
    )
    data = json.loads(out.stdout)
    assert data["plain"] == {"entity": "lock.other"}
    assert data["object"] == {"hide": True}
    assert data["none"] == {}
    assert data["entities"] == {"lock": "lock.other", "frunk": "cover.frunk"}
    assert data["unlock"] is True
    assert data["lockUp"] is False
    assert data["frunkOpen"] is True
    assert data["frunkButton"] is True
    assert data["honkOff"] is False
    assert data["climate"] is False
    assert data["forced"] is True
    assert data["textUnlock"] == "unlock"
    assert data["textLock"] == "lock"
    assert data["textOwn"] == "Sure?"
    assert data["textOther"] == "generic"
    assert data["main"] == [0]
    assert data["controls"] == [0, 1]
    assert data["active"] == [True, False, True, False, False]
    assert data["editor"]["lock"] == {"entity": "lock.other", "confirm": "default"}
    assert data["editor"]["frunk"] == {
        "hide": True,
        "entity": "cover.frunk",
        "confirm": "default",
    }
    assert data["editor"]["honk"] == {"confirm": "never", "icon": "mdi:bullhorn"}


SOLID_SCRIPT = """
globalThis.HTMLElement = class {};
const m = await import(process.argv[1]);
console.log(JSON.stringify({
  models: m.MODELS_3D,
  model3: m.model3d("model_3", {}),
  modelY: m.model3d("model_y", {}),
  chosen: m.model3d("model_y", { model_3d: "model3_classic" }),
  unknown: m.model3d("model_3", { model_3d: "cybertruck" }),
  interiors: m.INTERIORS_3D,
  modes: [undefined, "auto", "3d", "studio", "drawing"].map(m.styleMode),
}));
"""


@pytest.mark.skipif(shutil.which("node") is None, reason="Node is not installed")
def test_style_3d() -> None:
    """Every 3D model has its file and its credit; the body picks the default one."""
    out = subprocess.run(
        ["node", "--input-type=module", "-e", SOLID_SCRIPT, CARD.as_uri()],
        capture_output=True,
        check=True,
        text=True,
    )
    data = json.loads(out.stdout)
    assert data["model3"] == "model3_highland"
    assert data["modelY"] == "modely_classic"
    assert data["chosen"] == "model3_classic"
    assert data["unknown"] == "model3_highland"
    folder = CARD.parent / "3d"
    bundle = (folder / "tesla-dashboard-3d.js").read_text()
    licences = (folder / "LICENSES.md").read_text()
    for model in data["models"]:
        file = model.replace("_", "-") + ".glb"
        assert (folder / "models" / file).is_file()
        assert f'"{file}"' in bundle
        assert file in licences
    # 3D is the default; Tesla's pictures are loaded only when asked for.
    assert data["modes"] == ["solid", "solid", "solid", "studio", "drawing"]
    # The seat colours of the card are those the 3D module knows.
    assert data["interiors"] == ["black", "white"]
    assert "black:" in bundle and "white:" in bundle
    assert '"Ln7Mtl"' in bundle and '"Seats"' in bundle
