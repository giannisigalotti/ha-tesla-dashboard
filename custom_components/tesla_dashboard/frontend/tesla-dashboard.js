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

// --- Photo style ---------------------------------------------------------------
// Same layout, pictures and texts as the picture-elements card this project
// started from, with the feel of the Tesla app: pictures cross-fade, buttons
// react at once (the expected state is shown while the car answers) and the
// views slide into each other.
//
// The pictures are not shipped with the integration: they are read from the
// user's own folder (default /local/Tesla/images), laid out as
//   models/<3|y>/<colour>/baseWide.jpg, baseFrunkOpened.jpg, ...
//   buttons/Tesla_Door_Lock.png, ...
// When they are missing the card falls back to the drawings.

const PHOTO_TEXT = {
  it: {
    asleep: "Sospeso",
    parked: "Parcheggiato",
    controls: "Comandi",
    climate: "Climatizzatore",
    active: "Attivo",
    inside: "Interna",
    outside: "Esterna",
    limit: "Limite",
    added: "kWh aggiunti nell'ultima sessione di ricarica",
    setLimit: "Imposta il limite di ricarica",
    amps: "Ampere",
    open: "Apri",
    close: "Chiudi",
    flash: "Lampeggio",
    honk: "Clacson",
    keyless: "Avvia auto",
    windows: "Finestrini",
    confirm: "Confermi operazione selezionata?",
    refresh: "Aggiorna dati",
    failed: "Comando non riuscito",
  },
  en: {
    asleep: "Asleep",
    parked: "Parked",
    controls: "Controls",
    climate: "Climate",
    active: "On",
    inside: "Inside",
    outside: "Outside",
    limit: "Limit",
    added: "kWh added in the last charging session",
    setLimit: "Set the charge limit",
    amps: "Amps",
    open: "Open",
    close: "Close",
    flash: "Flash",
    honk: "Honk",
    keyless: "Start car",
    windows: "Windows",
    confirm: "Confirm the selected action?",
    refresh: "Refresh data",
    failed: "Command failed",
  },
};

const DEFAULT_IMAGE_PATH = "/local/Tesla/images";
const VIEWS = ["main", "charger", "controls", "climate"];

/** Folder of the car pictures for a drawing and a colour. */
export function carFolder(body, color) {
  return `models/${body === "model_3" ? "3" : "y"}/${color || "white"}`;
}

/** CSS of an absolutely placed element, like picture-elements does it. */
function at(top, left, opts = {}) {
  const { center = true, w, h, css = "" } = opts;
  return (
    `top:${top};left:${left};` +
    (center ? "transform:translate(-50%,-50%);" : "") +
    (w ? `width:${w};` : "") +
    (h ? `height:${h};` : "") +
    css
  );
}

const SEAT_IMAGES = {
  off: "Tesla_Heated_Seat_Off.jpg",
  low: "Tesla_Heated_Seat_Low.jpg",
  medium: "Tesla_Heated_Seat_Medium.jpg",
  high: "Tesla_Heated_Seat_High.jpg",
  auto: "Tesla_Heated_Seat_Automatic.png",
};

/** The state a toggle asks for, shown at once while the car answers. */
export function toggleTarget(stateObj) {
  if (!stateObj) return undefined;
  const domain = stateObj.entity_id ? stateObj.entity_id.split(".")[0] : "";
  const s = stateObj.state;
  if (domain === "lock" || s === "locked" || s === "unlocked") return s === "locked" ? "unlocked" : "locked";
  if (domain === "cover" || s === "open" || s === "closed") return s === "open" ? "closed" : "open";
  if (domain === "climate") return s === "off" ? "heat_cool" : "off";
  return s === "on" ? "off" : "on";
}

/**
 * HTML of the photo card: the four views are always there, only the active
 * one is shown, so switching between them can be animated.
 *
 * ctx: { hass, v, s, view, base, car, T, fmt, home, pending (Set of entity ids),
 *        fired (Set of entity ids) }
 */
export function photoCard(ctx) {
  const { hass, v, s, view, base, car, T, fmt } = ctx;
  const E = v.entities;
  const st = (role) => (E[role] ? hass.states[E[role]] : undefined);
  const btn = (file) => `${base}/buttons/${file}`;
  const busy = (role) =>
    E[role] && ((ctx.pending && ctx.pending.has(E[role])) || (ctx.fired && ctx.fired.has(E[role])))
      ? " pending"
      : "";
  const act = (a) => (a ? ` data-act="${a}"` : "");
  const toggle = (role) => (E[role] ? `toggle:${E[role]}` : "");
  const hide = (visible) => (visible ? "" : " hide");

  /** Stacked pictures, the visible one fades in. */
  const swap = (key, pictures, style, action = "", cls = "") =>
    `<div class="el sw${cls}" data-k="${key}" style="${style}"${act(action)}>` +
    pictures
      .map(
        ([src, on], i) =>
          `<img src="${src}" class="${i ? "stack" : "base"}${on ? " on" : ""}" alt="" draggable="false" onerror="this.style.visibility='hidden'">`,
      )
      .join("") +
    `</div>`;
  const overlay = (key, src, visible) =>
    `<img class="el ovl${visible ? " on" : ""}" data-k="${key}" src="${src}" style="${at("13%", "17%", { center: false, w: "64%" })}" alt="" draggable="false" onerror="this.style.visibility='hidden'">`;
  const text = (key, t, style, cls = "", visible = true) =>
    `<div class="el txt ${cls}${hide(visible)}" data-k="${key}" style="${style}">${esc(t ?? "")}</div>`;
  const label = (key, t, style, cls = "") =>
    `<div class="el lbl ${cls}${hide(t != null && t !== "")}" data-k="${key}" style="${style}">${esc(t ?? "")}</div>`;
  const icon = (key, name, style, action = "", cls = "", visible = true) =>
    `<ha-icon class="el ${cls}${hide(visible)}" data-k="${key}" icon="${name}" style="${style}"${act(action)}></ha-icon>`;
  const back = (key) =>
    swap(key, [[btn("Tesla_Back_Button.jpg"), true]], at("8%", "7%", { w: "50px", h: "50px" }), "view:main", " press");

  const pct = s.battery;
  const fill = pct == null ? "#333" : pct <= 10 ? "Red" : pct <= 25 ? "Yellow" : "Green";
  const battery = (key, left) =>
    `<div class="el battery${s.charging ? " charging" : ""}${hide(E.battery_level)}" data-k="${key}" style="${at("5.2%", left, { center: false })}"${act(E.battery_level ? `more:${E.battery_level}` : "")}>` +
    `<div style="width:${pct ?? 0}%;background-color:${fill}"></div></div>`;
  const range = (key, top, left) => label(key, fmt("battery_range"), at(top, left, { center: false }), "range");

  const lock = st("lock");
  const locked = lock && lock.state === "locked";
  const climate = st("climate");
  const climateOn = Boolean(climate && climate.state !== "off");
  const port = st("charge_port_door");
  const portOpen = Boolean(port && port.state === "open");
  const lockSwap = (key, style) =>
    lock
      ? swap(
          key,
          [
            [btn("Tesla_Door_Lock.png"), locked],
            [btn("Tesla_Door_Unlock.png"), !locked],
          ],
          style,
          toggle("lock"),
          " press" + busy("lock"),
        )
      : "";

  // Main view -------------------------------------------------------------
  const charging = st("charging");
  const chargingActive =
    charging && !["disconnected", "off", "unavailable", "unknown"].includes(String(charging.state).toLowerCase());
  const location = st("location");
  const atHome = Boolean(location && (location.state === "home" || location.state === ctx.home));
  const main =
    `<img class="bg" src="${base}/${car}/baseWide.jpg" alt="" draggable="false">` +
    overlay("ovl-port", `${base}/${car}/baseChargeportOpened.jpg`, s.port && !s.frunk) +
    overlay("ovl-frunk", `${base}/${car}/baseFrunkOpened.jpg`, s.frunk) +
    overlay("ovl-trunk", `${base}/${car}/baseTrunkOpened.jpg`, s.trunk && !s.frunk && !s.port) +
    battery("m-bat", "4.9%") +
    range("m-range", "2%", "15%") +
    text("m-status", s.status === "asleep" ? T.asleep : T.parked, at("1.7%", "22%", { center: false }), "row bold") +
    icon("m-refresh", "mdi:refresh", at("15%", "93%", { css: "color:#039be5" }), E.refresh ? `press:${E.refresh}` : "", "press" + (busy("refresh") ? " spinning" : ""), Boolean(E.refresh)) +
    lockSwap("m-lock", at("31%", "93%", { w: "9%" })) +
    (climate
      ? swap(
          "m-fan",
          [
            [btn("Tesla_Climate_Fan_Off.jpg"), !climateOn],
            [btn("Tesla_Climate_Fan_On.jpg"), climateOn],
          ],
          at("51%", "92.5%", { w: "9%" }),
          toggle("climate"),
          " press" + (climateOn ? " fan-on" : "") + busy("climate"),
        )
      : "") +
    swap(
      "m-port",
      [
        [btn("Tesla_Charge_Port_Closed.png"), !s.port],
        [btn("Tesla_Charge_Port_Opened.png"), s.port],
      ],
      at("69.5%", "92.5%", { w: "9%" }),
      "view:charger",
      " press",
    ) +
    (E.frunk
      ? swap(
          "m-frunk",
          [
            [btn("Tesla_Frunk_Closed.jpg"), !s.frunk],
            [btn("Tesla_Frunk_Opened.jpg"), s.frunk],
          ],
          at("87%", "92.5%", { w: "9%" }),
          toggle("frunk"),
          " press" + busy("frunk"),
        )
      : "") +
    icon("m-plug", "mdi:ev-plug-tesla", s.port ? at("12.5%", "11%", { center: false, css: "color:Cyan" }) : at("13%", "18%", { center: false, css: "color:#161719" }), "", "plug") +
    label("m-power", s.port ? fmt("charger_power") : null, at("9%", "17%", { center: false }), "cyan") +
    label("m-charging", s.port ? fmt("charging") : null, at("13%", "17%", { center: false }), "cyan") +
    swap("m-controls", [[btn("Tesla_Controls_Button_Stateless.jpg"), true]], at("65%", "0%", { center: false, w: "85%" }), "view:controls", " row-btn") +
    text("m-controls-t", T.controls, at("69.5%", "15%", { center: false }), "menu") +
    swap(
      "m-climate",
      [
        [btn("Tesla_Climate_Button_Off.jpg"), !climateOn],
        [btn("Tesla_Climate_Button_On.jpg"), climateOn],
      ],
      at("79%", "0%", { center: false, w: "85%" }),
      "view:climate",
      " row-btn",
    ) +
    text("m-active", T.active, at("94%", "50%"), "small", climateOn) +
    text("m-inside", T.inside, at("94%", "21%"), "small grey") +
    text("m-climate-t", T.climate, at("84%", "15%", { center: false }), "menu") +
    label("m-inside-v", fmt("inside_temperature"), at("94%", "35%"), "grey g85") +
    icon("m-charge-ic", atHome ? "mdi:home-lightning-bolt-outline" : "mdi:ev-station", at("3.5%", "70%", { center: false, css: "color:green" }), "", "", Boolean(chargingActive)) +
    swap(
      "m-cable",
      [
        [btn("Tesla_Recharge_Cable_Blu.png"), !s.charging],
        [btn("Tesla_Recharge_Cable.png"), s.charging],
      ],
      at("36%", "83%", { w: "27.3%" }),
      "",
      " cable" + hide(s.port && (s.plugged || s.charging)) + (s.charging ? " flowing" : ""),
    );

  // Charger view ----------------------------------------------------------
  const limit = st("charge_limit");
  const current = st("charge_current");
  const slider = (stateObj, role) =>
    stateObj
      ? `<input type="range" data-number="${E[role]}" min="${stateObj.attributes.min ?? 0}" ` +
        `max="${stateObj.attributes.max ?? 100}" step="${stateObj.attributes.step ?? 1}" value="${parseFloat(stateObj.state) || 0}">`
      : "";
  const charger =
    `<img class="bg" src="${btn("Tesla_Empty_Canvas.jpg")}" alt="" draggable="false">` +
    back("c-back") +
    battery("c-bat", "70%") +
    range("c-range", "1%", "83%") +
    text("c-limit", limit ? `${T.limit}: ${limit.state}%` : "", at("12%", "0%", { center: false }), "row bold", Boolean(limit)) +
    text(
      "c-added",
      st("charge_energy_added") ? `${st("charge_energy_added").state} ${T.added}` : "",
      at("19%", "0%", { center: false }),
      "row grey",
      Boolean(st("charge_energy_added")),
    ) +
    text("c-set", T.setLimit, at("62%", "0%", { center: false }), "row bold", Boolean(limit)) +
    (limit
      ? `<div class="el slider" data-k="c-slider" style="${at("70%", "9%", { center: false, w: "80%" })}">${slider(limit, "charge_limit")}` +
        `<span>${esc(fmt("charge_limit") || "")}</span></div>`
      : "") +
    (current
      ? `<div class="el number" data-k="c-amps" style="${at("85%", "9%", { center: false, w: "80%" })}">` +
        `<div class="nhead"><ha-icon icon="mdi:current-ac"></ha-icon><span>${T.amps}</span><b>${esc(fmt("charge_current") || "")}</b></div>` +
        `${slider(current, "charge_current")}</div>`
      : "");

  // Controls view ---------------------------------------------------------
  const command = (key, role, labelText, top, iconName) =>
    E[role]
      ? `<div class="el cmd press${busy(role)}" data-k="${key}" style="${at(top, "80%")}"${act(`confirm:${E[role]}`)}>` +
        `<ha-icon icon="${(st(role) && st(role).attributes.icon) || iconName}"></ha-icon><span>${esc(labelText)}</span></div>`
      : "";
  const windowsOpen = Boolean(st("windows") && st("windows").state === "open");
  const pill = (key, role, top) =>
    E[role]
      ? `<div class="el pill press${busy(role)}" data-k="${key}" style="${at(top, "27.5%")}"${act(toggle(role))}>` +
        `${st(role) && st(role).state === "open" ? T.close : T.open}</div>`
      : "";
  const controls =
    `<img class="bg" src="${base}/${car}/controlsBackground.jpg" alt="" draggable="false">` +
    text("k-title", T.controls, at("7%", "50%"), "title") +
    back("k-back") +
    pill("k-frunk", "frunk", "22%") +
    pill("k-trunk", "trunk", "85%") +
    lockSwap("k-lock", at("60%", "27.5%", { w: "9%" })) +
    (port
      ? swap(
          "k-port",
          [
            [btn("Tesla_Charge_Port_Closed.png"), !portOpen],
            [btn("Tesla_Charge_Port_Opened.png"), portOpen],
          ],
          at("85%", "9%", { w: "9%" }),
          toggle("charge_port_door"),
          " press" + busy("charge_port_door"),
        )
      : "") +
    command("k-flash", "flash_lights", T.flash, "20%", "mdi:flashlight") +
    command("k-honk", "honk", T.honk, "40%", "mdi:bullhorn") +
    command("k-keyless", "keyless_driving", T.keyless, "60%", "mdi:car-key") +
    (E.windows
      ? `<div class="el cmd press${busy("windows")}" data-k="k-windows" style="${at("80%", "80%")}"${act(toggle("windows"))}>` +
        `<ha-icon icon="${windowsOpen ? "mdi:window-open" : "mdi:window-closed"}"></ha-icon><span>${T.windows}</span></div>`
      : "");

  // Climate view ----------------------------------------------------------
  const seat = (key, role, top, left) => {
    const seatState = st(role);
    if (!seatState) return "";
    const level = String(seatState.state).toLowerCase();
    return swap(
      key,
      Object.entries(SEAT_IMAGES).map(([k, file]) => [btn(file), k === level || (k === "off" && !SEAT_IMAGES[level])]),
      at(top, left, { w: "4%" }),
      `select:${E[role]}`,
      " press" + busy(role),
    );
  };
  const unit = (hass.config && hass.config.unit_system && hass.config.unit_system.temperature) || "°C";
  const target = climate && climate.attributes.temperature != null ? `${climate.attributes.temperature} ${unit}` : null;
  const climateView =
    `<img class="bg" src="${base}/${car}/climateBackground_Fire8HD.jpg" alt="" draggable="false">` +
    seat("t-s1", "seat_heater_front_left", "31%", "25.9%") +
    seat("t-s2", "seat_heater_front_right", "31%", "38%") +
    seat("t-s3", "seat_heater_rear_left", "50%", "25.9%") +
    seat("t-s4", "seat_heater_rear_center", "50%", "31.5%") +
    seat("t-s5", "seat_heater_rear_right", "50%", "37.2%") +
    label("t-in", fmt("inside_temperature") && `${T.inside} ${fmt("inside_temperature")}`, at("20%", "64%"), "grey g92") +
    label("t-out", fmt("outside_temperature") && `${T.outside} ${fmt("outside_temperature")}`, at("20%", "87%"), "grey g92") +
    (climate
      ? swap(
          "t-power",
          [
            [btn("Tesla_Climate_Button_Power_Off.jpg"), !climateOn],
            [btn("Tesla_Climate_Button_Power_On.jpg"), climateOn],
          ],
          at("40%", "58%", { w: "50px", h: "50px" }),
          toggle("climate"),
          " press" + busy("climate"),
        )
      : "") +
    label("t-target", target, at("42.5%", "73.7%"), "big") +
    (E.windows
      ? swap("t-vent", [[btn("Tesla_Vent_Windows_Button.jpg"), true]], at("41%", "90.5%", { w: "60px", h: "60px" }), toggle("windows"), " press" + busy("windows"))
      : "") +
    (E.defrost || E.windows
      ? swap(
          "t-defrost",
          [[btn("Tesla_Climate_Button_Defrost_Off_324.jpg"), true]],
          at("77%", "74.5%", { w: "210px", h: "150px" }),
          toggle(E.defrost ? "defrost" : "windows"),
          " press" + busy(E.defrost ? "defrost" : "windows"),
        )
      : "") +
    back("t-back");

  const views = { main, charger, controls, climate: climateView };
  return (
    `<div class="pe" data-view="${view}">` +
    VIEWS.map(
      (name) => `<section class="view v-${name}${name === view ? " active" : ""}" data-k="view-${name}">${views[name]}</section>`,
    ).join("") +
    `</div>`
  );
}

/**
 * Patch `from` to look like `to`, keeping the nodes that did not change so
 * that CSS transitions run (a full innerHTML would restart them).
 */
export function morph(from, to) {
  if (from.nodeType === 3 || to.nodeType === 3) {
    if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
    return;
  }
  for (const { name, value } of [...to.attributes]) {
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
  for (const { name } of [...from.attributes]) {
    if (!to.hasAttribute(name)) from.removeAttribute(name);
  }
  if (from.tagName === "INPUT") {
    if (!from.matches(":active") && String(from.value) !== to.getAttribute("value")) from.value = to.getAttribute("value");
    return;
  }
  const a = [...from.childNodes];
  const b = [...to.childNodes];
  const same =
    a.length === b.length &&
    a.every(
      (n, i) =>
        n.nodeType === b[i].nodeType &&
        (n.nodeType !== 1 ||
          (n.tagName === b[i].tagName && n.getAttribute("data-k") === b[i].getAttribute("data-k"))),
    );
  if (!same) {
    from.replaceChildren(...b);
    return;
  }
  a.forEach((n, i) => morph(n, b[i]));
}

const PHOTO_CSS = `
  ha-card.photo { padding: 0; background: #161719; color: #fff; overflow: hidden; }
  .pe { position: relative; font-family: gotham, "Gotham", Tahoma, sans-serif; color: #fff; line-height: normal;
    -webkit-tap-highlight-color: transparent; user-select: none; }
  .pe .view { position: absolute; top: 0; left: 0; width: 100%; opacity: 0; pointer-events: none;
    transform: translateX(10%) scale(.98); transition: opacity .4s ease, transform .45s cubic-bezier(.2,.8,.2,1); }
  .pe .view.active { position: relative; opacity: 1; pointer-events: auto; transform: none; }
  .pe[data-view="main"] .view:not(.active) { transform: translateX(10%) scale(.98); }
  .pe:not([data-view="main"]) .v-main { transform: translateX(-10%) scale(.98); }
  .pe img.bg { width: 100%; display: block; }
  .pe .el { position: absolute; transition: opacity .35s ease; }
  .pe .hide { opacity: 0; pointer-events: none; }
  .pe [data-act] { cursor: pointer; }
  .pe .press { transition: scale .12s ease, filter .2s ease, opacity .35s ease; }
  .pe .press:active { scale: .88; filter: brightness(1.35); }
  .pe .row-btn:active { filter: brightness(1.6); }
  .pe .sw img { display: block; width: 100%; height: 100%; object-fit: contain; transition: opacity .45s ease; }
  .pe .sw img.stack { position: absolute; inset: 0; }
  .pe .sw img:not(.on) { opacity: 0; }
  .pe .sw.row-btn img { height: auto; }
  .pe .sw.row-btn img.stack { height: 100%; }
  .pe .ovl { opacity: 0; scale: 1.04; transition: opacity .7s ease, scale .9s cubic-bezier(.2,.8,.2,1); pointer-events: none; }
  .pe .ovl.on { opacity: 1; scale: 1; }
  .pe .pending { animation: td-pend 1.1s ease-in-out infinite; }
  @keyframes td-pend { 50% { filter: drop-shadow(0 0 8px #3e6ae1) brightness(1.4); } }
  .pe .fan-on img.on { animation: td-rot 3s linear infinite; }
  .pe .spinning { animation: td-rot 1s linear infinite; }
  @keyframes td-rot { to { rotate: 360deg; } }
  .pe .flowing img.on { animation: td-glow 1.6s ease-in-out infinite; }
  @keyframes td-glow { 50% { filter: drop-shadow(0 0 6px #00e676); } }
  .pe .battery.charging div { background-image: linear-gradient(90deg, transparent 0, rgba(255,255,255,.55) 50%, transparent 100%);
    background-size: 30px 100%; background-repeat: no-repeat; animation: td-shine 1.6s linear infinite; }
  @keyframes td-shine { from { background-position: -30px 0; } to { background-position: 50px 0; } }
  .pe .err { animation: td-shake .5s; }
  @keyframes td-shake { 20%, 60% { translate: -4px 0; } 40%, 80% { translate: 4px 0; } }
  .pe .txt { white-space: nowrap; }
  .pe .lbl { padding: 8px; white-space: nowrap; }
  .pe .row { padding: 10px 16px; }
  .pe .bold { font-weight: bold; }
  .pe .grey { color: #8a8a8d; }
  .pe .menu { color: #fff; font-size: 130%; font-weight: 550; font-family: Tahoma, sans-serif; pointer-events: none; }
  .pe .small { font-size: 90%; font-family: Tahoma, sans-serif; pointer-events: none; }
  .pe .g85 { font-size: 85%; font-family: Tahoma, sans-serif; }
  .pe .g92 { font-size: 92%; }
  .pe .big { font-size: 200%; }
  .pe .cyan { color: Cyan; font-size: 90%; font-weight: bold; }
  .pe .range { color: #8a8a8d; font-weight: bold; }
  .pe .title { font-size: 130%; font-weight: 550; font-family: Tahoma, sans-serif; }
  .pe .battery { width: 45px; height: 15px; border-radius: 3px; background: #333; overflow: hidden; }
  .pe .battery div { height: 100%; border-radius: 3px; transition: width .8s ease; }
  .pe .pill { background: #fff; color: #000; border-radius: 16px; padding: 4px 14px; font-size: 90%; }
  .pe .cmd { width: 80px; height: 60px; background: #141613; color: #8a8a8d; display: flex;
    flex-direction: column; align-items: center; justify-content: center; gap: 4px; font-size: 14px; }
  .pe .cmd ha-icon { --mdc-icon-size: 25px; color: #8a8a8d; }
  .pe .slider { display: flex; align-items: center; gap: 12px; }
  .pe input[type=range] { flex: 1; width: 100%; accent-color: #3e6ae1; }
  .pe .number { background: rgba(255,255,255,.06); border-radius: 12px; padding: 8px 12px; box-sizing: border-box; }
  .pe .nhead { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  .pe .nhead span { flex: 1; }
`;

// --- Studio style --------------------------------------------------------------
// The look of the Tesla app for everybody: the car picture comes at runtime from
// Tesla's own configurator (nothing is shipped or stored), buttons and icons
// are drawn here. Used when the user's picture folder is not there.

const PAINT_CODES = {
  white: "$PPSW",
  black: "$PBSB",
  silver: "$PMSS",
  grey: "$PMNG",
  blue: "$PPSB",
  red: "$PPMR",
};

/** URL of the configurator picture of a car (transparent background). */
export function teslaImage(body, color, view = "STUD_3QTR", size = 1200) {
  const model = body === "model_3" ? "m3" : "my";
  const options = [PAINT_CODES[color] || PAINT_CODES.white, model === "m3" ? "$W39B" : "$WY19B"].join(",");
  return (
    "https://static-assets.tesla.com/configurator/compositor?context=design_studio_2" +
    `&options=${encodeURIComponent(options)}&view=${view}&model=${model}&size=${size}&bkba_opt=1`
  );
}

const STUDIO_TEXT = {
  it: {
    charge: "Ricarica",
    frunkOpen: "Frunk aperto",
    trunkOpen: "Bagagliaio aperto",
    portOpen: "Sportello aperto",
    plugged: "Cavo collegato",
    charging: "In carica",
    locked: "Bloccata",
    unlocked: "Sbloccata",
    climateOff: "Spento",
    frunk: "Frunk",
    trunk: "Bagagliaio",
    port: "Sportello",
    lock: "Blocca",
    unlock: "Sblocca",
    seats: "Sedili riscaldati",
    defrost: "Sbrinamento",
    vent: "Arieggia",
    toFull: "Al completo tra",
    target: "Temperatura impostata",
  },
  en: {
    charge: "Charging",
    frunkOpen: "Frunk open",
    trunkOpen: "Trunk open",
    portOpen: "Charge port open",
    plugged: "Plugged in",
    charging: "Charging",
    locked: "Locked",
    unlocked: "Unlocked",
    climateOff: "Off",
    frunk: "Frunk",
    trunk: "Trunk",
    port: "Charge port",
    lock: "Lock",
    unlock: "Unlock",
    seats: "Heated seats",
    defrost: "Defrost",
    vent: "Vent",
    toFull: "Full in",
    target: "Target temperature",
  },
};

// Where the frunk, the trunk and the charge port are on the 3/4 picture
// (percent of the picture, car facing left).
const SPOTS = {
  model_3: { frunk: [24, 46], trunk: [79, 39], port: [81, 46] },
  model_y: { frunk: [23, 45], trunk: [82, 34], port: [83, 44] },
};
// The picture is 16:9, shown zoomed in a 2:1 box (cropped above and below).
const CAR_ZOOM = 1.22;
const spot = ([x, y]) =>
  `left:${(50 + (x - 50) * CAR_ZOOM).toFixed(1)}%;top:${(50 + (y - 50) * CAR_ZOOM * 1.125).toFixed(1)}%`;

// Original line icons (24x24, drawn with currentColor). The lid of the frunk
// and of the trunk turns when it opens.
const CAR_BODY =
  '<path d="M3.6 11.6 2.6 12.8v2.4M8.2 10.7l3-2.9c.4-.4.9-.6 1.4-.6h4.3c.6 0 1.1.3 1.4.7l2.2 2.8M22.7 12.5v2.7"/>' +
  '<circle cx="6.8" cy="15.6" r="1.9"/><circle cx="17.3" cy="15.6" r="1.9"/><path d="M8.7 15.6h6.7"/>';
const ICONS = {
  frunk: (open) =>
    `<svg viewBox="0 0 24 24" class="ic${open ? " open" : ""}">${CAR_BODY}` +
    '<path class="lid front" d="M3.6 11.6 8.2 10.7"/><path d="M20.5 10.7l1.4.6c.5.2.8.7.8 1.2"/></svg>',
  trunk: (open) =>
    `<svg viewBox="0 0 24 24" class="ic${open ? " open" : ""}">${CAR_BODY}` +
    '<path d="M3.6 11.6 8.2 10.7"/><path class="lid rear" d="M20.5 10.7l1.4.6c.5.2.8.7.8 1.2"/></svg>',
  vent:
    '<svg viewBox="0 0 24 24" class="ic"><path d="M4 18V9.5L9.5 5H20v13z"/><path d="M6.5 13h11M6.5 10.5h11" class="dash"/></svg>',
};

const SEAT_LEVELS = { off: 0, low: 1, medium: 2, high: 3 };

/** HTML of the studio card (same four views as the photo card). */
export function studioCard(ctx) {
  const { hass, v, s, view, T, U, fmt, carUrl, carFailed, drawing } = ctx;
  const E = v.entities;
  const st = (role) => (E[role] ? hass.states[E[role]] : undefined);
  const busy = (role) =>
    E[role] && ((ctx.pending && ctx.pending.has(E[role])) || (ctx.fired && ctx.fired.has(E[role]))) ? " pending" : "";
  const act = (a) => (a ? ` data-act="${a}"` : "");
  const toggle = (role) => (E[role] ? `toggle:${E[role]}` : "");
  const spots = SPOTS[v.body] || SPOTS.model_y;
  const mdi = (name) => `<ha-icon icon="${name}"></ha-icon>`;

  const lock = st("lock");
  const locked = Boolean(lock && lock.state === "locked");
  const climate = st("climate");
  const climateOn = Boolean(climate && climate.state !== "off");
  const pct = s.battery;
  const batColor = pct == null ? "#5c5e62" : pct <= 10 ? "#e82127" : pct <= 20 ? "#f5a623" : s.charging ? "#30d158" : "#e6e6e6";

  const batteryBar = (key, big = false) =>
    `<div class="bat${big ? " full" : ""}${s.charging ? " charging" : ""}" data-k="${key}"${act(E.battery_level ? `more:${E.battery_level}` : "")}>` +
    `<div class="fill" style="width:${pct ?? 0}%;background:${batColor}"></div>` +
    (big && s.limit != null ? `<div class="lim" style="left:${s.limit}%"></div>` : "") +
    `</div>`;

  const header = (key, title) =>
    `<div class="hd" data-k="${key}"><div class="back press" data-act="view:main">${mdi("mdi:chevron-left")}</div>` +
    `<div class="htitle">${esc(title)}</div><div class="back ghost"></div></div>`;

  const hotspot = (key, where, label, on, cls = "") =>
    `<div class="hs${on ? " on" : ""}${cls}" data-k="${key}" style="${spot(where)}"><i></i><span>${esc(label)}</span></div>`;

  const carPicture = (key, spotsHtml = "", cls = "") =>
    `<div class="car${cls}" data-k="${key}">` +
    (carFailed
      ? `<div class="draw">${drawing}</div>`
      : `<img class="pic" src="${carUrl}" alt="" draggable="false" style="scale:${CAR_ZOOM}">`) +
    spotsHtml +
    `</div>`;

  const portLabel = s.charging
    ? `${U.charging}${fmt("charger_power") ? " · " + fmt("charger_power") : ""}`
    : s.plugged
      ? U.plugged
      : U.portOpen;
  const portSpot = (key) =>
    hotspot(key, spots.port, portLabel, s.port || s.plugged || s.charging, " right" + (s.charging ? " green" : s.plugged ? " plug" : ""));
  const openingSpots = (prefix) =>
    hotspot(`${prefix}-hs-frunk`, spots.frunk, U.frunkOpen, s.frunk, " left" + busy("frunk")) +
    hotspot(`${prefix}-hs-trunk`, spots.trunk, U.trunkOpen, s.trunk && !(s.port || s.plugged || s.charging), " right" + busy("trunk")) +
    portSpot(`${prefix}-hs-port`);

  /** Round button of the main row. */
  const round = (key, iconHtml, action, cls = "", label = "") =>
    `<div class="rb press${cls}" data-k="${key}"${act(action)}><div class="ring">${iconHtml}</div>` +
    (label ? `<span>${esc(label)}</span>` : "") +
    `</div>`;

  /** Row of the menu under the buttons. */
  const menuRow = (key, iconName, title, sub, action, cls = "") =>
    `<div class="mr press${cls}" data-k="${key}"${act(action)}>${mdi(iconName)}` +
    `<div class="mt"><div>${esc(title)}</div>${sub ? `<small>${esc(sub)}</small>` : ""}</div>${mdi("mdi:chevron-right")}</div>`;

  // Main view -------------------------------------------------------------
  const statusText =
    { asleep: T.asleep, parked: T.parked }[s.status] || (s.status === "charging" ? U.charging : ctx.L[s.status] || T.parked);
  const climateSub = climateOn
    ? `${T.active}${fmt("inside_temperature") ? " · " + T.inside + " " + fmt("inside_temperature") : ""}`
    : fmt("inside_temperature")
      ? `${T.inside} ${fmt("inside_temperature")}`
      : U.climateOff;
  const chargeSub = s.charging
    ? [fmt("charger_power"), fmt("time_to_full") && `${U.toFull} ${fmt("time_to_full")}`].filter(Boolean).join(" · ")
    : fmt("charge_limit")
      ? `${T.limit} ${fmt("charge_limit")}`
      : "";
  const main =
    `<div class="top" data-k="m-top">` +
    `<div class="name">${esc(ctx.name)}</div>` +
    `<div class="line">${E.battery_level ? batteryBar("m-bat") : ""}` +
    `<b>${pct == null ? "" : Math.round(pct) + "%"}</b><span>${esc(fmt("battery_range") || "")}</span>` +
    (s.charging ? mdi("mdi:lightning-bolt") : "") +
    `</div><div class="status">${esc(statusText)}${locked ? "" : lock ? " · " + U.unlocked : ""}</div></div>` +
    (E.refresh
      ? `<div class="refresh press${busy("refresh") ? " spinning" : ""}" data-k="m-refresh"${act(`press:${E.refresh}`)}>${mdi("mdi:refresh")}</div>`
      : "") +
    carPicture("m-car", openingSpots("m")) +
    `<div class="rbs" data-k="m-rbs">` +
    (lock
      ? round("m-lock", mdi(locked ? "mdi:lock" : "mdi:lock-open-variant"), toggle("lock"), (locked ? "" : " active") + busy("lock"))
      : "") +
    (climate
      ? round("m-fan", mdi("mdi:fan"), toggle("climate"), (climateOn ? " active fan-on" : "") + busy("climate"))
      : "") +
    round("m-port", mdi("mdi:ev-plug-tesla"), "view:charger", s.port || s.charging ? " active" : "") +
    (E.frunk ? round("m-frunk", ICONS.frunk(s.frunk), toggle("frunk"), (s.frunk ? " active" : "") + busy("frunk")) : "") +
    `</div>` +
    `<div class="mlist" data-k="m-menu">` +
    menuRow("m-controls", "mdi:car-outline", T.controls, "", "view:controls") +
    menuRow("m-climate", "mdi:fan", T.climate, climateSub, "view:climate", climateOn ? " on" : "") +
    menuRow("m-charge", "mdi:lightning-bolt-outline", U.charge, chargeSub, "view:charger", s.charging ? " on" : "") +
    `</div>`;

  // Charger view ----------------------------------------------------------
  const limit = st("charge_limit");
  const current = st("charge_current");
  const port = st("charge_port_door");
  const portOpen = Boolean(port && port.state === "open");
  const slider = (stateObj, role) =>
    `<input type="range" data-number="${E[role]}" min="${stateObj.attributes.min ?? 0}" ` +
    `max="${stateObj.attributes.max ?? 100}" step="${stateObj.attributes.step ?? 1}" value="${parseFloat(stateObj.state) || 0}">`;
  const facts = [
    s.charging && fmt("charger_power"),
    s.charging && fmt("time_to_full") && `${U.toFull} ${fmt("time_to_full")}`,
    fmt("charge_energy_added") && `+${fmt("charge_energy_added")}`,
  ].filter(Boolean);
  const charger =
    header("c-hd", U.charge) +
    carPicture("c-car", portSpot("c-port")) +
    `<div class="big-pct" data-k="c-pct"><b>${pct == null ? "–" : Math.round(pct)}<small>%</small></b>` +
    `<span>${esc(fmt("battery_range") || "")}</span></div>` +
    (E.battery_level ? batteryBar("c-bat", true) : "") +
    `<div class="facts" data-k="c-facts">${esc(facts.join(" · ") || fmt("charging") || "")}</div>` +
    (limit
      ? `<div class="setting" data-k="c-limit"><div class="sh"><span>${T.setLimit}</span><b>${esc(fmt("charge_limit") || "")}</b></div>${slider(limit, "charge_limit")}</div>`
      : "") +
    (current
      ? `<div class="setting" data-k="c-amps"><div class="sh"><span>${T.amps}</span><b>${esc(fmt("charge_current") || "")}</b></div>${slider(current, "charge_current")}</div>`
      : "") +
    (port
      ? `<div class="wide press${busy("charge_port_door")}" data-k="c-portbtn"${act(toggle("charge_port_door"))}>` +
        `${mdi("mdi:ev-plug-tesla")}<span>${portOpen ? T.close : T.open} ${U.port.toLowerCase()}</span></div>`
      : "");

  // Controls view ---------------------------------------------------------
  const pill = (key, role, where, cls) =>
    E[role]
      ? `<div class="lidpill press${cls}${busy(role)}" data-k="${key}" style="${spot(where)}"${act(toggle(role))}>` +
        `<small>${role === "frunk" ? U.frunk : U.trunk}</small>${st(role) && st(role).state === "open" ? T.close : T.open}</div>`
      : "";
  const tile = (key, iconHtml, labelText, action, cls = "") =>
    `<div class="tile press${cls}" data-k="${key}"${act(action)}>${iconHtml}<span>${esc(labelText)}</span></div>`;
  const windowsOpen = Boolean(st("windows") && st("windows").state === "open");
  const controls =
    header("k-hd", T.controls) +
    carPicture("k-car", pill("k-frunk", "frunk", spots.frunk, " left") + pill("k-trunk", "trunk", spots.trunk, "") + portSpot("k-port")) +
    `<div class="tiles" data-k="k-tiles">` +
    (lock ? tile("k-lock", mdi(locked ? "mdi:lock" : "mdi:lock-open-variant"), locked ? U.unlock : U.lock, toggle("lock"), (locked ? "" : " active") + busy("lock")) : "") +
    (port ? tile("k-portt", mdi("mdi:ev-plug-tesla"), U.port, toggle("charge_port_door"), (portOpen ? " active" : "") + busy("charge_port_door")) : "") +
    (E.trunk ? tile("k-trunkt", ICONS.trunk(s.trunk), U.trunk, toggle("trunk"), (s.trunk ? " active" : "") + busy("trunk")) : "") +
    (E.flash_lights ? tile("k-flash", mdi("mdi:car-light-high"), T.flash, `confirm:${E.flash_lights}`, busy("flash_lights")) : "") +
    (E.honk ? tile("k-honk", mdi("mdi:bullhorn-outline"), T.honk, `confirm:${E.honk}`, busy("honk")) : "") +
    (E.keyless_driving ? tile("k-keyless", mdi("mdi:car-key"), T.keyless, `confirm:${E.keyless_driving}`, busy("keyless_driving")) : "") +
    (E.windows ? tile("k-windows", ICONS.vent, T.windows, toggle("windows"), (windowsOpen ? " active" : "") + busy("windows")) : "") +
    `</div>`;

  // Climate view ----------------------------------------------------------
  const unit = (hass.config && hass.config.unit_system && hass.config.unit_system.temperature) || "°C";
  const targetTemp = climate ? parseFloat(climate.attributes.temperature) : NaN;
  const seat = (key, role) => {
    const seatState = st(role);
    if (!seatState) return `<div class="seat none" data-k="${key}"></div>`;
    const raw = String(seatState.state).toLowerCase();
    const level = SEAT_LEVELS[raw] ?? 0;
    return (
      `<div class="seat press lv${level}${raw.startsWith("auto") ? " auto" : ""}${busy(role)}" data-k="${key}"${act(`select:${E[role]}`)}>` +
      mdi("mdi:car-seat-heater") +
      `<div class="lv"><i></i><i></i><i></i></div></div>`
    );
  };
  const hasSeats = ["seat_heater_front_left", "seat_heater_front_right", "seat_heater_rear_left", "seat_heater_rear_center", "seat_heater_rear_right"].some((r) => E[r]);
  const climateView =
    header("t-hd", T.climate) +
    `<div class="temps" data-k="t-temps"><span>${T.inside} <b>${esc(fmt("inside_temperature") || "–")}</b></span>` +
    `<span>${T.outside} <b>${esc(fmt("outside_temperature") || "–")}</b></span></div>` +
    (climate
      ? `<div class="thermo${climateOn ? " on" : ""}" data-k="t-thermo">` +
        `<div class="step press${busy("climate")}" data-act="temp:-">${mdi("mdi:chevron-left")}</div>` +
        `<div class="tv"><b>${Number.isFinite(targetTemp) ? targetTemp.toFixed(1).replace(/\.0$/, "") : "–"}<small>${unit}</small></b><span>${climateOn ? T.active : U.climateOff}</span></div>` +
        `<div class="step press${busy("climate")}" data-act="temp:+">${mdi("mdi:chevron-right")}</div></div>` +
        `<div class="power press${climateOn ? " on" : ""}${busy("climate")}" data-k="t-power"${act(toggle("climate"))}>${mdi("mdi:power")}</div>`
      : "") +
    (hasSeats
      ? `<div class="seats" data-k="t-seats"><small>${U.seats}</small>` +
        `<div class="srow">${seat("t-s1", "seat_heater_front_left")}${seat("t-s2", "seat_heater_front_right")}</div>` +
        `<div class="srow">${seat("t-s3", "seat_heater_rear_left")}${seat("t-s4", "seat_heater_rear_center")}${seat("t-s5", "seat_heater_rear_right")}</div></div>`
      : "") +
    `<div class="tiles" data-k="t-tiles">` +
    (E.defrost ? tile("t-defrost", mdi("mdi:car-defrost-front"), U.defrost, toggle("defrost"), (st("defrost") && st("defrost").state === "on" ? " active" : "") + busy("defrost")) : "") +
    (E.windows ? tile("t-vent", ICONS.vent, U.vent, toggle("windows"), (windowsOpen ? " active" : "") + busy("windows")) : "") +
    `</div>`;

  const views = { main, charger, controls, climate: climateView };
  return (
    `<div class="pe st" data-view="${view}">` +
    VIEWS.map(
      (name) => `<section class="view v-${name}${name === view ? " active" : ""}" data-k="view-${name}">${views[name]}</section>`,
    ).join("") +
    `</div>`
  );
}

const STUDIO_CSS = `
  ha-card.studio { padding: 0; background: radial-gradient(120% 70% at 50% 30%, #26282c 0, #121314 70%); color: #fff; overflow: hidden; }
  .st { font-family: "Gotham SSm", gotham, -apple-system, "Segoe UI", Roboto, Tahoma, sans-serif; padding: 18px 18px 14px; }
  .st .view { padding: inherit; box-sizing: border-box; }
  .st .view.active { padding: 0; }
  .st ha-icon { display: inline-flex; flex: none; width: var(--mdc-icon-size, 24px); height: var(--mdc-icon-size, 24px); }
  .st .top { padding: 4px 4px 0; }
  .st .name { font-size: 26px; font-weight: 600; letter-spacing: .2px; }
  .st .line { display: flex; align-items: center; gap: 8px; margin-top: 6px; color: #e6e6e6; font-size: 15px; }
  .st .line b { font-weight: 600; }
  .st .line span { color: #9b9ca0; }
  .st .line ha-icon { --mdc-icon-size: 18px; color: #30d158; }
  .st .status { color: #9b9ca0; font-size: 14px; margin-top: 4px; }
  .st .refresh { position: absolute; top: 4px; right: 0; color: #9b9ca0; padding: 6px; }
  .st .bat { position: relative; width: 44px; height: 14px; border: 1.5px solid #8e8f93; border-radius: 4px; padding: 1.5px; box-sizing: border-box; cursor: pointer; }
  .st .bat::after { content: ""; position: absolute; right: -4.5px; top: 3.5px; width: 2.5px; height: 4px; background: #8e8f93; border-radius: 0 1px 1px 0; }
  .st .bat .fill { height: 100%; border-radius: 1.5px; transition: width .8s ease, background .4s; max-width: 100%; }
  .st .bat.full { width: 100%; height: 22px; border-radius: 6px; margin: 8px 0 6px; }
  .st .bat.full::after { display: none; }
  .st .bat.full .fill { border-radius: 3px; }
  .st .bat .lim { position: absolute; top: -4px; bottom: -4px; width: 2px; background: #fff; opacity: .7; }
  .st .bat.charging .fill { background-image: linear-gradient(90deg, transparent 0, rgba(255,255,255,.6) 50%, transparent 100%) !important;
    background-size: 40px 100%; background-repeat: no-repeat; animation: td-shine 1.8s linear infinite; }
  .st .car { position: relative; aspect-ratio: 2 / 1; margin: 0 -18px; overflow: hidden; }
  .st .car .pic { width: 100%; height: 100%; object-fit: cover; display: block; animation: td-in .9s cubic-bezier(.2,.8,.2,1); }
  @keyframes td-in { from { opacity: 0; translate: 6% 0; } }
  .st .car .draw { position: absolute; inset: 8% 6%; }
  .st .car .draw svg { width: 100%; height: 100%; }
  .st .hs { position: absolute; width: 0; height: 0; opacity: 0; transition: opacity .5s ease; pointer-events: none; }
  .st .hs.on { opacity: 1; }
  .st .hs i { position: absolute; left: -6px; top: -6px; width: 12px; height: 12px; border-radius: 50%; background: #3e6ae1;
    box-shadow: 0 0 0 0 rgba(62,106,225,.7); animation: td-ping 1.8s ease-out infinite; }
  .st .hs span { position: absolute; bottom: 14px; left: 50%; translate: -50% 0; white-space: nowrap; font-size: 12px; font-weight: 600;
    background: rgba(18,19,20,.82); padding: 4px 9px; border-radius: 12px; border: 1px solid rgba(255,255,255,.12); }
  .st .hs.left span { left: -14px; translate: 0 0; }
  .st .hs.right span { left: auto; right: -14px; translate: 0 0; }
  .st .hs.green i { background: #30d158; animation-name: td-ping-g; }
  .st .hs.green span { color: #30d158; }
  .st .hs.plug i { background: #64d2ff; }
  @keyframes td-ping { 70% { box-shadow: 0 0 0 12px rgba(62,106,225,0); } 100% { box-shadow: 0 0 0 0 rgba(62,106,225,0); } }
  @keyframes td-ping-g { 0% { box-shadow: 0 0 0 0 rgba(48,209,88,.7); } 70% { box-shadow: 0 0 0 14px rgba(48,209,88,0); } 100% { box-shadow: 0 0 0 0 rgba(48,209,88,0); } }
  .st .rbs { display: flex; justify-content: space-around; margin: 0 0 14px; }
  .st .rb { display: flex; flex-direction: column; align-items: center; cursor: pointer; }
  .st .ring { width: 54px; height: 54px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    color: #d0d1d3; background: rgba(255,255,255,.05); transition: background .3s, color .3s, box-shadow .3s; }
  .st .rb.active .ring { color: #fff; background: rgba(62,106,225,.22); box-shadow: inset 0 0 0 1.5px #3e6ae1; }
  .st .ring ha-icon, .st .ring .ic { --mdc-icon-size: 26px; width: 26px; height: 26px; }
  .st .fan-on ha-icon { animation: td-rot 2.4s linear infinite; }
  .st .ic { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; width: 26px; height: 26px; overflow: visible; }
  .st .ic .lid { transition: transform .6s cubic-bezier(.3,1.4,.5,1); transform-box: view-box; }
  .st .ic .lid.front { transform-origin: 8.2px 10.7px; }
  .st .ic .lid.rear { transform-origin: 20.5px 10.7px; }
  .st .ic.open .lid.front { transform: rotate(32deg); }
  .st .ic.open .lid.rear { transform: rotate(-38deg); }
  .st .ic .dash { stroke-dasharray: 2 2; }
  .st .mlist { border-top: 1px solid rgba(255,255,255,.08); }
  .st .mr { display: flex; align-items: center; gap: 14px; padding: 13px 4px; border-bottom: 1px solid rgba(255,255,255,.08); cursor: pointer; transition: background .2s; }
  .st .mr:active { background: rgba(255,255,255,.05); scale: 1; }
  .st .mr > ha-icon:first-child { color: #d0d1d3; }
  .st .mr.on > ha-icon:first-child { color: #3e6ae1; }
  .st .mr .mt { flex: 1; font-size: 16px; }
  .st .mr small { display: block; color: #9b9ca0; font-size: 13px; margin-top: 2px; }
  .st .mr > ha-icon:last-child { color: #5c5e62; }
  .st .hd { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
  .st .hd .htitle { font-size: 18px; font-weight: 600; }
  .st .back { width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; color: #d0d1d3; cursor: pointer; }
  .st .back.ghost { visibility: hidden; }
  .st .big-pct { display: flex; align-items: baseline; gap: 10px; }
  .st .big-pct b { font-size: 44px; font-weight: 300; }
  .st .big-pct b small { font-size: 22px; }
  .st .big-pct span { color: #9b9ca0; }
  .st .facts { color: #9b9ca0; font-size: 14px; min-height: 18px; margin-bottom: 8px; }
  .st .setting { background: rgba(255,255,255,.05); border-radius: 12px; padding: 12px 14px; margin-top: 10px; }
  .st .sh { display: flex; justify-content: space-between; font-size: 14px; color: #d0d1d3; margin-bottom: 4px; }
  .st input[type=range] { width: 100%; accent-color: #3e6ae1; }
  .st .wide { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 12px; padding: 12px;
    border-radius: 12px; background: rgba(255,255,255,.08); cursor: pointer; font-size: 15px; }
  .st .lidpill { position: absolute; translate: -50% -50%; background: rgba(255,255,255,.92); color: #171a20; border-radius: 16px;
    padding: 5px 14px; font-size: 13px; font-weight: 600; text-align: center; line-height: 1.15; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.4); }
  .st .lidpill small { display: block; font-size: 10px; font-weight: 500; color: #5c5e62; }
  .st .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 10px; margin-top: 8px; }
  .st .tile { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px 6px; border-radius: 14px;
    background: rgba(255,255,255,.05); color: #d0d1d3; font-size: 13px; cursor: pointer; transition: background .3s, color .3s, scale .12s; }
  .st .tile.active { background: rgba(62,106,225,.22); color: #fff; box-shadow: inset 0 0 0 1.5px #3e6ae1; }
  .st .tile ha-icon, .st .tile .ic { --mdc-icon-size: 26px; }
  .st .temps { display: flex; justify-content: space-around; color: #9b9ca0; font-size: 14px; margin: 8px 0 4px; }
  .st .temps b { color: #e6e6e6; font-weight: 500; }
  .st .thermo { display: flex; align-items: center; justify-content: center; gap: 22px; margin: 14px 0 6px; }
  .st .thermo .tv { text-align: center; min-width: 120px; }
  .st .thermo .tv b { font-size: 52px; font-weight: 300; display: block; line-height: 1; }
  .st .thermo .tv b small { font-size: 20px; margin-left: 2px; }
  .st .thermo .tv span { color: #9b9ca0; font-size: 13px; }
  .st .thermo.on .tv b { color: #fff; text-shadow: 0 0 24px rgba(62,106,225,.6); }
  .st .step { width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,.06); display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .st .power { width: 58px; height: 58px; margin: 6px auto 14px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    background: rgba(255,255,255,.06); color: #d0d1d3; cursor: pointer; transition: background .3s, color .3s, box-shadow .3s; }
  .st .power.on { background: #3e6ae1; color: #fff; box-shadow: 0 0 22px rgba(62,106,225,.55); }
  .st .seats { background: rgba(255,255,255,.04); border-radius: 18px 18px 14px 14px; padding: 10px 14px 14px; }
  .st .seats > small { color: #9b9ca0; font-size: 12px; }
  .st .srow { display: flex; justify-content: space-around; margin-top: 8px; }
  .st .seat { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px 10px; border-radius: 12px; cursor: pointer; color: #8e8f93; }
  .st .seat.none { visibility: hidden; }
  .st .seat ha-icon { --mdc-icon-size: 28px; transition: color .3s; }
  .st .seat .lv { display: flex; gap: 3px; }
  .st .seat .lv i { width: 7px; height: 3px; border-radius: 2px; background: #3a3b3e; transition: background .3s; }
  .st .seat.lv1 ha-icon, .st .seat.lv2 ha-icon, .st .seat.lv3 ha-icon { color: #ff6b3d; }
  .st .seat.lv1 .lv i:nth-child(-n+1), .st .seat.lv2 .lv i:nth-child(-n+2), .st .seat.lv3 .lv i { background: #ff6b3d; }
`;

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

const IMAGE_FILES_CHECKED = new Map();
const FAILED_PICTURES = new Set();

/** Tell whether the user's picture folder has this car (cached per URL). */
function imageExists(url) {
  if (!IMAGE_FILES_CHECKED.has(url)) {
    IMAGE_FILES_CHECKED.set(
      url,
      new Promise((resolve) => {
        const probe = new Image();
        probe.onload = () => resolve(true);
        probe.onerror = () => resolve(false);
        probe.src = url;
      }),
    );
  }
  return IMAGE_FILES_CHECKED.get(url);
}

class TeslaDashboardCard extends HTMLElement {
  constructor() {
    super();
    // Commands sent and not yet confirmed by the car: entity id -> expected state.
    this._pending = new Map();
    // Buttons just pressed (no state to wait for): shown as busy for a moment.
    this._fired = new Set();
  }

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
    const now = Date.now();
    for (const [id, p] of this._pending) {
      const stateObj = hass.states[id];
      if (now > p.until || (stateObj && String(stateObj.state) === String(p.state))) this._pending.delete(id);
    }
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
      // style: "photo" (the user's own pictures), "studio" (Tesla's
      // configurator pictures) or "drawing"; "auto" (the default) means photo
      // when the user's folder has this car, studio otherwise. The card config
      // wins over the choice made in the integration options of the car.
      const style = this._config.style || (this._vehicle && this._vehicle.style) || "auto";
      this._mode = style === "drawing" ? "drawing" : "studio";
      if (this._vehicle && (style === "photo" || style === "auto")) {
        const base = this._imageBase();
        const car = this._carFolder();
        if (await imageExists(`${base}/${car}/baseWide.jpg`)) this._mode = "photo";
      }
    } catch (err) {
      this._error = String(err && err.message ? err.message : err);
      this._vehicle = null;
    } finally {
      this._loading = false;
    }
    this._signature = undefined;
    this._render();
  }

  _imageBase() {
    return String(this._config.image_path || DEFAULT_IMAGE_PATH).replace(/\/$/, "");
  }

  _carFolder() {
    const v = this._vehicle;
    return this._config.car_images || v.image_folder || carFolder(v.body, v.color);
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
      this.shadowRoot.addEventListener("change", (ev) => this._change(ev));
      // Tesla's picture did not load (offline, service changed): draw the car.
      this.shadowRoot.addEventListener(
        "error",
        (ev) => {
          const el = ev.target;
          if (el && el.classList && el.classList.contains("pic")) {
            FAILED_PICTURES.add(el.getAttribute("src"));
            this._signature = undefined;
            this._render();
          }
        },
        true,
      );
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
      this._hass.language + "|" + this._mode + "|" + (this._view || "main") + "|" +
      [...this._pending.keys(), ...this._fired].join(",") + "|" + ids.map((id) => {
        const s = this._hass.states[id];
        return s ? s.state + (s.last_updated || "") : "";
      }).join("|");
    if (signature === this._signature) return;
    this._signature = signature;

    const s = vehicleState(this._hass, v.entities);
    if (this._mode === "photo" || this._mode === "studio") {
      this._renderPhoto(v);
      return;
    }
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

  _change(ev) {
    const el = ev.target;
    const entityId = el && el.getAttribute && el.getAttribute("data-number");
    if (!entityId) return;
    this._send(entityId, String(Number(el.value)), "number", "set_value", { value: Number(el.value) });
  }

  /** Call a service showing the expected state at once (until the car answers). */
  _send(entityId, expected, domain, service, data = {}) {
    if (expected !== undefined) {
      this._pending.set(entityId, { state: expected, until: Date.now() + 45000 });
      setTimeout(() => {
        this._signature = undefined;
        this._render();
      }, 45500);
    } else {
      this._fired.add(entityId);
      setTimeout(() => {
        this._fired.delete(entityId);
        this._signature = undefined;
        this._render();
      }, 2500);
    }
    this._signature = undefined;
    this._render();
    Promise.resolve(this._hass.callService(domain, service, { entity_id: entityId, ...data })).catch(() => {
      this._pending.delete(entityId);
      this._fired.delete(entityId);
      this._signature = undefined;
      this._render();
      const el = this.shadowRoot && this.shadowRoot.querySelector(".view.active");
      if (el) {
        el.classList.remove("err");
        void el.offsetWidth;
        el.classList.add("err");
      }
    });
  }

  /** The states as the card shows them: real ones plus commands in flight. */
  _viewHass() {
    if (!this._pending.size) return this._hass;
    const states = Object.create(this._hass.states);
    for (const [id, p] of this._pending) {
      const real = this._hass.states[id];
      if (real) states[id] = { ...real, state: p.state };
    }
    const hass = Object.create(this._hass);
    hass.states = states;
    return hass;
  }

  _renderPhoto(v) {
    const hass = this._viewHass();
    const lang = (hass.language || "en").startsWith("it") ? "it" : "en";
    const fmt = (role) => {
      const id = v.entities[role];
      const st = id && hass.states[id];
      if (!st || ["unknown", "unavailable"].includes(st.state)) return null;
      return hass.formatEntityState
        ? hass.formatEntityState(st)
        : `${st.state}${st.attributes.unit_of_measurement ? " " + st.attributes.unit_of_measurement : ""}`;
    };
    const s = vehicleState(hass, v.entities);
    const ctx = {
      hass,
      v,
      s,
      view: this._view || "main",
      T: PHOTO_TEXT[lang],
      fmt,
      pending: new Set(this._pending.keys()),
      fired: this._fired,
    };
    const mode = this._mode;
    let html;
    if (mode === "studio") {
      const carUrl = teslaImage(v.body, v.color);
      html = studioCard({
        ...ctx,
        U: STUDIO_TEXT[lang],
        L: strings(hass),
        name: this._config.name || v.name,
        carUrl,
        carFailed: FAILED_PICTURES.has(carUrl),
        drawing: FAILED_PICTURES.has(carUrl) ? carSvg(v.body, v.color, s, strings(hass)) : "",
      });
    } else {
      html = photoCard({
        ...ctx,
        base: this._imageBase(),
        car: this._carFolder(),
        home: this._config.home_zone,
      });
    }
    const current = this.shadowRoot.querySelector(`ha-card.${mode} > .pe`);
    if (!current) {
      this.shadowRoot.innerHTML =
        `<style>${CSS}${PHOTO_CSS}${mode === "studio" ? STUDIO_CSS : ""}</style>` +
        `<ha-card class="${mode}" aria-label="${esc(v.name)}">${html}</ha-card>`;
      return;
    }
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    morph(current, tpl.content.firstElementChild);
  }

  _act(act) {
    const [kind, ...rest] = act.split(":");
    const entityId = rest.join(":");
    const hass = this._hass;
    const stateObj = hass.states[entityId];
    const domain = entityId.split(".")[0];
    const T = PHOTO_TEXT[(hass.language || "en").startsWith("it") ? "it" : "en"];
    if (kind === "view") {
      this._view = entityId;
      this._signature = undefined;
      this._render();
    } else if (kind === "more") {
      this._moreInfo(entityId);
    } else if (kind === "temp") {
      const climateId = this._vehicle.entities.climate;
      const climate = climateId && hass.states[climateId];
      const current = climate ? parseFloat(climate.attributes.temperature) : NaN;
      if (!Number.isFinite(current)) return;
      const stepSize = climate.attributes.target_temp_step || 0.5;
      const min = climate.attributes.min_temp ?? -Infinity;
      const max = climate.attributes.max_temp ?? Infinity;
      const next = Math.min(max, Math.max(min, current + (entityId === "+" ? stepSize : -stepSize)));
      if (next !== current) this._send(climateId, undefined, "climate", "set_temperature", { temperature: next });
    } else if (kind === "press") {
      this._send(entityId, undefined, "button", "press");
    } else if (kind === "confirm") {
      if (window.confirm(T.confirm)) this._send(entityId, undefined, "button", "press");
    } else if (kind === "select" && stateObj) {
      const options = stateObj.attributes.options || [];
      const next = options.length ? options[(options.indexOf(stateObj.state) + 1) % options.length] : undefined;
      this._send(entityId, next, "select", "select_next", { cycle: true });
    } else if (kind === "toggle" && stateObj) {
      const shown = this._pending.has(entityId) ? { ...stateObj, state: this._pending.get(entityId).state } : stateObj;
      const target = toggleTarget(shown);
      const services = {
        lock: target === "locked" ? "lock" : "unlock",
        climate: target === "off" ? "turn_off" : "turn_on",
        cover: target === "open" ? "open_cover" : "close_cover",
        switch: target === "on" ? "turn_on" : "turn_off",
      };
      if (services[domain]) this._send(entityId, target, domain, services[domain]);
      else this._moreInfo(entityId);
    }
  }

  _moreInfo(entityId) {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }),
    );
  }

  _click(ev) {
    const v = this._vehicle;
    if (!v) return;
    const path = ev.composedPath();
    const actor = path.find((el) => el.getAttribute && el.getAttribute("data-act"));
    if (actor) {
      this._act(actor.getAttribute("data-act"));
      return;
    }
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
