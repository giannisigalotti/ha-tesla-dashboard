/**
 * Tesla Dashboard: card and strategies for the cars configured in the
 * tesla_dashboard integration.
 *
 *   type: custom:tesla-dashboard-card
 *   vehicle: <config entry id>     # optional with a single car
 *
 *   strategy:                      # whole dashboard, or one tab (view)
 *     type: custom:tesla-dashboard
 *
 * The integration sorts the entities of the source integration (Tesla Fleet,
 * Teslemetry, Tessie, Tesla Custom Integration) by role and returns them with
 * the WebSocket command `tesla_dashboard/vehicles`. The card only reads them:
 * tapping a part of the car opens the entity dialog of Home Assistant.
 *
 * The drawings are original SVG, coloured with the colour chosen in the
 * integration options.
 */

const VERSION = "0.1.0";

// --- Texts -------------------------------------------------------------------

const STRINGS = {
  it: {
    parked: "Parcheggiata",
    asleep: "Addormentata",
    offline: "Non raggiungibile",
    charging: "In ricarica",
    driving: "In marcia",
    plugged: "Cavo collegato",
    battery: "Batteria",
    range: "Autonomia",
    limit: "Limite",
    power: "Potenza",
    added: "Energia aggiunta",
    toFull: "Al completamento",
    current: "Corrente",
    locked: "Chiusa",
    unlocked: "Aperta",
    inside: "Interno",
    outside: "Esterno",
    climateOn: "Clima acceso",
    climateOff: "Clima spento",
    sentry: "Sentinella",
    odometer: "Contachilometri",
    update: "Aggiornamento disponibile",
    frunk: "Frunk aperto",
    trunk: "Bagagliaio aperto",
    doors: "Portiere aperte",
    windows: "Finestrini aperti",
    port: "Sportello ricarica aperto",
    allClosed: "Tutto chiuso",
    tires: "Pneumatici",
    noVehicle:
      "Nessuna auto configurata. Aggiungi l'integrazione **Tesla Dashboard** da Impostazioni → Dispositivi e servizi, dopo aver configurato Tesla Fleet, Teslemetry, Tessie o Tesla Custom Integration.",
    chooseVehicle:
      "Ci sono più auto: indica quale con l'opzione `vehicle` della scheda.",
    notFound: "Auto non trovata: controlla l'opzione `vehicle`.",
    map: "Posizione",
    vehicle: "Auto",
  },
  en: {
    parked: "Parked",
    asleep: "Asleep",
    offline: "Offline",
    charging: "Charging",
    driving: "Driving",
    plugged: "Plugged in",
    battery: "Battery",
    range: "Range",
    limit: "Limit",
    power: "Power",
    added: "Energy added",
    toFull: "Until full",
    current: "Current",
    locked: "Locked",
    unlocked: "Unlocked",
    inside: "Inside",
    outside: "Outside",
    climateOn: "Climate on",
    climateOff: "Climate off",
    sentry: "Sentry",
    odometer: "Odometer",
    update: "Update available",
    frunk: "Frunk open",
    trunk: "Trunk open",
    doors: "Doors open",
    windows: "Windows open",
    port: "Charge port open",
    allClosed: "All closed",
    tires: "Tyres",
    noVehicle:
      "No car configured. Add the **Tesla Dashboard** integration from Settings → Devices & services, after setting up Tesla Fleet, Teslemetry, Tessie or Tesla Custom Integration.",
    chooseVehicle: "There are several cars: pick one with the card option `vehicle`.",
    notFound: "Car not found: check the `vehicle` option.",
    map: "Location",
    vehicle: "Car",
  },
};

const strings = (hass) =>
  STRINGS[((hass && hass.language) || "en").startsWith("it") ? "it" : "en"];

// --- Data --------------------------------------------------------------------

const COLORS = {
  white: "#e9eaec",
  black: "#1c1e21",
  silver: "#a9aeb4",
  grey: "#5a5f66",
  blue: "#1e3d8c",
  red: "#a3121b",
};

let vehiclesPromise = null;
let vehiclesAt = 0;

/** The configured cars, cached for a minute (one WebSocket call per page). */
export function fetchVehicles(hass, force = false) {
  if (force || !vehiclesPromise || Date.now() - vehiclesAt > 60000) {
    vehiclesAt = Date.now();
    vehiclesPromise = hass
      .callWS({ type: "tesla_dashboard/vehicles" })
      .catch((err) => {
        vehiclesPromise = null;
        throw err;
      });
  }
  return vehiclesPromise;
}

/** Pick the car of a card config: by entry id, by name, or the only one. */
export function pickVehicle(vehicles, wanted) {
  if (!wanted) return vehicles.length === 1 ? vehicles[0] : undefined;
  const w = String(wanted).toLowerCase();
  return vehicles.find(
    (v) => v.entry_id === wanted || (v.name || "").toLowerCase() === w,
  );
}

/** Read the state of a car from its entities by role. */
export function vehicleState(hass, entities) {
  const st = (role) => entities[role] && hass.states[entities[role]];
  const on = (role) => {
    const s = st(role);
    if (!s) return false;
    return ["on", "open", "opening", "unlocked"].includes(s.state);
  };
  const num = (role) => {
    const s = st(role);
    const n = s ? parseFloat(s.state) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const charging = (() => {
    const s = st("charging");
    if (!s) return false;
    return s.state === "on" || String(s.state).toLowerCase() === "charging";
  })();
  const doorRoles = [
    "door_front_left",
    "door_front_right",
    "door_rear_left",
    "door_rear_right",
  ];
  const windowRoles = [
    "window_front_left",
    "window_front_right",
    "window_rear_left",
    "window_rear_right",
  ];
  const doors = Object.fromEntries(doorRoles.map((r) => [r, on(r)]));
  const anyDoor = on("doors") || doorRoles.some((r) => doors[r]);
  const windows = Object.fromEntries(windowRoles.map((r) => [r, on(r)]));
  const anyWindow =
    on("windows") || on("windows_open") || windowRoles.some((r) => windows[r]);
  const shift = st("shift_state") ? String(st("shift_state").state).toUpperCase() : "";
  const online = st("online");
  let status = "parked";
  if (on("asleep")) status = "asleep";
  else if (online && online.state === "off") status = "offline";
  else if (charging) status = "charging";
  else if (["D", "R", "N"].includes(shift)) status = "driving";
  const lock = st("lock");
  return {
    status,
    charging,
    plugged: on("charge_cable"),
    battery: num("battery_level"),
    limit: num("charge_limit"),
    frunk: on("frunk"),
    trunk: on("trunk"),
    port: on("charge_port_door"),
    doors,
    anyDoor,
    windows,
    anyWindow,
    locked: lock ? lock.state === "locked" : null,
    climate: st("climate") ? st("climate").state !== "off" : null,
    sentry: st("sentry_mode") ? st("sentry_mode").state === "on" : null,
    update: st("software_update") ? st("software_update").state === "on" : false,
  };
}

// --- Drawings ----------------------------------------------------------------
// Side views, facing left (the left side of the car, with the charge port).
// Ground at y = 140 in a 400 x 150 box.

const BODIES = {
  model_3: {
    wheels: [
      [95, 114],
      [300, 114],
    ],
    tire: 25,
    arch: 30,
    bottom: 124,
    viewBox: "6 34 388 112",
    body:
      "M66.7 124 L44 124 C36 124 32 118 32 112 L33 104 C34 99 38 97 46 96 " +
      "C80 92 120 88 152 84 C172 72 190 61 210 55 C228 50 248 50 262 53 " +
      "C295 60 325 72 346 80 C356 84 362 88 364 94 L366 112 " +
      "C366 120 362 124 354 124 L328.3 124 A30 30 0 1 0 271.7 124 " +
      "L123.3 124 A30 30 0 1 0 66.7 124 Z",
    glass:
      "M158 86 C176 72 194 62 212 57 C228 53 246 53 260 56 " +
      "C284 61 306 70 322 79 L300 81 C260 83 210 85 158 86 Z",
    pillars: ["M240 54 L240 85"],
    seams: [
      "M158 87 C157 98 158 110 163 121",
      "M240 86 L240 121",
      "M302 80 C305 92 304 104 298 112",
    ],
    handles: [
      [198, 93],
      [270, 91],
    ],
    doorFront: "M158 87 L240 86 L240 121 L163 121 C158 110 157 98 158 87 Z",
    doorRear: "M240 86 L302 80 C305 92 304 104 298 112 L286 121 L240 121 Z",
    hood: "M46 96 C80 92 120 88 152 84 L150 90 C118 93 80 97 48 101 Z",
    hoodPivot: [152, 84],
    hoodAngle: 14,
    lid:
      "M322 79 C334 76 340 77 346 80 C356 84 362 88 364 94 " +
      "L358 95 C354 90 344 86 322 84 Z",
    lidPivot: [322, 80],
    lidAngle: -28,
    port: [341, 86, 10, 7],
    headlight: "M36 101 C42 98 52 96 62 96 L60 99 C52 99 44 100 37 103 Z",
    taillight: "M352 86 C357 88 361 90 363 93 L362 96 C359 93 355 91 351 89 Z",
    beltline: "M60 100 C140 90 250 84 352 86",
  },
  model_y: {
    wheels: [
      [95, 112],
      [302, 112],
    ],
    tire: 27,
    arch: 32,
    bottom: 120,
    viewBox: "6 22 388 124",
    body:
      "M64 120 L42 120 C34 120 30 114 30 107 L31 98 C32 92 37 89 46 88 " +
      "C80 84 118 80 148 76 C166 62 186 50 206 44 C222 40 246 38 268 41 " +
      "C296 45 320 52 338 62 C348 70 354 78 357 88 L360 104 " +
      "C360 114 356 120 348 120 L333 120 A32 32 0 1 0 271 120 " +
      "L126 120 A32 32 0 1 0 64 120 Z",
    glass:
      "M154 78 C172 64 190 53 208 48 C224 44 246 42 266 44 " +
      "C292 47 314 54 330 63 C335 67 338 71 340 75 L312 75 " +
      "C260 76 200 77 154 78 Z",
    pillars: ["M238 44 L238 77", "M300 50 L303 75"],
    seams: [
      "M154 79 C153 92 154 106 158 117",
      "M238 78 L238 117",
      "M304 76 C307 88 307 100 302 108",
    ],
    handles: [
      [194, 86],
      [266, 85],
    ],
    doorFront: "M154 79 L238 78 L238 117 L158 117 C154 106 153 92 154 79 Z",
    doorRear: "M238 78 L304 76 C307 88 307 100 302 108 L292 117 L238 117 Z",
    hood: "M46 88 C80 84 118 80 148 76 L146 82 C116 85 80 89 48 93 Z",
    hoodPivot: [148, 76],
    hoodAngle: 14,
    lid:
      "M296 46 C316 50 328 56 338 62 C348 70 354 78 357 88 L358 94 " +
      "L344 94 C342 84 338 76 330 70 C320 62 310 58 296 54 Z",
    lidPivot: [296, 46],
    lidAngle: -45,
    port: [343, 82, 10, 7],
    headlight: "M34 93 C40 90 50 88 60 88 L58 91 C50 91 42 92 35 95 Z",
    taillight: "M342 68 C349 74 354 80 356 88 L353 90 C350 82 346 76 340 71 Z",
    beltline: "M58 92 C140 82 250 77 350 80",
  },
};

const ORANGE = "#ff9800";

function wheel([cx, cy], r) {
  const rim = r * 0.66;
  const spokes = [0, 72, 144, 216, 288]
    .map(
      (a) =>
        `<path d="M${cx} ${cy - rim * 0.25} L${cx - rim * 0.28} ${cy - rim * 0.95} ` +
        `L${cx + rim * 0.28} ${cy - rim * 0.95} Z" transform="rotate(${a} ${cx} ${cy})" ` +
        `fill="#2b2e33"/>`,
    )
    .join("");
  return (
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#151618"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${rim}" fill="url(#td-rim)"/>` +
    spokes +
    `<circle cx="${cx}" cy="${cy}" r="${rim * 0.22}" fill="#3a3e44" stroke="#8a9098" stroke-width="0.6"/>`
  );
}

/** SVG of a car in a colour, with its open parts. */
export function carSvg(body, color, state, L) {
  const b = BODIES[body] || BODIES.model_y;
  const paint = COLORS[color] || color || COLORS.white;
  const s = state || {};
  const light = ["white", "silver"].includes(color);
  const seam = light ? "rgba(0,0,0,.28)" : "rgba(255,255,255,.18)";
  const [px, py, pw, ph] = b.port;
  const hood = s.frunk
    ? `<path d="${b.hood}" fill="#0d0e10"/>` +
      `<path d="${b.hood}" fill="${paint}" stroke="${seam}" stroke-width="0.8" ` +
      `transform="rotate(${b.hoodAngle} ${b.hoodPivot[0]} ${b.hoodPivot[1]})"/>`
    : "";
  const lid = s.trunk
    ? `<path d="${b.lid}" fill="#0d0e10"/>` +
      `<path d="${b.lid}" fill="${paint}" stroke="${seam}" stroke-width="0.8" ` +
      `transform="rotate(${b.lidAngle} ${b.lidPivot[0]} ${b.lidPivot[1]})"/>`
    : "";
  const doors =
    (s.doors && (s.doors.door_front_left || (!s.doors.door_rear_left && s.anyDoor))
      ? `<path class="open" d="${b.doorFront}"/>`
      : "") +
    (s.doors && s.doors.door_rear_left ? `<path class="open" d="${b.doorRear}"/>` : "");
  const portColor = s.charging ? "#43a047" : s.port ? "#4fc3f7" : "none";
  const port =
    s.port || s.charging
      ? `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="2" fill="${portColor}" class="${s.charging ? "pulse" : ""}"/>` +
        (s.plugged || s.charging
          ? `<path d="M${px + pw / 2} ${py + ph} C${px + pw / 2 + 4} ${py + 30} ${px + 30} 132 ${px + 46} 139" ` +
            `fill="none" stroke="#2b2e33" stroke-width="3" stroke-linecap="round"/>`
          : "")
      : "";
  const title = L ? `<title>${L.vehicle}</title>` : "";
  return `
<svg viewBox="${b.viewBox}" xmlns="http://www.w3.org/2000/svg" role="img">${title}
  <defs>
    <linearGradient id="td-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".38"/>
      <stop offset=".42" stop-color="#fff" stop-opacity="0"/>
      <stop offset=".7" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity=".38"/>
    </linearGradient>
    <linearGradient id="td-glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3b4450"/>
      <stop offset=".5" stop-color="#14181d"/>
      <stop offset="1" stop-color="#262c33"/>
    </linearGradient>
    <radialGradient id="td-rim" cx=".4" cy=".35" r=".8">
      <stop offset="0" stop-color="#d4d8dd"/>
      <stop offset=".7" stop-color="#8e949b"/>
      <stop offset="1" stop-color="#5d636a"/>
    </radialGradient>
    <radialGradient id="td-shadow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#000" stop-opacity=".45"/>
      <stop offset="1" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="200" cy="140" rx="185" ry="7" fill="url(#td-shadow)"/>
  <g data-role="body">
    <path d="${b.body}" fill="${paint}"/>
    <path d="${b.body}" fill="url(#td-shade)" stroke="${light ? "rgba(0,0,0,.18)" : "rgba(255,255,255,.22)"}" stroke-width=".8"/>
    <path d="${b.beltline}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.2"/>
  </g>
  <path d="${b.glass}" fill="url(#td-glass)" data-role="windows" class="${s.anyWindow ? "open-glass" : ""}"/>
  ${b.pillars.map((d) => `<path d="${d}" stroke="#0b0c0e" stroke-width="3"/>`).join("")}
  ${b.seams.map((d) => `<path d="${d}" fill="none" stroke="${seam}" stroke-width="1"/>`).join("")}
  ${b.handles.map(([x, y]) => `<rect x="${x}" y="${y}" width="16" height="2.6" rx="1.3" fill="${seam}"/>`).join("")}
  <g data-role="doors">${doors}</g>
  <path d="${b.headlight}" fill="#f4f7fb" opacity=".9"/>
  <path d="${b.taillight}" fill="#c62828"/>
  <g data-role="frunk">${hood}</g>
  <g data-role="trunk">${lid}</g>
  <g data-role="charge_port_door">${port}</g>
  ${b.wheels.map(([cx, cy]) => {
    const dx = Math.sqrt(b.arch * b.arch - (b.bottom - cy) ** 2);
    return `<path d="M${cx - dx} ${b.bottom} A${b.arch} ${b.arch} 0 1 1 ${cx + dx} ${b.bottom} Z" fill="#0d0e10"/>`;
  }).join("")}
  ${b.wheels.map((w) => wheel(w, b.tire)).join("")}
</svg>`;
}

/** Top view: all four doors, windows, frunk and trunk, tyre pressures. */
function topSvg(state, pressures) {
  const s = state || {};
  const part = (open) => (open ? ORANGE : "var(--td-part)");
  const d = s.doors || {};
  const w = s.windows || {};
  const [fl, fr, rl, rr] = pressures;
  const label = (x, y, text, anchor) =>
    text
      ? `<text x="${x}" y="${y}" text-anchor="${anchor}" class="tp">${text}</text>`
      : "";
  return `
<svg viewBox="0 0 150 210" xmlns="http://www.w3.org/2000/svg">
  <rect x="45" y="12" width="60" height="186" rx="24" fill="var(--td-top)"/>
  <path d="M51 40 C55 22 95 22 99 40 L99 52 L51 52 Z" fill="${part(s.frunk)}"/>
  <path d="M51 170 L99 170 L99 176 C95 190 55 190 51 176 Z" fill="${part(s.trunk)}"/>
  <rect x="55" y="62" width="40" height="92" rx="12" fill="var(--td-roof)"/>
  <rect x="42" y="64" width="5" height="40" rx="2" fill="${part(d.door_front_left)}"/>
  <rect x="42" y="108" width="5" height="40" rx="2" fill="${part(d.door_rear_left)}"/>
  <rect x="103" y="64" width="5" height="40" rx="2" fill="${part(d.door_front_right)}"/>
  <rect x="103" y="108" width="5" height="40" rx="2" fill="${part(d.door_rear_right)}"/>
  <rect x="50" y="70" width="3" height="28" rx="1.5" fill="${w.window_front_left ? ORANGE : "none"}"/>
  <rect x="50" y="114" width="3" height="28" rx="1.5" fill="${w.window_rear_left ? ORANGE : "none"}"/>
  <rect x="97" y="70" width="3" height="28" rx="1.5" fill="${w.window_front_right ? ORANGE : "none"}"/>
  <rect x="97" y="114" width="3" height="28" rx="1.5" fill="${w.window_rear_right ? ORANGE : "none"}"/>
  <rect x="35" y="30" width="8" height="22" rx="3" fill="var(--td-tire)"/>
  <rect x="107" y="30" width="8" height="22" rx="3" fill="var(--td-tire)"/>
  <rect x="35" y="156" width="8" height="22" rx="3" fill="var(--td-tire)"/>
  <rect x="107" y="156" width="8" height="22" rx="3" fill="var(--td-tire)"/>
  ${label(31, 45, fl, "end")}${label(119, 45, fr, "start")}
  ${label(31, 171, rl, "end")}${label(119, 171, rr, "start")}
</svg>`;
}

// --- Card --------------------------------------------------------------------

const CSS = `
  :host { display: block; }
  ha-card { overflow: hidden; padding: 12px 16px 16px; display: block;
    --td-part: var(--secondary-background-color, #e0e0e0);
    --td-top: var(--divider-color, #ccc);
    --td-roof: var(--secondary-text-color, #777);
    --td-tire: var(--primary-text-color, #333); }
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .name { font-size: 1.25em; font-weight: 600; }
  .status { color: var(--secondary-text-color); font-size: .95em; white-space: nowrap; }
  .status.charging { color: var(--success-color, #43a047); }
  .hero { margin: 4px -8px 0; cursor: pointer; }
  .hero svg { width: 100%; height: auto; display: block; }
  .hero [data-role] { cursor: pointer; }
  .open { fill: ${ORANGE}; fill-opacity: .45; }
  .open-glass { opacity: .55; }
  .pulse { animation: td-pulse 1.6s ease-in-out infinite; }
  @keyframes td-pulse { 50% { opacity: .35; } }
  .battery { display: flex; align-items: center; gap: 12px; margin-top: 4px; cursor: pointer; }
  .bar { position: relative; flex: 1; height: 12px; border-radius: 6px;
    background: var(--secondary-background-color, #e0e0e0); overflow: hidden; }
  .fill { position: absolute; inset: 0 auto 0 0; border-radius: 6px; }
  .fill.charging { background-image: linear-gradient(45deg,
      rgba(255,255,255,.25) 25%, transparent 25%, transparent 50%,
      rgba(255,255,255,.25) 50%, rgba(255,255,255,.25) 75%, transparent 75%);
    background-size: 16px 16px; animation: td-move 1s linear infinite; }
  @keyframes td-move { to { background-position: 16px 0; } }
  .limit { position: absolute; top: -2px; bottom: -2px; width: 2px;
    background: var(--primary-text-color); opacity: .6; }
  .pct { font-size: 1.5em; font-weight: 600; min-width: 3.2em; text-align: right; }
  .range { color: var(--secondary-text-color); white-space: nowrap; }
  .grid { display: grid; grid-template-columns: 120px 1fr; gap: 8px 16px; margin-top: 12px; align-items: start; }
  .top svg { width: 100%; height: auto; }
  .top .tp { font-size: 10px; fill: var(--secondary-text-color); }
  .rows { display: flex; flex-direction: column; gap: 6px; }
  .row { display: flex; align-items: center; gap: 10px; cursor: pointer; min-height: 26px; }
  .row ha-icon { color: var(--state-icon-color, #44739e); --mdc-icon-size: 20px; }
  .row .label { flex: 1; color: var(--secondary-text-color); }
  .row .value { font-weight: 500; text-align: right; }
  .row.warn ha-icon, .row.warn .value { color: ${ORANGE}; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px;
    border-radius: 14px; background: var(--secondary-background-color, #eee);
    font-size: .9em; cursor: pointer; }
  .chip.warn { background: rgba(255,152,0,.18); color: ${ORANGE}; }
  .chip ha-icon { --mdc-icon-size: 16px; }
  .note { padding: 8px 0; color: var(--secondary-text-color); }
  @media (max-width: 420px) { .grid { grid-template-columns: 96px 1fr; } }
`;

const esc = (t) =>
  String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

class TeslaDashboardCard extends HTMLElement {
  static getStubConfig() {
    return {};
  }

  static async getConfigElement() {
    return document.createElement("tesla-dashboard-card-editor");
  }

  setConfig(config) {
    this._config = config || {};
    this._vehicle = undefined;
    this._signature = undefined;
    this._load();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._vehicle === undefined) this._load();
    else this._render();
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  async _load() {
    if (!this._hass || this._loading) return;
    this._loading = true;
    try {
      const vehicles = await fetchVehicles(this._hass);
      this._count = vehicles.length;
      this._vehicle = pickVehicle(vehicles, this._config.vehicle) || null;
    } catch (err) {
      this._error = String(err && err.message ? err.message : err);
      this._vehicle = null;
    } finally {
      this._loading = false;
    }
    this._signature = undefined;
    this._render();
  }

  _fmt(role) {
    const v = this._vehicle;
    const id = v && v.entities[role];
    const s = id && this._hass.states[id];
    if (!s || ["unknown", "unavailable"].includes(s.state)) return null;
    return this._hass.formatEntityState
      ? this._hass.formatEntityState(s)
      : `${s.state}${s.attributes.unit_of_measurement ? " " + s.attributes.unit_of_measurement : ""}`;
  }

  _render() {
    if (!this._hass || this._config === undefined) return;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.addEventListener("click", (ev) => this._click(ev));
    }
    const L = strings(this._hass);
    const v = this._vehicle;
    if (!v) {
      if (this._vehicle === undefined) return;
      const msg = this._error
        ? this._error
        : this._count
          ? this._config.vehicle
            ? L.notFound
            : L.chooseVehicle
          : L.noVehicle;
      this._paint(`<div class="note">${esc(msg).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")}</div>`, msg);
      return;
    }
    const ids = Object.values(v.entities);
    const signature =
      this._hass.language + "|" + ids.map((id) => {
        const s = this._hass.states[id];
        return s ? s.state + (s.last_updated || "") : "";
      }).join("|");
    if (signature === this._signature) return;
    this._signature = signature;

    const s = vehicleState(this._hass, v.entities);
    const has = (role) => Boolean(v.entities[role]);
    const name = this._config.name || v.name;
    const status = L[s.status] + (s.status === "parked" && s.plugged ? ` · ${L.plugged}` : "");

    const pct = s.battery;
    const color = pct == null ? "#9e9e9e" : pct <= 10 ? "#e53935" : pct <= 25 ? "#fbc02d" : "#43a047";
    const battery = has("battery_level")
      ? `<div class="battery" data-entity="${v.entities.battery_level}">
          <div class="bar">
            <div class="fill ${s.charging ? "charging" : ""}" style="width:${pct ?? 0}%;background-color:${color}"></div>
            ${s.limit != null ? `<div class="limit" style="left:calc(${s.limit}% - 1px)" title="${L.limit}"></div>` : ""}
          </div>
          <div class="pct">${pct == null ? "–" : Math.round(pct) + "%"}</div>
          ${has("battery_range") ? `<div class="range">${esc(this._fmt("battery_range") || "")}</div>` : ""}
        </div>`
      : "";

    const row = (role, icon, label, value, warn = false) =>
      value == null || !has(role)
        ? ""
        : `<div class="row ${warn ? "warn" : ""}" data-entity="${v.entities[role]}">
            <ha-icon icon="${icon}"></ha-icon><span class="label">${esc(label)}</span>
            <span class="value">${esc(value)}</span></div>`;

    const chargingRows =
      s.charging || s.plugged
        ? row("charger_power", "mdi:flash", L.power, this._fmt("charger_power")) +
          row("charge_energy_added", "mdi:battery-plus", L.added, this._fmt("charge_energy_added")) +
          row("time_to_full", "mdi:timer-outline", L.toFull, this._fmt("time_to_full")) +
          row("charge_complete_at", "mdi:timer-outline", L.toFull, this._fmt("charge_complete_at")) +
          row("charge_current", "mdi:current-ac", L.current, this._fmt("charge_current"))
        : "";

    const openings = [
      s.frunk && [L.frunk, "frunk"],
      s.trunk && [L.trunk, "trunk"],
      s.anyDoor && [L.doors, has("doors") ? "doors" : "door_front_left"],
      s.anyWindow && [L.windows, has("windows") ? "windows" : "windows_open"],
      s.port && !s.charging && [L.port, "charge_port_door"],
    ].filter(Boolean);
    const openingRows = openings.length
      ? openings
          .map(([label, role]) => row(role, "mdi:alert-circle-outline", label, "", true))
          .join("")
      : has("lock")
        ? `<div class="row"><ha-icon icon="mdi:check-circle-outline"></ha-icon><span class="label">${L.allClosed}</span></div>`
        : "";

    const rows =
      chargingRows +
      row("charge_limit", "mdi:battery-charging-high", L.limit, this._fmt("charge_limit")) +
      row("inside_temperature", "mdi:car-seat", L.inside, this._fmt("inside_temperature")) +
      row("outside_temperature", "mdi:thermometer", L.outside, this._fmt("outside_temperature")) +
      row("odometer", "mdi:counter", L.odometer, this._fmt("odometer")) +
      openingRows;

    const chips = [
      s.locked != null &&
        `<span class="chip ${s.locked ? "" : "warn"}" data-entity="${v.entities.lock}">
          <ha-icon icon="${s.locked ? "mdi:lock" : "mdi:lock-open-variant"}"></ha-icon>${s.locked ? L.locked : L.unlocked}</span>`,
      s.climate != null &&
        `<span class="chip" data-entity="${v.entities.climate}">
          <ha-icon icon="${s.climate ? "mdi:fan" : "mdi:fan-off"}"></ha-icon>${s.climate ? L.climateOn : L.climateOff}</span>`,
      s.sentry &&
        `<span class="chip" data-entity="${v.entities.sentry_mode}"><ha-icon icon="mdi:shield-car"></ha-icon>${L.sentry}</span>`,
      s.update &&
        `<span class="chip warn" data-entity="${v.entities.software_update}"><ha-icon icon="mdi:update"></ha-icon>${L.update}</span>`,
    ]
      .filter(Boolean)
      .join("");

    const pressures = [
      "tire_pressure_front_left",
      "tire_pressure_front_right",
      "tire_pressure_rear_left",
      "tire_pressure_rear_right",
    ].map((r) => {
      const t = this._fmt(r);
      return t ? esc(t) : "";
    });

    this._paint(
      `<div class="head"><div class="name">${esc(name)}</div>
        <div class="status ${s.status}">${esc(status)}</div></div>
       <div class="hero">${carSvg(v.body, v.color, s, L)}</div>
       ${battery}
       ${chips ? `<div class="chips">${chips}</div>` : ""}
       <div class="grid"><div class="top">${topSvg(s, pressures)}</div>
         <div class="rows">${rows}</div></div>`,
      name,
    );
  }

  _paint(inner, label) {
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card aria-label="${esc(label)}">${inner}</ha-card>`;
  }

  _click(ev) {
    const v = this._vehicle;
    if (!v) return;
    const path = ev.composedPath();
    let entityId;
    for (const el of path) {
      if (!el.getAttribute) continue;
      if (el.getAttribute("data-entity")) {
        entityId = el.getAttribute("data-entity");
        break;
      }
      const role = el.getAttribute("data-role");
      if (role) {
        const map = {
          doors: v.entities.doors || v.entities.door_front_left || v.entities.lock,
          windows: v.entities.windows || v.entities.windows_open,
          body: v.entities.lock || v.entities.battery_level,
        };
        entityId = map[role] || v.entities[role];
        if (entityId) break;
      }
    }
    if (!entityId) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId },
        bubbles: true,
        composed: true,
      }),
    );
  }
}

/** Card editor: pick the car. */
class TeslaDashboardCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
    this._update();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._vehicles) {
      fetchVehicles(hass, true).then((v) => {
        this._vehicles = v;
        this._update();
      });
    }
    this._update();
  }

  _update() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        const value = { ...this._config, ...ev.detail.value };
        for (const k of Object.keys(value)) if (value[k] === "" || value[k] == null) delete value[k];
        this._config = value;
        this.dispatchEvent(
          new CustomEvent("config-changed", { detail: { config: value }, bubbles: true, composed: true }),
        );
      });
      this.appendChild(this._form);
    }
    const L = strings(this._hass);
    this._form.hass = this._hass;
    this._form.data = this._config;
    this._form.schema = [
      {
        name: "vehicle",
        selector: {
          select: {
            mode: "dropdown",
            options: (this._vehicles || []).map((v) => ({ value: v.entry_id, label: v.name })),
          },
        },
      },
      { name: "name", selector: { text: {} } },
    ];
    this._form.computeLabel = (s) => (s.name === "vehicle" ? L.vehicle : s.name === "name" ? "Nome / Name" : s.name);
  }
}

// --- Strategies --------------------------------------------------------------

/** Sections of the cars: the card and, when there is a position, a map. */
export function vehicleSections(vehicles, L) {
  return vehicles.map((v) => ({
    type: "grid",
    cards: [
      { type: "heading", heading: v.name, heading_style: "title", icon: "mdi:car-electric" },
      { type: "custom:tesla-dashboard-card", vehicle: v.entry_id },
      ...(v.entities.location
        ? [
            {
              type: "map",
              title: L.map,
              entities: [{ entity: v.entities.location }],
              hours_to_show: 24,
              default_zoom: 15,
              theme_mode: "auto",
            },
          ]
        : []),
    ],
  }));
}

export async function teslaView(hass, config) {
  const cfg = config || {};
  const L = strings(hass);
  let vehicles = [];
  try {
    vehicles = await fetchVehicles(hass, true);
  } catch (err) {
    // The integration is not set up: the message below explains what to do.
  }
  if (cfg.vehicles && cfg.vehicles.length) {
    vehicles = cfg.vehicles.map((w) => pickVehicle(vehicles, w)).filter(Boolean);
  }
  const view = {
    title: cfg.title || "Tesla",
    path: "tesla",
    icon: "mdi:car-electric",
    type: "sections",
    max_columns: Math.max(2, Math.min(4, vehicles.length * 2)),
  };
  if (!vehicles.length) {
    view.sections = [{ type: "grid", cards: [{ type: "markdown", content: L.noVehicle }] }];
    return view;
  }
  view.sections = vehicleSections(vehicles, L);
  return view;
}

class TeslaDashboardStrategy extends HTMLElement {
  static async generate(config, hass) {
    const view = await teslaView(hass, config);
    return { title: (config && config.title) || "Tesla", views: [view] };
  }
}

class TeslaViewStrategy extends HTMLElement {
  static async generate(config, hass) {
    return teslaView(hass, config);
  }
}

// --- Registration ------------------------------------------------------------

if (typeof window !== "undefined" && typeof customElements !== "undefined") {
  const define = (name, cls) => {
    if (!customElements.get(name)) customElements.define(name, cls);
  };
  define("tesla-dashboard-card", TeslaDashboardCard);
  define("tesla-dashboard-card-editor", TeslaDashboardCardEditor);
  define("ll-strategy-dashboard-tesla-dashboard", TeslaDashboardStrategy);
  define("ll-strategy-view-tesla-dashboard", TeslaViewStrategy);

  const it = (document.documentElement.lang || navigator.language || "en")
    .toLowerCase()
    .startsWith("it");
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "tesla-dashboard-card")) {
    window.customCards.push({
      type: "tesla-dashboard-card",
      name: "Tesla Dashboard",
      description: it
        ? "La tua Tesla disegnata nel suo colore, con batteria, ricarica, aperture e pneumatici."
        : "Your Tesla drawn in its colour, with battery, charging, openings and tyres.",
      preview: true,
    });
  }
  window.customStrategies = window.customStrategies || [];
  if (!window.customStrategies.some((c) => c.type === "tesla-dashboard")) {
    window.customStrategies.push({
      type: "tesla-dashboard",
      strategyType: "dashboard",
      name: "Tesla Dashboard",
      description: it
        ? "Una scheda per ogni auto, con mappa, pronta senza configurare nulla."
        : "One card per car, with a map, ready without any setup.",
    });
  }
  console.info(`%c TESLA-DASHBOARD %c ${VERSION} `, "background:#cc0000;color:#fff", "");
}
