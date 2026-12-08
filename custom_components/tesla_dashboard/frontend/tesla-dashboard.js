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
// Proportions follow the real cars at 1 unit = 12.5 mm, ground at y = 140.

const BODIES = {
  model_3: {
    viewBox: "2 14 394 132",
    wheels: [
      [79, 113],
      [309, 113],
    ],
    tire: 27,
    arch: 31,
    bottom: 128,
    body:
      "M51.9 128 L24 128 C17 128 13 122 12.5 114 L12 104 C12 94 16 88 26 85 " +
      "C60 76 110 66 146 60 C168 46 186 34 206 29 C226 25 252 25 268 28 " +
      "C302 35 338 48 366 56 C376 58 382 61 384 66 L387 100 " +
      "C387 116 382 128 370 128 L336.1 128 A31 31 0 1 0 281.9 128 " +
      "L106.1 128 A31 31 0 1 0 51.9 128 Z",
    glass:
      "M150 62 C170 48 188 36 208 31 C228 27 252 27 266 30 " +
      "C292 35 318 45 340 54 L320 57 C270 59 200 61 150 62 Z",
    roofGlass: "M206 31 C226 27.5 252 27.5 266 30",
    led: "M18 89 C28 85 40 82 52 80",
    pillars: ["M246 29 L246 61"],
    seams: [
      "M150 63 C148 84 150 106 156 125",
      "M246 61 L246 125",
      "M318 57 C321 68 320 78 312 82",
      "M26 85 C60 76 110 66 146 60",
      "M340 55 C352 57 362 60 368 62",
    ],
    handles: [
      [192, 70],
      [282, 67],
    ],
    doorFront: "M150 62 L246 61 L246 125 L156 125 C150 106 148 84 150 62 Z",
    doorRear: "M246 61 L318 57 C321 68 320 78 312 82 C296 84 284 98 282 125 L246 125 Z",
    hood: "M26 85 C60 76 110 66 146 60 L146 66 C110 72 60 82 28 91 Z",
    hoodPivot: [146, 60],
    hoodAngle: 14,
    lid:
      "M340 54 C350 54 360 55 366 56 C376 58 382 61 384 66 L382 72 " +
      "C370 66 356 62 340 60 Z",
    lidPivot: [340, 56],
    lidAngle: -28,
    port: [361, 66, 9, 6],
    mirror: "M150 58 C155 51 166 50 170 54 L168 60 C162 60 155 60 150 60 Z",
    headlight: "M16 90 C24 86 38 82 54 79 L53 83 C40 86 27 90 17 94 Z",
    taillight: "M362 58 C372 60 380 62 384 66 L384 72 C376 68 368 65 360 64 Z",
    intake: "M13 116 C17 121 22 123 30 124 L46 124 L46 121 C31 121 22 119 15 113 Z",
    rocker: "M106 128 L282 128 L282 123 C220 122 160 122 106 123 Z",
    beltline: "M30 92 C120 78 250 70 380 70",
  },
  model_y: {
    viewBox: "2 2 412 144",
    wheels: [
      [81, 111],
      [312, 111],
    ],
    tire: 29,
    arch: 33,
    bottom: 125,
    body:
      "M51.1 125 L24 125 C17 125 12 119 12 111 L12 98 C12 88 16 80 26 77 " +
      "C60 68 106 58 140 52 C160 36 180 22 204 15 C224 10 246 10 262 12 " +
      "C296 16 330 26 352 38 C362 46 370 54 376 62 L383 96 " +
      "C385 114 380 125 368 125 L341.9 125 A33 33 0 1 0 282.1 125 " +
      "L110.9 125 A33 33 0 1 0 51.1 125 Z",
    glass:
      "M146 54 C166 40 184 26 206 19 C224 14 246 13 262 15 " +
      "C292 19 318 28 338 40 C342 44 344 48 344 52 L320 52 " +
      "C260 53 200 54 146 54 Z",
    roofGlass: "M206 18 C224 13.5 246 12.5 262 14.5",
    led: "M17 82 C27 78 40 75 54 72",
    pillars: ["M240 15 L240 53", "M318 30 L318 52"],
    seams: [
      "M146 55 C144 78 146 100 152 122",
      "M240 53 L240 122",
      "M320 52 C324 64 324 74 316 78",
      "M26 77 C60 68 106 58 140 52",
      "M338 36 C350 42 360 50 366 58 L372 92",
    ],
    handles: [
      [186, 62],
      [276, 60],
    ],
    doorFront: "M146 54 L240 53 L240 122 L152 122 C146 100 144 78 146 54 Z",
    doorRear: "M240 53 L320 52 C324 64 324 74 316 78 C298 80 286 96 284 122 L240 122 Z",
    hood: "M26 77 C60 68 106 58 140 52 L140 58 C106 64 60 74 28 83 Z",
    hoodPivot: [140, 52],
    hoodAngle: 14,
    lid:
      "M338 34 C344 36 348 37 352 38 C362 46 370 54 376 62 L382 92 " +
      "L370 92 L364 62 C360 54 350 46 338 40 Z",
    lidPivot: [338, 34],
    lidAngle: -30,
    port: [362, 66, 9, 6],
    mirror: "M146 50 C151 43 162 42 166 46 L164 52 C158 52 151 52 146 52 Z",
    headlight: "M15 83 C24 78 38 74 56 71 L55 75 C40 78 27 82 16 87 Z",
    taillight: "M356 52 C366 55 374 59 378 64 L379 70 C372 66 364 62 354 60 Z",
    intake: "M13 112 C17 118 22 120 30 121 L46 121 L46 118 C31 118 22 116 15 109 Z",
    rocker: "M110.9 125 L282.1 125 L282.1 120 C220 119 160 119 110.9 120 Z",
    beltline: "M28 84 C120 68 250 58 380 64",
  },
};

const ORANGE = "#ff9800";

function wheel([cx, cy], r) {
  const rim = r * 0.7;
  const spoke = (a) =>
    `<path d="M${cx - rim * 0.09} ${cy - rim * 0.22} L${cx - rim * 0.3} ${cy - rim * 0.94} ` +
    `A${rim} ${rim} 0 0 1 ${cx + rim * 0.3} ${cy - rim * 0.94} L${cx + rim * 0.09} ${cy - rim * 0.22} Z" ` +
    `transform="rotate(${a} ${cx} ${cy})" fill="url(#td-rim)"/>`;
  return (
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#141517"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r - 1.2}" fill="none" stroke="#2a2c30" stroke-width="1.4"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${rim}" fill="#25282d"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${rim * 0.8}" fill="#3a3f46"/>` +
    [0, 72, 144, 216, 288].map(spoke).join("") +
    `<circle cx="${cx}" cy="${cy}" r="${rim}" fill="none" stroke="#9aa1a9" stroke-width="1"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${rim * 0.22}" fill="url(#td-rim)" stroke="#2a2c30" stroke-width=".6"/>`
  );
}

/** SVG of a car in a colour, with its open parts. */
export function carSvg(body, color, state, L) {
  const b = BODIES[body] || BODIES.model_y;
  const paint = COLORS[color] || color || COLORS.white;
  const s = state || {};
  const light = ["white", "silver"].includes(color);
  const seam = light ? "rgba(0,0,0,.3)" : "rgba(255,255,255,.2)";
  const outline = light ? "rgba(0,0,0,.2)" : "rgba(255,255,255,.22)";
  const [px, py, pw, ph] = b.port;
  const panel = (d, pivot, angle) =>
    `<path d="${d}" fill="#0b0c0e"/>` +
    `<g transform="rotate(${angle} ${pivot[0]} ${pivot[1]})">` +
    `<path d="${d}" fill="${paint}"/><path d="${d}" fill="url(#td-shade)" stroke="${outline}" stroke-width=".8"/></g>`;
  const hood = s.frunk ? panel(b.hood, b.hoodPivot, b.hoodAngle) : "";
  const lid = s.trunk ? panel(b.lid, b.lidPivot, b.lidAngle) : "";
  const d = s.doors || {};
  const doors =
    (d.door_front_left || (s.anyDoor && !d.door_rear_left)
      ? `<path class="open" d="${b.doorFront}"/>`
      : "") + (d.door_rear_left ? `<path class="open" d="${b.doorRear}"/>` : "");
  const portColor = s.charging ? "#43a047" : "#4fc3f7";
  const cableEnd = Math.min(px + 40, 400);
  const port =
    s.port || s.charging
      ? `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="2" fill="${portColor}" class="${s.charging ? "pulse" : ""}"/>` +
        (s.plugged || s.charging
          ? `<path d="M${px + pw / 2} ${py + ph / 2} C${px + pw + 8} ${py + 6} ${px + 24} ${b.bottom - 6} ${cableEnd} 139" ` +
            `fill="none" stroke="#202226" stroke-width="3" stroke-linecap="round"/>`
          : "")
      : "";
  const arches = b.wheels
    .map(([cx, cy]) => {
      const dx = Math.sqrt(b.arch * b.arch - (b.bottom - cy) ** 2);
      return `<path d="M${cx - dx} ${b.bottom} A${b.arch} ${b.arch} 0 1 1 ${cx + dx} ${b.bottom} Z" fill="#0b0c0e"/>`;
    })
    .join("");
  const title = L ? `<title>${L.vehicle}</title>` : "";
  return `
<svg viewBox="${b.viewBox}" xmlns="http://www.w3.org/2000/svg" role="img">${title}
  <defs>
    <linearGradient id="td-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".4"/>
      <stop offset=".35" stop-color="#fff" stop-opacity=".06"/>
      <stop offset=".55" stop-color="#fff" stop-opacity="0"/>
      <stop offset=".78" stop-color="#000" stop-opacity=".08"/>
      <stop offset="1" stop-color="#000" stop-opacity=".42"/>
    </linearGradient>
    <linearGradient id="td-glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4a5563"/>
      <stop offset=".45" stop-color="#151a20"/>
      <stop offset="1" stop-color="#2a313a"/>
    </linearGradient>
    <linearGradient id="td-rim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#e3e6ea"/>
      <stop offset=".55" stop-color="#9ba2aa"/>
      <stop offset="1" stop-color="#5f666e"/>
    </linearGradient>
    <radialGradient id="td-shadow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#000" stop-opacity=".5"/>
      <stop offset="1" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="200" cy="140" rx="196" ry="6" fill="url(#td-shadow)"/>
  ${arches}
  <g data-role="body">
    <path d="${b.body}" fill="${paint}"/>
    <path d="${b.body}" fill="url(#td-shade)" stroke="${outline}" stroke-width=".8"/>
    <path d="${b.rocker}" fill="#000" fill-opacity=".22"/>
    <path d="${b.intake}" fill="#0b0c0e" fill-opacity=".7"/>
    <path d="${b.beltline}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.1"/>
  </g>
  <path d="${b.glass}" fill="url(#td-glass)" data-role="windows" class="${s.anyWindow ? "open-glass" : ""}"/>
  <path d="${b.roofGlass}" fill="none" stroke="#0b0c0e" stroke-width="2.4" stroke-linecap="round"/>
  <path d="${b.glass}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width=".8"/>
  ${b.pillars.map((p) => `<path d="${p}" stroke="#0b0c0e" stroke-width="3.2"/>`).join("")}
  ${b.seams.map((p) => `<path d="${p}" fill="none" stroke="${seam}" stroke-width=".9"/>`).join("")}
  ${b.handles.map(([x, y]) => `<rect x="${x}" y="${y}" width="17" height="2.6" rx="1.3" fill="${seam}"/>`).join("")}
  <path d="${b.mirror}" fill="#0b0c0e"/>
  <g data-role="doors">${doors}</g>
  <path d="${b.headlight}" fill="#2a2e34"/>
  <path d="${b.led}" fill="none" stroke="#f4f7fb" stroke-width="1.1" stroke-linecap="round"/>
  <path d="${b.taillight}" fill="#c62828"/>
  <g data-role="frunk">${hood}</g>
  <g data-role="trunk">${lid}</g>
  <g data-role="charge_port_door">${port}</g>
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
