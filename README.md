# Tesla Dashboard

[![hacs_badge](https://img.shields.io/badge/HACS-Default-41BDF5.svg)](https://hacs.xyz)
[![Validate](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/validate.yml/badge.svg)](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/validate.yml)
[![Tests](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/tests.yml)

🇮🇹 *[Leggi in italiano](README.it.md)*

A ready-made dashboard for your Tesla in the style of the app: battery, range,
charging, lock, frunk and trunk, charge port, climate and heated seats, with the car
drawn in its colour. Nothing to assemble.

It has **no credentials of its own**: it reads the cars you have already set up with
Tesla Fleet, Teslemetry, Tessie or the Tesla Custom Integration (HACS), sorts their
entities by role and hands them to the card.

> Unofficial integration, not affiliated with Tesla, Inc. Tesla, Model 3 and Model Y
> are trademarks of their respective owners.

## Requirements

One or more of Tesla Fleet, Teslemetry, Tessie or Tesla Custom Integration, already
set up with your car. Home Assistant 2025.11 or later.

## Installation

The quickest way, on any version, is this button: it opens the repository in
your Home Assistant.

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=giannisigalotti&repository=ha-tesla-dashboard&category=integration)

**Home Assistant 2026.11 or later: Marketplace** (HACS is now built into Home Assistant)

1. *Settings → Marketplace* and search for **Tesla Dashboard**.
2. Open the **Tesla Dashboard** page and select *Install*. An integration is usually
   ready without a restart; if one is needed, *Settings → System → Repairs* tells you.

**Home Assistant 2026.10 or earlier: HACS** (installed separately)

1. In HACS search for **Tesla Dashboard**.
2. Install **Tesla Dashboard** and restart Home Assistant.

**Manual:** copy `custom_components/tesla_dashboard` into your `custom_components`
folder and restart.

## Setup

*Settings → Devices & services → Add integration → Tesla Dashboard*: pick the car and
the integration to read it from (one entry per car), then the look: model, colour and
style. Change the look any time from the entry options.

**Changing the data source.** When the same car is in more than one Tesla integration (same
car or same VIN), you can switch the one it is read from without removing it: on the
car's entry open *⋮ → Reconfigure* and pick *Data from*. The position history, the last
known values and the cards that point to the car stay as they are; cards and sections
that do not set `source` follow the new one. This is useful, for example, to move from
Tesla Custom Integration (read only) to Tesla Fleet, Teslemetry or Tessie to get the
commands. If the car is only seen by one integration, add it to another one first.

**Position from another tracker, optional.** The sources are not equal about the
position: Tesla Fleet updates it about every 10 minutes while driving, Tesla Custom
Integration with TeslaMate about every second. In the car options (*Position from*) you can
pick any `device_tracker` with coordinates: it is used by the map and the position history
only, everything else stays on the data source, also when a card sets `source`. Empty means
the tracker of the data source. While the chosen tracker has no position (removed,
unavailable, no coordinates) the one of the data source is used. A phone works too, but it
follows the person, also away from the car. A tracker that stops updating but keeps its
last position is not detected.

**ESPHome (Bluetooth), optional.** If you have an
[esphome-tesla-ble](https://github.com/yoziru/esphome-tesla-ble) device, pick it in the
car options (*ESPHome device*): it becomes one more source for the commands of the card
and strategies (charge limit and current, data refresh, charge flap, doors, battery). It
does not replace the other integrations: it has no lock, climate or openings.

### Styles

- **Automatic / 3D** (the default): the car drawn by your browser from a 3D model shipped with the integration
  (Model 3 2024+, Model 3 2017–2023, Model Y 2020–2024; any colour; an open frunk or
  trunk turns orange; with the cable plugged in, a charging post and its cable stand
  beside the car). The browser draws a still picture once and keeps it, so it costs
  nothing afterwards. The option *Interactive 3D* (`interactive_3d: true`) lets you walk
  around the car of the main and charge views with a finger or the mouse. It is off by
  default because it can be heavy on older devices, although it draws only while you
  touch it. Where the browser cannot do 3D, the card shows the drawing instead.
- **Studio**: the car from Tesla's configurator, loaded by your browser on the fly
  (nothing is copied or stored); drawn when it cannot be loaded. These pictures come from
  Tesla's website and stay subject to its terms: they are loaded only if you choose this
  style.
- **Drawing**: cars drawn by this integration (Model 3 and Model Y, any colour, frunk
  and trunk that open, animated charging cable). No longer offered in the menus, it is
  what the card shows when the other styles cannot be shown; cards and cars that already
  use it keep it.

## The card

```yaml
type: custom:tesla-dashboard-card
vehicle: <entry id>   # optional with a single car
```

Four views (main, charge, controls, climate with the heated seats on the car seen from
above). Options of the visual editor: `vehicle`, `name`, `style` (`auto`, `studio`, `3d`,
`drawing`), `model_3d` (`model3_highland`, `model3_classic` or `modely_classic`; without it,
the one of the car's body), `interior_3d` (`black` or `white` seats; without it, those of
the model), `interactive_3d` (`true` to walk around the car; off by default), `view` (`charge`, `controls` or `climate` to pin the card to one view),
`source` (the integration the data is read from when several see the same car; without
it, the one chosen for the car, see *Changing the data source*),
`commands` (source integration of the commands, ESPHome included; the same car seen by two integrations is
matched by VIN), `buttons` (the buttons of the car, one by one) and `custom_buttons`
(buttons of your own).

### Buttons

Every button of the car can be hidden, get another icon, name or command, and ask before
running. Unlocking, opening the frunk, the trunk or the windows, flashing the lights, honking
and keyless driving ask by default; `confirm: false` turns that off. The question shows inside
the card. `custom_buttons` adds buttons of your own: in the main view (at most six round
buttons in all) and in the controls view, with any Home Assistant action. Everything can be
set in the visual editor.

```yaml
buttons:
  lock: lock.other_lock          # only another entity, as before
  frunk:
    hide: true                   # gone from every view
  honk:
    icon: mdi:bullhorn
    name: Horn
    confirm: false               # no question
  trunk:
    confirm_text: Open the trunk now?
  charge_port_door:
    tap_action:                  # instead of the command of the button
      action: perform-action
      perform_action: script.open_charge_port
custom_buttons:
  - name: Gate
    icon: mdi:gate
    entity: cover.gate           # optional: shown on while it is open
    show: [main, controls]       # default: both
    confirm: true
    confirm_text: Open the gate?
    tap_action:
      action: perform-action
      perform_action: cover.open_cover
      target:
        entity_id: cover.gate
```

Without `tap_action` a custom button toggles its `entity`.

The charge view has a **Start charging / Stop charging** button, on the charge switch of the
source that gives the commands. It shows when the cable is plugged in or the car is charging.

**Tyre pressures**: around the car seen from above in the controls view (`3d` and `drawing` styles), or
behind the *Tyres* tile (`studio` style). The main view warns about a tyre below 2.6 bar. In bar
where distances are in km, else in psi. With Tesla Fleet and Teslemetry the four pressure
sensors are disabled by default: enable them in Home Assistant.

At the top right of the main view there are two icons: *Refresh data* (the circular arrow)
and, when the source has a separate wake-up button (Tesla Custom Integration and ESPHome),
*Wake the car* (the crossed-out Zzz, highlighted while the car is asleep). With
Tesla Fleet, Teslemetry and Tessie the refresh icon is the wake-up command itself, since
they have no other; once the car answers, the card asks Home Assistant to read it at once
(otherwise Tesla Fleet only refreshes every 10 minutes). If the card reads its data from
Tesla Custom Integration while the command comes from another one (`commands`), the refresh
button of Tesla Custom is pressed too. With Tesla Custom Integration *Refresh data* also wakes
the car.

**After a restart with the car asleep.** Tesla Fleet and Teslemetry can start empty (Tessie
does not: it reads the last state kept by the Tessie service): most
sensors stay *unknown* until the car is awake during a refresh. The integration keeps the last
real value of the car's entities (in `.storage`, next to the position history; they are deleted
with the car) and the card shows them, with an orange *Last data* time next to the status, until the car
answers. Values that say what the car is doing right now (online, asleep, gear, speed) are
never taken from the old ones, and a value is only saved after the car has answered (before
that Tesla Fleet reports made-up values, such as a front trunk *open*).

### Commands with Tesla Custom Integration

Tesla Custom Integration set up with the plain Tesla login (Owner API) can only **read**
the car (and wake it): since 2024 Tesla refuses its commands on Model 3, Model Y and recent
Model S/X, because they are not signed with a key paired with the car. In the Home
Assistant log they show as `TeslaException`.

For the commands use **Tesla Fleet**, **Teslemetry** or **Tessie**, which sign them with
their *virtual key*. Pair it car by car with the link given by the integration (for Tesla
Fleet `https://tesla.com/_ak/<your app domain>`, opened on the phone with the Tesla app),
then tap the key card in the car. In the card set `commands` (*Commands from* in the
editor) to that integration; you can keep Tesla Custom for the data. An entity of Tesla
Custom set in `buttons` wins over `commands`.

### Send a destination to the car

The `tesla_dashboard.navigate` action sends a place to the navigation of the car:

```yaml
action: tesla_dashboard.navigate
data:
  device_id: <the car>
  latitude: 45.4642
  longitude: 9.19
  mode: next_stop
```

`mode` says what to do with the trip already set: `replace` (default), `next_stop` or
`last_stop`. **Tessie** can only replace the trip. It works with **Tesla Fleet** (from Home
Assistant 2026.11), **Teslemetry** and **Tessie**, and it can wake the car up. If the car
is in more than one integration, the one you choose is used, or another one when that is
not running or cannot do it. A command that fails is not sent again.

## Dashboard and sections

`custom:tesla-dashboard` builds a whole dashboard, a section per car with title, card and
map, and has a visual editor. YAML options: `title`, `vehicles`, `style`, `source`, `commands`,
`columns` (1-4) and `parts`: what each section holds, in order (`heading`, `card`,
`charge`, `controls`, `climate`, `map`); a list of lists makes several sections per car.
In a sections view, *Add section → Tesla Dashboard* adds the section of a single car.

## Map with a date and time range

The `map` part of the dashboard and sections is a card of its own, `custom:tesla-dashboard-map-card`:
the position of the car and its route, with chips for *Today* (the default), *Yesterday*,
*24 hours* and *7 days*, arrows for the previous and next day, and two date-time fields (*From* / *To*) for any other range.
Home Assistant's recorder deletes old states (`purge_keep_days`) and cannot thin them out,
so the integration keeps a **position history of its own**, much smaller: a position is
stored only when the car moved at least 25 m (or changed place, such as home / away), so a
year of driving takes about 10 MB per car. It is kept for **365 days** by default;
change it with *Days of position history* in the options of the car (`0` turns it off and
deletes the saved points). It starts when you update: the positions the recorder still has
are imported once, older ones cannot be recovered. With the history off, the card reads the
recorder instead. The file lives in `.storage` (`tesla_dashboard_<entry id>_track.db`).
Used alone:

```yaml
type: custom:tesla-dashboard-map-card
vehicle: <entry id>   # optional with a single car
collapsed: true       # optional: true (default) starts closed, false starts open
default_zoom: 15      # optional
title: Location       # optional
```

The map starts **collapsed**, as a title with an arrow that opens and closes it, and loads
nothing until it is opened. In the dashboard strategy and in sections, `map_collapsed: false`
(*Map collapsed on load* in the editors) makes it start open.

## Limits

Cars are read, not configured: a button only shows when the source integration has the
entity. Drawn models: Model 3 and Model Y. Tesla Custom Integration only reads the car: for
commands use Tesla Fleet, Teslemetry or Tessie (see *Commands with Tesla Custom
Integration*).

## More integrations
Other Home Assistant integrations by the same author are listed on the [GitHub profile](https://github.com/giannisigalotti).

## License

[MIT](LICENSE) for the code. The 3D car models keep their own licence (CC BY 4.0) and
three.js its MIT licence: see [Credits](#credits).

## Credits

The 3D car models come from [Garage for Tesla](https://github.com/diogopires21-alt/garage-for-tesla)
by Diogo Pires, who prepared them for the web. The original models are on Sketchfab:

- Model 3 (2024+): ["2024 Tesla Model 3"](https://sketchfab.com/3d-models/2024-tesla-model-3-fd22be415215453693d67e33aa7812d0) by **RBLXSupercars**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Model 3 (2017–2023): ["Tesla M3 model"](https://sketchfab.com/3d-models/tesla-m3-model-3a602469d7874d1397efa67182198705) by **wintrez**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Model Y (2020–2024): ["Tesla Model Y 2021"](https://sketchfab.com/3d-models/tesla-model-y-2021-c0a86cac582d4b33aba0fb1b1912d970) by **763468712**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- 3D engine: [three.js](https://threejs.org) (MIT).

Details and the changes made to each model: [`frontend/3d/LICENSES.md`](custom_components/tesla_dashboard/frontend/3d/LICENSES.md).
"Tesla", "Model 3" and "Model Y" are trademarks of Tesla, Inc.; this project is not affiliated with Tesla.
