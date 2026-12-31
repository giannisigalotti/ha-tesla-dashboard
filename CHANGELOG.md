# Changelog

All notable changes to Tesla Dashboard. Release notes in Italian and English are on the
[releases page](https://github.com/giannisigalotti/ha-tesla-dashboard/releases).

## 0.9.0 - 2026-12-31

- **New action `tesla_dashboard.navigate`**: sends a destination to the navigation of the
  car, through Tesla Fleet, Teslemetry or Tessie. It replaces the trip or, except
  with Tessie, adds a stop. Tesla Fleet needs Home Assistant 2026.11.

## 0.8.2 - 2026-12-25

- **3D style**: the car stands on a glossy floor that reflects it, with a slanting light
  that casts its shadow to one side.
- **3D style**: the main and charge views now show the car from a little higher, turned
  45 degrees.
- The label of an open trunk is no longer cut off at the top of the picture.

## 0.8.1 - 2026-12-23

- **3D style**: the charging cable now reaches the car. The plug sits on the bodywork, at
  the charge port, instead of hanging in the air beside it.
- **The 3D style is now the default**: *Automatic* shows the still 3D picture. Tesla's
  configurator pictures are loaded only with the *Studio* style. Cars and cards left on
  *Automatic* change look with this update: choose *Studio* to have the pictures back.
- *Interactive 3D* stays off by default, because it can be heavy on older devices. Its
  switch and the other 3D options now show in the editor with *Automatic* too.

## 0.8.0 - 2026-12-22

- **3D style**: the car drawn by the browser from a 3D model (Model 3 2024+, Model 3
  2017–2023, Model Y 2020–2024), in every view: three quarters in the main and charge
  views, from above (with the seats and the tyres) in controls and climate. An open frunk
  or trunk turns orange. A car with the cable plugged in has a charging post beside it,
  with a cable to the port and a light (green while charging). The browser makes each
  picture once; three.js and the models are loaded only by cards that use this style.
- **Interior colour** (`interior_3d`): black or white seats in the 3D style.
- **Interactive 3D** (`interactive_3d`): drag across the car of the main and charge
  views to walk around it, up and down to see it from higher or lower (the page does not
  scroll from the car then); it goes back after a few seconds and draws only while it
  moves.
- The 3D style replaces the drawing in the menus. The drawing stays as the fallback when
  3D or Tesla's pictures cannot be shown, and for cards and cars that already use it.
- 3D models from Garage for Tesla (CC BY 4.0, authors on Sketchfab): see the credits.

## 0.7.0 - 2026-12-22

- **Buttons of the card**: every button of the car can be hidden, get another icon, name
  or command (`tap_action`), and ask before running. The question shows inside the card.
- **Confirmation by default** for unlocking, opening the frunk, the trunk or the windows,
  flashing the lights, honking and keyless driving; `confirm: false` turns it off.
- **Custom buttons** (`custom_buttons`): buttons of your own in the main view (at most six
  round buttons in all) and in the controls view, with any Home Assistant action, an
  optional entity for their state and an optional confirmation.
- Everything can be set in the visual editor of the card and of the section.
- HACS installs the integration from the zip attached to every release.

## 0.6.1 - 2026-12-14

- **Security**: the card escapes the map title, entity ids and slider values before
  putting them in the page.
- **"No car configured" after a restart**: when the dashboard opens before the integration
  is ready, the card tries again every 30 seconds, without reloading the page.
- README: installation starts by searching for *Tesla Dashboard* in the Marketplace or HACS.

## 0.6.0 - 2026-12-13

- **Start / Stop charging** in the charge view, while the cable is plugged in or the car is
  charging, on the charge switch of the integration that gives the commands.
- **Tyre pressures** in the controls view: next to the wheels (Drawing style) or behind the
  *Tyres* tile (Studio style). The main view warns when a tyre is below 2.6 bar.

## 0.5.0 - 2026-12-12

- **Position from**: in the car options, the `device_tracker` the position comes from,
  separately from the rest of the data (for example TeslaMate). Used by the map and the
  position history.

## 0.4.0 - 2026-12-12

- **Change the data source without removing the car**: *⋮ → Reconfigure → Data from*. The
  position history, the last known values and the cards are kept.
- Position history: at start it also imports from the recorder the points after the last
  one saved.
- The last known values are no longer lost when the entry reloads.
- Card editor: the default source shows the integration's name.

## 0.3.1 - 2026-12-09

- **Tessie**: cars are found (Tessie only exposes the *usable* battery level), and so are
  the climate and software update entities.

## 0.3.0 - 2026-12-09

- Wake-up icon separate from *Refresh data*; after a wake-up the card asks Home Assistant to
  read the car at once.
- Last known values after a restart, shown with a *Last data* time until the car answers.
- The integration's own position history (365 days by default).
- Collapsible map (`collapsed`, `map_collapsed`).

## 0.2.2 - 2026-12-09

- New map card with a date and time range.

## 0.2.1 - 2026-12-09

- README in English and Italian; installation from the Home Assistant Marketplace.

## 0.2.0 - 2026-12-08

- Section strategy with parts and order of your choice; visual editors.
- Card pinned to one view; choice of the data and commands sources; ESPHome for the
  charge commands.
- Drawing style with the heated seats on the car seen from above.

## 0.1.0 - 2026-12-08

- First release: card with four views, dashboard and section strategies, Studio and
  Drawing styles, cars read from Tesla Fleet, Teslemetry, Tessie or Tesla Custom
  Integration.
