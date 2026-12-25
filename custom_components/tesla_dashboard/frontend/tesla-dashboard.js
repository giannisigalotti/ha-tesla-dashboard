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
 * Styles: "3d" (the default: still pictures drawn from 3D models, see frontend/3d),
 * "studio" (Tesla's configurator pictures, loaded on the fly) and "drawing" (our own
 * drawings, coloured with the colour chosen in the integration options; also
 * used when the other two cannot be shown).
 */

const VERSION = "0.8.2";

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

// --- Tyres -----------------------------------------------------------------------

export const TIRES = ["front_left", "front_right", "rear_left", "rear_right"];
/** Below this (cold tyres are inflated to about 2.9 bar) a tyre is shown as low. */
export const LOW_TIRE_BAR = 2.6;
const PER_BAR = { bar: 1, mbar: 1000, psi: 14.5038, kpa: 100, hpa: 1000, pa: 100000, atm: 0.986923 };

/**
 * The four pressures as the card writes them: in bar where distances are in km,
 * else in psi. Null when the car reports none.
 */
export function tirePressures(hass, entities) {
  const metric = ((hass.config && hass.config.unit_system) || {}).length !== "mi";
  const unit = metric ? "bar" : "psi";
  const digits = metric ? 1 : 0;
  const tires = TIRES.map((key) => {
    const state = hass.states[entities[`tire_pressure_${key}`]];
    const value = state ? parseFloat(state.state) : NaN;
    const per = state ? PER_BAR[String(state.attributes.unit_of_measurement || "bar").toLowerCase()] : undefined;
    if (!Number.isFinite(value) || !per) return { key, text: "–", low: false };
    const bar = value / per;
    return {
      key,
      text: (metric ? bar : bar * PER_BAR.psi).toLocaleString(hass.language || "en", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
      // Rounded as written in bar, so "2,6" is never shown as low.
      low: Math.round(bar * 10) / 10 < LOW_TIRE_BAR,
    };
  });
  return tires.some((x) => x.text !== "–") ? { unit, tires } : null;
}

// --- Drawn cars ----------------------------------------------------------------
// Our own drawings, used by the "drawing" style and when Tesla's picture does
// not load: a three-quarter view (front) and a view from above, for the Model 3
// and the Model Y. The art comes from tools/cars (node tools/build_cars.mjs);
// the colour of the car is the CSS variable --paint. Frunk, trunk, charge port
// and cable are layers that fade in and out with the state of the car.

// <generated:cars> (tools/build_cars.mjs: do not edit by hand)
const CAR_ART = {"model_3":{"threeQuarter":{"defs":"<defs><linearGradient id=\"body\" x1=\"35%\" y1=\"0%\" x2=\"65%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 56%)\"/><stop offset=\"0.38\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 20%)\"/><stop offset=\"0.66\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 40%)\"/></linearGradient><linearGradient id=\"hood\" x1=\"75%\" y1=\"0%\" x2=\"24%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 17%)\"/><stop offset=\"0.36\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 31%)\"/><stop offset=\"0.74\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 20%)\"/><stop offset=\"1\" stop-color=\"var(--paint, #e5e7ea)\"/></linearGradient><linearGradient id=\"side\" x1=\"15%\" y1=\"4%\" x2=\"67%\" y2=\"97%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 42%)\"/><stop offset=\"0.32\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 19%)\"/><stop offset=\"0.52\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"0.74\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 29%)\"/><stop offset=\"0.91\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 53%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 23%)\"/></linearGradient><linearGradient id=\"nose\" x1=\"30%\" y1=\"0%\" x2=\"17%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 38%)\"/><stop offset=\"0.26\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 19%)\"/><stop offset=\"0.55\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"0.79\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 41%)\"/><stop offset=\"0.88\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 49%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 13%)\"/></linearGradient><linearGradient id=\"sill\" x1=\"0%\" y1=\"100%\" x2=\"52%\" y2=\"0%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 63%)\"/><stop offset=\"0.4\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 38%)\"/><stop offset=\"0.67\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 23%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 38%)\"/></linearGradient><linearGradient id=\"trim\" x1=\"35%\" y1=\"0%\" x2=\"65%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 62%)\"/><stop offset=\"0.54\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 17%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 33%)\"/></linearGradient><linearGradient id=\"glass\" x1=\"18%\" y1=\"4%\" x2=\"55%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#9ca7b4\"/><stop offset=\"0.12\" stop-color=\"#5d6672\"/><stop offset=\"0.34\" stop-color=\"#253039\"/><stop offset=\"0.65\" stop-color=\"#14191f\"/><stop offset=\"1\" stop-color=\"#222831\"/></linearGradient><linearGradient id=\"glassSide\" x1=\"30%\" y1=\"0%\" x2=\"65%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#66737f\"/><stop offset=\"0.29\" stop-color=\"#3f4a54\"/><stop offset=\"0.74\" stop-color=\"#22292e\"/><stop offset=\"1\" stop-color=\"#4b535b\"/></linearGradient><linearGradient id=\"lens\" x1=\"12%\" y1=\"0%\" x2=\"75%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#adb8c2\"/><stop offset=\"0.31\" stop-color=\"#56636f\"/><stop offset=\"0.54\" stop-color=\"#161b21\"/><stop offset=\"0.78\" stop-color=\"#323c46\"/><stop offset=\"1\" stop-color=\"#10151b\"/></linearGradient><linearGradient id=\"tyre\" x1=\"0%\" y1=\"12%\" x2=\"90%\" y2=\"88%\"><stop offset=\"0\" stop-color=\"#24292e\"/><stop offset=\"0.36\" stop-color=\"#101316\"/><stop offset=\"0.74\" stop-color=\"#0b0d0f\"/><stop offset=\"1\" stop-color=\"#33373b\"/></linearGradient><linearGradient id=\"metal\" x1=\"16%\" y1=\"0%\" x2=\"74%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#e1e4e6\"/><stop offset=\"0.25\" stop-color=\"#9ca4ab\"/><stop offset=\"0.56\" stop-color=\"#5e6770\"/><stop offset=\"0.8\" stop-color=\"#b8bec2\"/><stop offset=\"1\" stop-color=\"#626970\"/></linearGradient><radialGradient id=\"shadow\"><stop stop-color=\"#000\" stop-opacity=\".85\"/><stop offset=\".58\" stop-color=\"#000\" stop-opacity=\".48\"/><stop offset=\"1\" stop-color=\"#000\" stop-opacity=\"0\"/></radialGradient></defs>","layers":[{"svg":"<ellipse cx=\"339\" cy=\"248\" rx=\"211\" ry=\"43\" fill=\"url(#shadow)\" transform=\"rotate(-13 339 248)\"/><ellipse cx=\"303\" cy=\"281\" rx=\"143\" ry=\"34\" fill=\"url(#shadow)\"/><g transform=\"translate(323 271) skewX(-13) scale(21 34)\"><ellipse cx=\"-0.27\" rx=\"1.08\" ry=\"1.01\" fill=\"#121416\"/><circle r=\"1\" fill=\"url(#tyre)\" stroke=\"#12151a\" stroke-width=\".025\"/><circle r=\".914\" fill=\"none\" stroke=\"#636971\" stroke-width=\".014\" opacity=\".58\"/><circle r=\".82\" fill=\"#393e45\" stroke=\"#81888d\" stroke-width=\".027\"/><circle r=\".72\" fill=\"#1e252a\"/><circle r=\".54\" fill=\"none\" stroke=\"#9ba0a2\" stroke-width=\".065\" opacity=\".48\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(0)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(36)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(72)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(108)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(144)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(180)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(216)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(252)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(288)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(324)\" stroke=\"#14181d\" stroke-width=\".023\"/><circle r=\".237\" fill=\"url(#metal)\" stroke=\"#363c42\" stroke-width=\".04\"/><circle r=\".095\" fill=\"#30363b\"/><path d=\"M-.06-.01H.06M0-.055V.06\" stroke=\"#9da7af\" stroke-width=\".016\"/></g><g transform=\"translate(502 197) skewX(-13) scale(17.4 28)\"><ellipse cx=\"-0.26\" rx=\"1.08\" ry=\"1.01\" fill=\"#121416\"/><circle r=\"1\" fill=\"url(#tyre)\" stroke=\"#12151a\" stroke-width=\".025\"/><circle r=\".914\" fill=\"none\" stroke=\"#636971\" stroke-width=\".014\" opacity=\".58\"/><circle r=\".82\" fill=\"#393e45\" stroke=\"#81888d\" stroke-width=\".027\"/><circle r=\".72\" fill=\"#1e252a\"/><circle r=\".54\" fill=\"none\" stroke=\"#9ba0a2\" stroke-width=\".065\" opacity=\".48\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(0)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(36)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(72)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(108)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(144)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(180)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(216)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(252)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(288)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.15 .05L-.22-.69L-.14-.83L-.03-.8L.09-.13L.14 .06Z\" fill=\"url(#metal)\" transform=\"rotate(324)\" stroke=\"#14181d\" stroke-width=\".023\"/><circle r=\".237\" fill=\"url(#metal)\" stroke=\"#363c42\" stroke-width=\".04\"/><circle r=\".095\" fill=\"#30363b\"/><path d=\"M-.06-.01H.06M0-.055V.06\" stroke=\"#9da7af\" stroke-width=\".016\"/></g><path d=\"M243 158 Q240 149 246 143 Q251 139 254 145 L251 152Z\" fill=\"url(#trim)\" stroke=\"#50555b\" stroke-width=\".6\"/>"},{"cls":"o-t","svg":"<path d=\"M451 99 C463 90 475 72 482 62 Q484 59 490 60 L511 65 Q527 70 535 79 L533 84 C517 90 514 103 507 116 L492 121Z\" fill=\"url(#trim)\" stroke=\"#30353c\" stroke-width=\"1\"/><path d=\"M459 99 Q474 86 485 67 L493 66 Q514 70 528 80 Q517 86 507 111Z\" fill=\"url(#glassSide)\" stroke=\"#23292e\" stroke-width=\"1.1\"/><path d=\"M469 96 L487 73 Q499 72 517 80 L507 96 Q489 91 477 103Z\" fill=\"#181e24\" stroke=\"#697178\" stroke-opacity=\".68\" stroke-width=\".73\"/><path d=\"M479 91 Q491 79 511 82 M486 96 Q496 89 509 91\" fill=\"none\" stroke=\"#363f47\" stroke-width=\"1.15\" opacity=\"0.81\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M495 106 L514 77\" fill=\"none\" stroke=\"#14191f\" stroke-width=\"2.4\" opacity=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M495 106 L514 77\" fill=\"none\" stroke=\"#acb1b8\" stroke-width=\"0.78\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"svg":"<path d=\"M162 256 C157 243 159 226 168 212 C179 192 208 178 234 164 C253 151 270 129 310 109 C347 89 371 86 413 89 C460 91 493 98 509 108 C524 117 529 132 530 155 Q533 173 522 187 C521 172 516 161 503 166 C489 170 480 185 476 207 L348 272 C350 249 344 231 328 235 C311 237 298 252 293 294 Q287 303 260 301 C223 301 186 288 168 272 Q160 266 162 256Z\" fill=\"url(#body)\" stroke=\"#292e34\" stroke-width=\".58\"/><path d=\"M296 240 C331 225 343 207 356 197 C403 183 456 167 494 139 C507 130 513 119 511 111 Q530 120 530 154 Q532 172 522 187 C521 172 516 161 503 166 C489 170 480 185 476 207 L348 272 C350 247 345 230 328 235 Q309 238 300 253Z\" fill=\"url(#side)\" /><path d=\"M349 259 C388 241 435 224 477 197 L476 207 L348 272Z\" fill=\"url(#sill)\" /><path d=\"M355 230 C406 217 439 197 474 182 C459 197 415 225 357 244Z\" fill=\"#f2f5fa\" opacity=\".14\"/><path d=\"M164 220 C177 197 213 177 234 165 C258 183 292 199 348 199 C332 212 314 221 303 226 C267 250 245 260 223 249 C202 242 178 235 164 220Z\" fill=\"url(#hood)\" /><path d=\"M164 217 C166 238 191 243 222 251 C240 256 261 255 290 240 Q305 231 312 226 C304 239 294 257 293 277 L292 294 Q287 301 264 301 C222 300 184 285 168 272 Q155 263 160 246 C158 236 160 223 164 217Z\" fill=\"url(#nose)\" /><path d=\"M164 238 C190 256 246 269 285 252\" fill=\"none\" stroke=\"#f7fbff\" stroke-width=\"0.74\" opacity=\"0.44\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M165 249 C187 263 207 269 239 275 L255 283 Q248 287 227 281 C201 275 178 267 165 258 Q161 253 165 249Z\" fill=\"#14191f\" /><path d=\"M165 249 C187 263 207 269 239 275 L255 283 Q248 287 227 281 C201 275 178 267 165 258 Q161 253 165 249Z\" fill=\"none\" stroke=\"#d4dae0\" stroke-width=\"0.63\" opacity=\"0.49\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M247 274 C259 276 271 276 281 274 L280 282 Q275 289 262 288 L244 288 Q264 285 271 281 Q256 280 247 274Z\" fill=\"#333a42\" /><path d=\"M167 265Q225 298 280 294\" fill=\"none\" stroke=\"#eee\" stroke-width=\"0.7\" opacity=\"0.31\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M232 166 C257 146 274 126 316 105 C353 87 382 87 424 91 C459 93 479 98 495 105 C454 103 420 114 397 131 C372 150 359 177 348 200 C314 201 262 189 232 166Z\" fill=\"url(#glass)\" stroke=\"#161b20\" stroke-width=\"1\"/><path d=\"M241 160 C274 132 317 98 353 92 Q412 86 453 99 C413 97 387 106 352 132 C324 152 310 170 297 189 Q259 180 241 160Z\" fill=\"#f7fbff\" opacity=\".095\"/><path d=\"M243 174 Q291 190 342 194 L348 187 Q296 180 251 167Z\" fill=\"#1b2025\" opacity=\".77\"/><path d=\"M247 174 Q280 188 313 192 M301 192Q319 195 340 196\" fill=\"none\" stroke=\"#0d1116\" stroke-width=\"0.78\" opacity=\"0.82\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M232 166 C257 146 274 126 316 105 C353 87 382 87 424 91 C459 93 479 98 495 105 C454 103 420 114 397 131 C372 150 359 177 348 200 C314 201 262 189 232 166Z\" fill=\"none\" stroke=\"#ced4db\" stroke-width=\"0.65\" opacity=\"0.42\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M357 193 C375 165 388 138 419 125 Q454 110 492 115 C489 133 477 145 459 154 Q409 179 357 193Z\" fill=\"url(#glassSide)\" stroke=\"#24292f\" stroke-width=\".7\"/><path d=\"M419 125 L427 122 C432 136 434 148 435 166 L427 170 C427 151 424 136 419 125Z M470 116 L473 116 Q474 129 479 140 L477 143 Q470 133 470 116Z\" fill=\"#161b20\" opacity=\".84\"/><path d=\"M234 166 C270 189 314 199 347 199 C359 176 371 151 398 130 Q445 100 495 105\" fill=\"none\" stroke=\"#eef4fc\" stroke-width=\"1.05\" opacity=\"0.69\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M357 193 C375 165 388 138 419 125 Q454 110 492 115 C489 133 477 145 459 154 Q409 179 357 193Z\" fill=\"none\" stroke=\"#e0e9f1\" stroke-width=\"0.65\" opacity=\"0.42\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"cls":"o-f","svg":"<path d=\"M183 219 C193 198 213 180 234 169 C269 185 306 199 337 204 C310 215 295 229 267 241 C235 251 205 252 185 235 Q177 229 183 219Z\" fill=\"url(#trim)\" stroke=\"#383d44\" stroke-width=\".58\"/><path d=\"M183 219 C193 198 213 180 234 169 C269 185 306 199 337 204 C310 215 295 229 267 241 C235 251 205 252 185 235 Q177 229 183 219Z\" fill=\"#343940\" transform=\"translate(6 7) scale(.978 .969)\"/><path d=\"M228 173 Q251 170 291 187 Q316 195 331 204 Q309 213 286 208 Q258 200 215 198Z\" fill=\"#22272e\" stroke=\"#171b20\" stroke-width=\"1\"/><path d=\"M185 222 Q205 204 226 198 C246 196 275 207 280 221 C274 233 252 243 228 245 C210 243 189 237 183 230Z\" fill=\"#15191e\" stroke=\"#7a8188\" stroke-opacity=\".65\" stroke-width=\"1.16\"/><path d=\"M188 224 C202 211 215 205 229 204 C243 201 263 212 270 220 Q268 228 254 234 Q235 245 225 240 C208 240 193 233 188 230Z\" fill=\"url(#glassSide)\" /><path d=\"M199 229 Q217 217 230 217 Q245 218 255 230 C245 236 235 241 225 239 Q210 238 199 232Z\" fill=\"#30363c\" stroke=\"#161b20\" stroke-width=\".72\"/><path d=\"M185 222 Q205 204 226 198 C246 196 275 207 280 221 C274 233 252 243 228 245 C210 243 189 237 183 230Z\" fill=\"none\" stroke=\"#767d82\" stroke-width=\"0.65\" opacity=\"0.61\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"293\" cy=\"210\" r=\"1.5\" fill=\"#709bb3\" stroke=\"#1b2127\" stroke-width=\".5\"/><path d=\"M315 199 L304 167\" fill=\"none\" stroke=\"#101419\" stroke-width=\"2.8\" opacity=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M315 199 L304 167\" fill=\"none\" stroke=\"#788087\" stroke-width=\"1.05\" opacity=\"0.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M231 168 C228 153 220 121 215 104 C226 97 247 102 268 113 C302 130 323 166 340 206 C315 198 294 194 268 181 Q253 174 231 168Z\" fill=\"url(#side)\" stroke=\"#26292f\" stroke-width=\"1\"/><path d=\"M236 162 C231 146 228 127 222 107 Q235 102 257 113 Q302 132 332 196 Q308 187 285 182 Q260 168 236 162Z\" fill=\"url(#glassSide)\" stroke=\"#1d2228\" stroke-width=\".9\"/><path d=\"M242 154 Q263 158 282 170 Q304 179 322 192 Q317 177 306 169 Q285 154 244 140Z\" fill=\"#1b2025\" stroke=\"#7a8084\" stroke-opacity=\".54\" stroke-width=\".73\"/><path d=\"M229 112q9 2 14 8l-1 6-7-3Z M245 117q8 3 14 10l-2 6-6-3Z M262 126q8 3 13 10l-1 5-7-2Z\" fill=\"#b9c0c6\" opacity=\".12\" stroke=\"#13171d\" stroke-width=\".62\"/><path d=\"M234 128q8 4 14 10l-1 5-8-4Z M251 135q11 6 15 11l-2 4-9-5Z M271 144q8 5 12 11l-2 5-8-5Z\" fill=\"#b9c0c6\" opacity=\".12\" stroke=\"#13171d\" stroke-width=\".62\"/><path d=\"M284 140q8 7 11 13l-2 4-8-8Z M292 157q9 4 14 11l-3 3-8-6Z\" fill=\"#b9c0c6\" opacity=\".12\" stroke=\"#13171d\" stroke-width=\".62\"/><path d=\"M231 168 C228 153 220 121 215 104 C226 97 247 102 268 113 C302 130 323 166 340 206 C315 198 294 194 268 181 Q253 174 231 168Z\" fill=\"none\" stroke=\"#f2f6fa\" stroke-width=\"0.5\" opacity=\"0.47\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"svg":"<path d=\"M357 199 C356 223 361 242 356 266\" fill=\"none\" stroke=\"#252b33\" stroke-width=\"0.62\" opacity=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M432 169 Q440 198 435 224\" fill=\"none\" stroke=\"#252b33\" stroke-width=\"0.62\" opacity=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M478 145 Q492 151 489 171 Q481 195 476 206\" fill=\"none\" stroke=\"#252b33\" stroke-width=\"0.62\" opacity=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M407 187q10-2 17-9q4-1 3 2q-8 7-18 9Z\" fill=\"url(#trim)\" stroke=\"#363b43\" stroke-opacity=\".55\" stroke-width=\".42\"/><path d=\"M472 158q7-2 13-7q3-1 2 2q-6 6-14 7Z\" fill=\"url(#trim)\" stroke=\"#363b43\" stroke-opacity=\".55\" stroke-width=\".42\"/><path d=\"M176 224 C184 207 190 190 221 177 M301 225 C315 217 331 211 346 199\" fill=\"none\" stroke=\"#fcfcff\" stroke-width=\"0.84\" opacity=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M347 224q6-4 9-6l-3 6-5 4Z\" fill=\"#323941\" /><path d=\"M347 224q6-4 9-6l-3 6-5 4Z\" fill=\"none\" stroke=\"#e1e6eb\" stroke-width=\"0.55\" opacity=\"0.54\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M519 131l7-5 3 5-7 5Z\" fill=\"#713039\" stroke=\"#171a1f\" stroke-width=\".55\"/><path d=\"M519 131l7-5 3 5-7 5Z\" fill=\"none\" stroke=\"#e27677\" stroke-width=\"0.53\" opacity=\"0.58\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M166 216 Q171 202 184 193 Q180 207 176 224 Q171 231 166 221Z\" fill=\"url(#lens)\" stroke=\"#232a35\" stroke-width=\".85\"/><path d=\"M242 251 C257 242 278 231 299 228 C294 240 284 251 271 254 Q255 258 242 251Z\" fill=\"url(#lens)\" stroke=\"#212933\" stroke-width=\"1.03\"/><path d=\"M246 251 Q273 240 296 230 Q290 239 278 244 Q258 251 246 251Z\" fill=\"#e1eff8\" opacity=\".82\"/><path d=\"M249 253Q274 253 289 240\" fill=\"none\" stroke=\"#808d99\" stroke-width=\"0.86\" opacity=\"0.73\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M169 224Q174 217 181 198\" fill=\"none\" stroke=\"#c4ced7\" stroke-width=\"0.8\" opacity=\"0.74\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M355 194 Q366 186 373 182 C383 181 394 184 398 191 Q397 195 383 196 L361 198Z\" fill=\"url(#trim)\" stroke=\"#343b43\" stroke-width=\".65\"/><path d=\"M355 194 Q366 186 373 182 C383 181 394 184 398 191 Q397 195 383 196 L361 198Z\" fill=\"none\" stroke=\"#e6ecf1\" stroke-width=\"0.61\" opacity=\"0.35\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M347 220 Q342 224 339 230\" fill=\"none\" stroke=\"#f5f8fa\" stroke-width=\"0.67\" opacity=\"0.39\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"}]},"top":{"defs":"<defs><linearGradient id=\"shell\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"0%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#10151b 66%)\"/><stop offset=\"0.13\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 24%)\"/><stop offset=\"0.26\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"0.46\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 46%)\"/><stop offset=\"0.65\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 16%)\"/><stop offset=\"0.87\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#080a0e 29%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#11151b 68%)\"/></linearGradient><linearGradient id=\"panel\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"0%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#161b22 15%)\"/><stop offset=\"0.22\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 13%)\"/><stop offset=\"0.52\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 40%)\"/><stop offset=\"0.77\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#161b22 36%)\"/></linearGradient><linearGradient id=\"raised\" x1=\"0%\" y1=\"0%\" x2=\"15%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 48%)\"/><stop offset=\"0.25\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 23%)\"/><stop offset=\"0.65\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#181b24 36%)\"/></linearGradient><linearGradient id=\"tinted\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"0%\"><stop offset=\"0\" stop-color=\"#545e68\"/><stop offset=\"0.33\" stop-color=\"#232a31\"/><stop offset=\"0.69\" stop-color=\"#14191f\"/><stop offset=\"1\" stop-color=\"#303943\"/></linearGradient><linearGradient id=\"well\" x1=\"0%\" y1=\"0%\" x2=\"80%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#3f4750\"/><stop offset=\"0.21\" stop-color=\"#161b21\"/><stop offset=\"0.68\" stop-color=\"#252b32\"/><stop offset=\"1\" stop-color=\"#101419\"/></linearGradient><linearGradient id=\"lens\" x1=\"0%\" y1=\"0%\" x2=\"80%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#dbe6ef\"/><stop offset=\"0.32\" stop-color=\"#6d7a84\"/><stop offset=\"0.6\" stop-color=\"#46515b\"/><stop offset=\"1\" stop-color=\"#20262c\"/></linearGradient><linearGradient id=\"seat\" x1=\"0%\" y1=\"0%\" x2=\"45%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#2b323a\"/><stop offset=\"0.56\" stop-color=\"#434c54\"/><stop offset=\"1\" stop-color=\"#272d35\"/></linearGradient><radialGradient id=\"ambient\"><stop stop-color=\"#000\" stop-opacity=\".85\"/><stop offset=\".7\" stop-color=\"#000\" stop-opacity=\".51\"/><stop offset=\"1\" stop-color=\"#000\" stop-opacity=\"0\"/></radialGradient></defs>","transform":"translate(148 0)","layers":[{"svg":"<ellipse cy=\"301\" rx=\"116\" ry=\"240\" fill=\"url(#ambient)\"/><path d=\"M0 77 C-26 77-55 86-75 103 C-91 117-88 151-85 177 L-82 221 C-87 278-86 341-84 380 L-87 425 C-92 467-86 485-74 497 C-61 514-31 523 0 523 C31 523 61 514 74 497 C86 485 92 467 87 425 L84 380 C86 341 87 278 82 221 L85 177 C88 151 91 117 75 103 C55 86 26 77 0 77Z\" fill=\"url(#shell)\" stroke=\"#656e77\" stroke-width=\".85\"/><path d=\"M-70 189 Q0 148 70 189 L65 317 C64 365 61 431 49 472 C43 488 20 494 0 494 C-20 494-43 488-49 472 C-61 431-64 365-65 317Z\" fill=\"#15191f\" stroke=\"#12171c\" stroke-width=\"1.8\"/><clipPath id=\"cabin\"><path d=\"M-70 189 Q0 148 70 189 L65 317 C64 365 61 431 49 472 C43 488 20 494 0 494 C-20 494-43 488-49 472 C-61 431-64 365-65 317Z\"/></clipPath><g clip-path=\"url(#cabin)\"><path d=\"M-68 188 Q0 163 68 188 L59 374 L53 471 Q0 496-53 471 L-59 374Z\" fill=\"#11161b\" /><path d=\"M-68 216 Q-9 222 68 216 L67 232 L-66 232Z\" fill=\"#45424a\" /><rect x=\"-12\" y=\"224\" width=\"25\" height=\"12\" rx=\"1.5\" fill=\"#65737c\"/><rect x=\"-9\" y=\"226\" width=\"19\" height=\"7\" rx=\"1\" fill=\"#889fae\"/><circle cx=\"-34\" cy=\"232\" r=\"13\" fill=\"none\" stroke=\"#111519\" stroke-width=\"4\"/><path d=\"M-46 232h24m-12 0v9\" stroke=\"#454e56\" stroke-width=\"2\"/><rect x=\"-7\" y=\"247\" width=\"14\" height=\"83\" rx=\"4\" fill=\"#3c444b\"/><circle cy=\"263\" r=\"4\" fill=\"#171c22\"/><circle cy=\"274\" r=\"4\" fill=\"#171c22\"/><g transform=\"translate(-32 0)\"><path d=\"M-16 229 Q-9 225 9 225 Q18 226 19 244 L18 267 Q18 274 13 277 L-15 277 Q-21 273-20 260 L-20 244Z\" fill=\"url(#seat)\" stroke=\"#13181d\" stroke-width=\"1.5\"/><path d=\"M-12 234 Q0 229 12 233 L13 255 Q9 265 13 270 L-13 270 Q-10 264-13 255Z\" fill=\"#3b454e\" /><path d=\"M-14 239Q-11 252-14 261 M14 239Q11 254 14 261\" fill=\"none\" stroke=\"#72808a\" stroke-width=\"0.8\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><rect x=\"-10\" y=\"221\" width=\"20\" height=\"14\" rx=\"4\" fill=\"#424c55\" stroke=\"#181d22\"/></g><g transform=\"scale(-1 1)\"><g transform=\"translate(-32 0)\"><path d=\"M-16 229 Q-9 225 9 225 Q18 226 19 244 L18 267 Q18 274 13 277 L-15 277 Q-21 273-20 260 L-20 244Z\" fill=\"url(#seat)\" stroke=\"#13181d\" stroke-width=\"1.5\"/><path d=\"M-12 234 Q0 229 12 233 L13 255 Q9 265 13 270 L-13 270 Q-10 264-13 255Z\" fill=\"#3b454e\" /><path d=\"M-14 239Q-11 252-14 261 M14 239Q11 254 14 261\" fill=\"none\" stroke=\"#72808a\" stroke-width=\"0.8\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><rect x=\"-10\" y=\"221\" width=\"20\" height=\"14\" rx=\"4\" fill=\"#424c55\" stroke=\"#181d22\"/></g></g><path d=\"M-52 339Q-43 320-32 320h64q11 0 20 19l-4 42q-3 9-14 9h-68q-11 0-14-9Z\" fill=\"url(#seat)\" stroke=\"#151b21\" stroke-width=\"2\"/><path d=\"M-17 326v53 M17 326v53 M-49 351Q0 360 49 351\" fill=\"none\" stroke=\"#222a32\" stroke-width=\"2\" opacity=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-18 352l-2 4m40-4 2 4\" stroke=\"#984a52\" stroke-width=\"2\"/><path d=\"M-70 189 Q0 148 70 189 L65 317 C64 365 61 431 49 472 C43 488 20 494 0 494 C-20 494-43 488-49 472 C-61 431-64 365-65 317Z\" fill=\"url(#tinted)\" opacity=\".68\"/><path d=\"M-80 184 Q-44 169 19 159 Q-2 285-37 481 L-67 471Z\" fill=\"#c4d2e0\" opacity=\".10\"/></g><path d=\"M-70 189 Q0 148 70 189 L65 317 C64 365 61 431 49 472 C43 488 20 494 0 494 C-20 494-43 488-49 472 C-61 431-64 365-65 317Z\" fill=\"none\" stroke=\"#dce4e9\" stroke-width=\"0.75\" opacity=\"0.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-64 230 Q0 226 64 230\" fill=\"none\" stroke=\"#a3aeb7\" stroke-width=\"0.7\" opacity=\"0.42\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-79 229 Q-91 225-102 240 L-102 244 Q-93 242-82 239Z\" fill=\"url(#raised)\" stroke=\"#29313a\" stroke-width=\"1\"/><path d=\"M-46 93 Q-65 99-74 113 Q-80 124-76 132 Q-71 134-64 120 Q-56 105-46 93Z\" fill=\"url(#lens)\" stroke=\"#272e34\" stroke-width=\".92\"/><path d=\"M-46 93 Q-65 99-74 113 Q-80 124-76 132 Q-71 134-64 120 Q-56 105-46 93Z\" fill=\"none\" stroke=\"#d1dce4\" stroke-width=\"0.75\" opacity=\"0.51\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-83 481 Q-80 491-72 499 L-70 497 Q-76 491-82 479Z\" fill=\"#902d37\" /><path d=\"M-83 481 Q-80 491-72 499 L-70 497 Q-76 491-82 479Z\" fill=\"none\" stroke=\"#db6a6d\" stroke-width=\"0.88\" opacity=\"0.61\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-78 199 Q-80 291-77 362 Q-78 422-70 480 Q-66 485-64 487\" fill=\"none\" stroke=\"#e1e9ee\" stroke-width=\"0.95\" opacity=\"0.63\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-81 271 L-70 279 M-81 331 L-65 340 M-82 398 L-60 401\" fill=\"none\" stroke=\"#20252a\" stroke-width=\"0.6\" opacity=\"0.48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-75 300l1 12m0 51 1 11\" fill=\"none\" stroke=\"#2f3840\" stroke-width=\"2.45\" opacity=\"0.68\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-75 300l1 12m0 51 1 11\" fill=\"none\" stroke=\"#dbe5ed\" stroke-width=\"0.8\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><g transform=\"scale(-1 1)\"><path d=\"M-79 229 Q-91 225-102 240 L-102 244 Q-93 242-82 239Z\" fill=\"url(#raised)\" stroke=\"#29313a\" stroke-width=\"1\"/><path d=\"M-46 93 Q-65 99-74 113 Q-80 124-76 132 Q-71 134-64 120 Q-56 105-46 93Z\" fill=\"url(#lens)\" stroke=\"#272e34\" stroke-width=\".92\"/><path d=\"M-46 93 Q-65 99-74 113 Q-80 124-76 132 Q-71 134-64 120 Q-56 105-46 93Z\" fill=\"none\" stroke=\"#d1dce4\" stroke-width=\"0.75\" opacity=\"0.51\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-83 481 Q-80 491-72 499 L-70 497 Q-76 491-82 479Z\" fill=\"#902d37\" /><path d=\"M-83 481 Q-80 491-72 499 L-70 497 Q-76 491-82 479Z\" fill=\"none\" stroke=\"#db6a6d\" stroke-width=\"0.88\" opacity=\"0.61\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-78 199 Q-80 291-77 362 Q-78 422-70 480 Q-66 485-64 487\" fill=\"none\" stroke=\"#e1e9ee\" stroke-width=\"0.95\" opacity=\"0.63\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-81 271 L-70 279 M-81 331 L-65 340 M-82 398 L-60 401\" fill=\"none\" stroke=\"#20252a\" stroke-width=\"0.6\" opacity=\"0.48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-75 300l1 12m0 51 1 11\" fill=\"none\" stroke=\"#2f3840\" stroke-width=\"2.45\" opacity=\"0.68\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-75 300l1 12m0 51 1 11\" fill=\"none\" stroke=\"#dbe5ed\" stroke-width=\"0.8\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></g>"},{"cls":"c-f","svg":"<path d=\"M0 83 C-15 83-31 86-44 91 C-52 103-64 132-69 161 L-70 190 Q0 148 70 190 L69 161 C64 132 52 103 44 91 C31 86 15 83 0 83Z\" fill=\"url(#panel)\" stroke=\"#515b64\" stroke-width=\".48\"/><path d=\"M0 83 C-15 83-31 86-44 91 C-52 103-64 132-69 161 L-70 190 Q0 148 70 190 L69 161 C64 132 52 103 44 91 C31 86 15 83 0 83Z\" fill=\"none\" stroke=\"#f1f5f8\" stroke-width=\"0.75\" opacity=\"0.54\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"cls":"o-f","svg":"<path d=\"M0 87 Q-24 86-43 95 Q-63 116-67 160 Q-35 149 0 149 Q35 149 67 160 Q63 116 43 95 Q24 86 0 87Z\" fill=\"#20252b\" stroke=\"#afb7be\" stroke-width=\"1\"/><path d=\"M0 96 C-24 96-37 100-42 110 Q-53 123-55 148 Q0 135 55 148 Q53 123 42 110 C37 100 24 96 0 96Z\" fill=\"url(#well)\" stroke=\"#53616b\" stroke-width=\"1.2\"/><path d=\"M-33 117Q0 104 33 117\" fill=\"none\" stroke=\"#727c84\" stroke-width=\"1\" opacity=\"0.61\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-70 190 Q-68 153-54 128 Q-50 120-41 119 Q0 115 41 119 Q50 120 54 128 Q68 153 70 190 Q0 176-70 190Z\" fill=\"url(#raised)\" stroke=\"#727980\" stroke-width=\".8\"/><path d=\"M-54 132 Q0 120 54 132\" fill=\"none\" stroke=\"#f7fbff\" stroke-width=\"1.05\" opacity=\"0.56\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"cls":"c-t","svg":"<path d=\"M-68 486 Q-51 512 0 516 Q51 512 68 486\" fill=\"none\" stroke=\"#333b45\" stroke-width=\"0.68\" opacity=\"0.47\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"cls":"o-t","svg":"<path d=\"M-67 478 Q-58 481-46 485 C-30 494 30 494 46 485 Q58 481 67 478 Q67 498 45 510 Q0 526-45 510 Q-67 498-67 478Z\" fill=\"#13191f\" stroke=\"#a6adb5\" stroke-width=\"1.1\"/><path d=\"M-53 490 Q0 508 53 490 Q50 504 33 508 Q0 519-33 508 Q-50 504-53 490Z\" fill=\"url(#well)\" stroke=\"#4a535d\" stroke-width=\"1\"/><path d=\"M-58 481 Q-44 476 0 475 Q44 476 58 481 L53 493 Q29 502 0 501 Q-29 502-53 493Z\" fill=\"url(#raised)\" stroke=\"#808990\" stroke-width=\"1\"/>"}]}},"model_y":{"threeQuarter":{"defs":"<defs><linearGradient id=\"body\" x1=\"35%\" y1=\"0%\" x2=\"65%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 56%)\"/><stop offset=\"0.38\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 20%)\"/><stop offset=\"0.66\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 40%)\"/></linearGradient><linearGradient id=\"hood\" x1=\"75%\" y1=\"0%\" x2=\"24%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 17%)\"/><stop offset=\"0.36\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 31%)\"/><stop offset=\"0.74\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 20%)\"/><stop offset=\"1\" stop-color=\"var(--paint, #e5e7ea)\"/></linearGradient><linearGradient id=\"side\" x1=\"15%\" y1=\"4%\" x2=\"67%\" y2=\"97%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 42%)\"/><stop offset=\"0.32\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 19%)\"/><stop offset=\"0.52\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"0.74\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 29%)\"/><stop offset=\"0.91\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 53%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 23%)\"/></linearGradient><linearGradient id=\"nose\" x1=\"30%\" y1=\"0%\" x2=\"17%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 38%)\"/><stop offset=\"0.26\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 19%)\"/><stop offset=\"0.55\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"0.79\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 41%)\"/><stop offset=\"0.88\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 49%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 13%)\"/></linearGradient><linearGradient id=\"sill\" x1=\"0%\" y1=\"100%\" x2=\"52%\" y2=\"0%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 63%)\"/><stop offset=\"0.4\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 38%)\"/><stop offset=\"0.67\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 23%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 38%)\"/></linearGradient><linearGradient id=\"trim\" x1=\"35%\" y1=\"0%\" x2=\"65%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 62%)\"/><stop offset=\"0.54\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 17%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#0d1016 33%)\"/></linearGradient><linearGradient id=\"glass\" x1=\"18%\" y1=\"4%\" x2=\"55%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#9ca7b4\"/><stop offset=\"0.12\" stop-color=\"#5d6672\"/><stop offset=\"0.34\" stop-color=\"#253039\"/><stop offset=\"0.65\" stop-color=\"#14191f\"/><stop offset=\"1\" stop-color=\"#222831\"/></linearGradient><linearGradient id=\"glassSide\" x1=\"30%\" y1=\"0%\" x2=\"65%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#66737f\"/><stop offset=\"0.29\" stop-color=\"#3f4a54\"/><stop offset=\"0.74\" stop-color=\"#22292e\"/><stop offset=\"1\" stop-color=\"#4b535b\"/></linearGradient><linearGradient id=\"lens\" x1=\"12%\" y1=\"0%\" x2=\"75%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#adb8c2\"/><stop offset=\"0.31\" stop-color=\"#56636f\"/><stop offset=\"0.54\" stop-color=\"#161b21\"/><stop offset=\"0.78\" stop-color=\"#323c46\"/><stop offset=\"1\" stop-color=\"#10151b\"/></linearGradient><linearGradient id=\"tyre\" x1=\"0%\" y1=\"12%\" x2=\"90%\" y2=\"88%\"><stop offset=\"0\" stop-color=\"#24292e\"/><stop offset=\"0.36\" stop-color=\"#101316\"/><stop offset=\"0.74\" stop-color=\"#0b0d0f\"/><stop offset=\"1\" stop-color=\"#33373b\"/></linearGradient><linearGradient id=\"metal\" x1=\"16%\" y1=\"0%\" x2=\"74%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#e1e4e6\"/><stop offset=\"0.25\" stop-color=\"#9ca4ab\"/><stop offset=\"0.56\" stop-color=\"#5e6770\"/><stop offset=\"0.8\" stop-color=\"#b8bec2\"/><stop offset=\"1\" stop-color=\"#626970\"/></linearGradient><radialGradient id=\"shadow\"><stop stop-color=\"#000\" stop-opacity=\".85\"/><stop offset=\".58\" stop-color=\"#000\" stop-opacity=\".48\"/><stop offset=\"1\" stop-color=\"#000\" stop-opacity=\"0\"/></radialGradient></defs>","layers":[{"svg":"<ellipse cx=\"339\" cy=\"248\" rx=\"211\" ry=\"43\" fill=\"url(#shadow)\" transform=\"rotate(-13 339 248)\"/><ellipse cx=\"303\" cy=\"281\" rx=\"143\" ry=\"34\" fill=\"url(#shadow)\"/><g transform=\"translate(322 272) skewX(-13) scale(20.8 34)\"><ellipse cx=\"-0.28\" rx=\"1.08\" ry=\"1.01\" fill=\"#121416\"/><circle r=\"1\" fill=\"url(#tyre)\" stroke=\"#12151a\" stroke-width=\".025\"/><circle r=\".914\" fill=\"none\" stroke=\"#636971\" stroke-width=\".014\" opacity=\".58\"/><circle r=\".82\" fill=\"#393e45\" stroke=\"#81888d\" stroke-width=\".027\"/><circle r=\".72\" fill=\"#1e252a\"/><circle r=\".54\" fill=\"none\" stroke=\"#9ba0a2\" stroke-width=\".065\" opacity=\".48\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(0)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(51.42857142857143)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(102.85714285714286)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(154.28571428571428)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(205.71428571428572)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(257.14285714285717)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(308.57142857142856)\" stroke=\"#14181d\" stroke-width=\".023\"/><circle r=\".237\" fill=\"url(#metal)\" stroke=\"#363c42\" stroke-width=\".04\"/><circle r=\".095\" fill=\"#30363b\"/><path d=\"M-.06-.01H.06M0-.055V.06\" stroke=\"#9da7af\" stroke-width=\".016\"/></g><g transform=\"translate(494 205) skewX(-13) scale(17.7 28)\"><ellipse cx=\"-0.28\" rx=\"1.08\" ry=\"1.01\" fill=\"#121416\"/><circle r=\"1\" fill=\"url(#tyre)\" stroke=\"#12151a\" stroke-width=\".025\"/><circle r=\".914\" fill=\"none\" stroke=\"#636971\" stroke-width=\".014\" opacity=\".58\"/><circle r=\".82\" fill=\"#393e45\" stroke=\"#81888d\" stroke-width=\".027\"/><circle r=\".72\" fill=\"#1e252a\"/><circle r=\".54\" fill=\"none\" stroke=\"#9ba0a2\" stroke-width=\".065\" opacity=\".48\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(0)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(51.42857142857143)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(102.85714285714286)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(154.28571428571428)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(205.71428571428572)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(257.14285714285717)\" stroke=\"#14181d\" stroke-width=\".023\"/><path d=\"M-.17 .09Q-.36-.28-.27-.72L-.09-.83Q-.04-.54 .16-.16L.11 .04Z\" fill=\"url(#metal)\" transform=\"rotate(308.57142857142856)\" stroke=\"#14181d\" stroke-width=\".023\"/><circle r=\".237\" fill=\"url(#metal)\" stroke=\"#363c42\" stroke-width=\".04\"/><circle r=\".095\" fill=\"#30363b\"/><path d=\"M-.06-.01H.06M0-.055V.06\" stroke=\"#9da7af\" stroke-width=\".016\"/></g><path d=\"M241 157 Q242 149 247 145 Q251 145 251 150 L246 154Z\" fill=\"url(#trim)\" stroke=\"#50555b\" stroke-width=\".6\"/>"},{"cls":"o-t","svg":"<path d=\"M387 102 C401 81 414 57 431 31 C440 18 452 13 466 15 Q500 16 524 37 L531 44 Q516 54 508 77 L496 113 Q458 105 425 105Z\" fill=\"url(#trim)\" stroke=\"#30353c\" stroke-width=\"1\"/><path d=\"M398 99 C413 75 423 53 439 35 C459 21 492 27 516 43 Q510 50 501 71 L486 106Z\" fill=\"url(#glassSide)\" stroke=\"#23292e\" stroke-width=\"1.1\"/><path d=\"M408 93 Q425 63 440 45 C458 33 486 34 508 47 Q501 57 490 82 L483 102Z\" fill=\"#181e24\" stroke=\"#697178\" stroke-opacity=\".68\" stroke-width=\".73\"/><path d=\"M419 92 Q450 81 484 97\" fill=\"none\" stroke=\"#363f47\" stroke-width=\"1.15\" opacity=\"0.81\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M488 106 L514 59\" fill=\"none\" stroke=\"#14191f\" stroke-width=\"2.4\" opacity=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M488 106 L514 59\" fill=\"none\" stroke=\"#acb1b8\" stroke-width=\"0.78\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"svg":"<path d=\"M162 266 C155 255 156 234 163 217 C171 198 210 184 234 168 C254 143 277 119 321 103 C361 88 401 93 445 97 C483 101 510 109 518 131 C525 151 525 173 516 189 C514 175 504 168 493 174 C478 181 472 195 465 216 L345 273 C347 252 340 234 326 236 C308 238 294 257 289 295 Q279 301 260 300 C223 300 182 285 164 273Z\" fill=\"url(#body)\" stroke=\"#292e34\" stroke-width=\".58\"/><path d=\"M294 243 C319 223 345 210 358 195 C418 186 482 146 502 128 Q510 121 510 117 C522 126 528 164 516 189 C514 175 504 168 493 174 C478 181 472 195 465 216 L345 273 C347 252 340 234 326 236 Q306 241 294 257Z\" fill=\"url(#side)\" /><path d=\"M346 261 C380 245 428 224 468 206 L465 216 L345 273Z\" fill=\"url(#sill)\" /><path d=\"M356 230 C395 217 437 194 475 178 Q446 209 355 243Z\" fill=\"#f2f5fa\" opacity=\".14\"/><path d=\"M162 218 C176 197 212 183 234 169 C269 187 299 195 339 195 Q359 189 364 186 C344 210 313 213 298 224 C264 250 232 253 218 247 C194 240 172 230 162 218Z\" fill=\"url(#hood)\" /><path d=\"M162 217 C165 230 187 242 217 248 Q249 259 277 242 Q298 229 309 219 C299 234 292 256 290 276 L289 295 Q281 302 259 299 C221 299 181 285 164 273 C156 267 154 253 157 239Z\" fill=\"url(#nose)\" /><path d=\"M165 241 C188 259 245 269 281 253\" fill=\"none\" stroke=\"#f7fbff\" stroke-width=\"0.74\" opacity=\"0.44\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M165 256 C183 269 208 274 232 281 L243 290 Q239 294 225 289 C202 283 175 276 164 269 Q160 263 165 256Z\" fill=\"#14191f\" /><path d=\"M165 256 C183 269 208 274 232 281 L243 290 Q239 294 225 289 C202 283 175 276 164 269 Q160 263 165 256Z\" fill=\"none\" stroke=\"#d4dae0\" stroke-width=\"0.63\" opacity=\"0.49\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M244 279 Q260 281 279 277 L277 286 Q272 292 254 292 L241 290 Q263 287 270 283 Q252 284 244 279Z\" fill=\"#333a42\" /><path d=\"M170 274Q230 304 280 293\" fill=\"none\" stroke=\"#eee\" stroke-width=\"0.7\" opacity=\"0.31\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M232 168 C254 139 286 114 322 103 C355 90 389 91 434 97 C454 99 476 101 495 108 Q444 107 411 126 C376 145 357 172 339 197 Q281 193 232 168Z\" fill=\"url(#glass)\" stroke=\"#161b20\" stroke-width=\"1\"/><path d=\"M242 162 C267 133 314 105 352 97 Q403 91 448 102 Q399 102 371 124 C342 145 328 166 313 190 Q278 182 242 162Z\" fill=\"#f7fbff\" opacity=\".095\"/><path d=\"M242 173 Q289 191 333 193 L343 186 Q294 182 250 167Z\" fill=\"#1b2025\" opacity=\".77\"/><path d=\"M246 173Q276 187 306 190 M303 191Q319 193 332 193\" fill=\"none\" stroke=\"#0d1116\" stroke-width=\"0.78\" opacity=\"0.82\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M232 168 C254 139 286 114 322 103 C355 90 389 91 434 97 C454 99 476 101 495 108 Q444 107 411 126 C376 145 357 172 339 197 Q281 193 232 168Z\" fill=\"none\" stroke=\"#ced4db\" stroke-width=\"0.65\" opacity=\"0.42\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M352 190 C376 157 390 137 419 124 Q452 113 486 115 C476 135 464 147 445 155 C416 169 377 186 352 190Z\" fill=\"url(#glassSide)\" stroke=\"#24292f\" stroke-width=\".7\"/><path d=\"M416 125 L424 122 C427 135 430 148 433 161 L426 165 Q423 141 416 125Z M463 116 L465 116 Q467 125 472 134 L470 137 Q465 131 463 116Z\" fill=\"#161b20\" opacity=\".84\"/><path d=\"M233 169 C269 188 303 196 338 197 C359 171 378 146 408 128 Q454 105 494 108\" fill=\"none\" stroke=\"#eef4fc\" stroke-width=\"1.05\" opacity=\"0.69\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M352 190 C376 157 390 137 419 124 Q452 113 486 115 C476 135 464 147 445 155 C416 169 377 186 352 190Z\" fill=\"none\" stroke=\"#e0e9f1\" stroke-width=\"0.65\" opacity=\"0.42\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"cls":"o-f","svg":"<path d=\"M178 221 C188 204 208 186 230 174 Q259 183 294 194 Q320 201 337 204 C310 222 290 235 264 244 C232 252 203 249 182 236 Q174 230 178 221Z\" fill=\"url(#trim)\" stroke=\"#383d44\" stroke-width=\".58\"/><path d=\"M178 221 C188 204 208 186 230 174 Q259 183 294 194 Q320 201 337 204 C310 222 290 235 264 244 C232 252 203 249 182 236 Q174 230 178 221Z\" fill=\"#343940\" transform=\"translate(6 7) scale(.978 .969)\"/><path d=\"M224 174 Q243 178 277 188 Q302 188 333 203 Q318 215 285 210 Q254 201 213 199Z\" fill=\"#22272e\" stroke=\"#171b20\" stroke-width=\"1\"/><path d=\"M184 222 C194 209 211 202 225 200 Q249 200 276 219 C276 230 253 242 230 244 C213 244 192 237 184 230Z\" fill=\"#15191e\" stroke=\"#7a8188\" stroke-opacity=\".65\" stroke-width=\"1.16\"/><path d=\"M191 223 C201 211 216 206 225 206 Q243 205 266 220 Q259 232 229 239 C214 239 199 234 191 229Z\" fill=\"url(#glassSide)\" /><path d=\"M199 227 Q213 215 226 217 Q243 219 255 226 C250 232 240 237 228 237 Q209 236 199 231Z\" fill=\"#30363c\" stroke=\"#161b20\" stroke-width=\".72\"/><path d=\"M184 222 C194 209 211 202 225 200 Q249 200 276 219 C276 230 253 242 230 244 C213 244 192 237 184 230Z\" fill=\"none\" stroke=\"#767d82\" stroke-width=\"0.65\" opacity=\"0.61\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"293\" cy=\"210\" r=\"1.5\" fill=\"#709bb3\" stroke=\"#1b2127\" stroke-width=\".5\"/><path d=\"M308 197 L296 161\" fill=\"none\" stroke=\"#101419\" stroke-width=\"2.8\" opacity=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M308 197 L296 161\" fill=\"none\" stroke=\"#788087\" stroke-width=\"1.05\" opacity=\"0.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M228 171 C218 151 206 132 189 112 Q196 105 209 110 C245 116 278 133 304 158 Q319 174 331 204 Q279 199 258 188 Q239 179 228 171Z\" fill=\"url(#side)\" stroke=\"#26292f\" stroke-width=\"1\"/><path d=\"M231 165 C217 143 207 129 196 114 Q202 111 210 115 Q246 122 271 143 C292 159 307 178 321 195 Q280 187 254 177Z\" fill=\"url(#glassSide)\" stroke=\"#1d2228\" stroke-width=\".9\"/><path d=\"M229 157 Q254 160 275 171 Q298 184 310 188 Q300 168 279 156 Q253 145 225 143Z\" fill=\"#1b2025\" stroke=\"#7a8084\" stroke-opacity=\".54\" stroke-width=\".73\"/><path d=\"M202 116 Q227 119 243 131 L245 135 Q221 127 207 126Z\" fill=\"#b9c0c6\" opacity=\".12\" stroke=\"#13171d\" stroke-width=\".62\"/><path d=\"M246 134 Q268 142 288 160 L290 164 Q266 151 246 141Z\" fill=\"#b9c0c6\" opacity=\".12\" stroke=\"#13171d\" stroke-width=\".62\"/><path d=\"M240 169 Q274 178 309 190 L305 194 Q267 186 247 177Z\" fill=\"#b9c0c6\" opacity=\".12\" stroke=\"#13171d\" stroke-width=\".62\"/><path d=\"M228 171 C218 151 206 132 189 112 Q196 105 209 110 C245 116 278 133 304 158 Q319 174 331 204 Q279 199 258 188 Q239 179 228 171Z\" fill=\"none\" stroke=\"#f2f6fa\" stroke-width=\"0.5\" opacity=\"0.47\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"svg":"<path d=\"M353 198 Q350 219 354 262\" fill=\"none\" stroke=\"#252b33\" stroke-width=\"0.62\" opacity=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M427 165 Q434 189 425 233\" fill=\"none\" stroke=\"#252b33\" stroke-width=\"0.62\" opacity=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M474 142 Q488 152 483 174 Q470 199 465 216\" fill=\"none\" stroke=\"#252b33\" stroke-width=\"0.62\" opacity=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M399 185q10-3 16-8q3-1 3 2q-7 6-17 8Z\" fill=\"url(#trim)\" stroke=\"#363b43\" stroke-opacity=\".55\" stroke-width=\".42\"/><path d=\"M462 158q9-4 14-8q3-1 2 2q-5 6-14 8Z\" fill=\"url(#trim)\" stroke=\"#363b43\" stroke-opacity=\".55\" stroke-width=\".42\"/><path d=\"M172 222 C180 214 187 200 215 184 M295 225 C316 216 329 209 342 199\" fill=\"none\" stroke=\"#fcfcff\" stroke-width=\"0.84\" opacity=\"0.55\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M346 222q6-4 8-7l-2 6-5 4Z\" fill=\"#323941\" /><path d=\"M346 222q6-4 8-7l-2 6-5 4Z\" fill=\"none\" stroke=\"#e1e6eb\" stroke-width=\"0.55\" opacity=\"0.54\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M512 135l7-5 4 5-8 5Z\" fill=\"#713039\" stroke=\"#171a1f\" stroke-width=\".55\"/><path d=\"M512 135l7-5 4 5-8 5Z\" fill=\"none\" stroke=\"#e27677\" stroke-width=\"0.53\" opacity=\"0.58\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M161 220 Q169 201 183 195 Q176 214 169 227Z\" fill=\"url(#lens)\" stroke=\"#232a35\" stroke-width=\".85\"/><path d=\"M242 251 C258 243 277 232 297 226 Q289 245 277 250 Q259 257 242 251Z\" fill=\"url(#lens)\" stroke=\"#212933\" stroke-width=\"1.03\"/><path d=\"M245 250 Q264 243 293 229 Q288 238 276 243 Q257 249 245 250Z\" fill=\"#e1eff8\" opacity=\".82\"/><path d=\"M249 252Q272 252 288 239\" fill=\"none\" stroke=\"#808d99\" stroke-width=\"0.86\" opacity=\"0.73\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M165 221Q172 216 179 199\" fill=\"none\" stroke=\"#c4ced7\" stroke-width=\"0.8\" opacity=\"0.74\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M350 194 Q359 188 368 182 C376 181 386 184 390 190 Q388 194 379 195 L355 199Z\" fill=\"url(#trim)\" stroke=\"#343b43\" stroke-width=\".65\"/><path d=\"M350 194 Q359 188 368 182 C376 181 386 184 390 190 Q388 194 379 195 L355 199Z\" fill=\"none\" stroke=\"#e6ecf1\" stroke-width=\"0.61\" opacity=\"0.35\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M343 220 Q337 225 332 229\" fill=\"none\" stroke=\"#f5f8fa\" stroke-width=\"0.67\" opacity=\"0.39\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"}]},"top":{"defs":"<defs><linearGradient id=\"shell\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"0%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#10151b 66%)\"/><stop offset=\"0.13\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 24%)\"/><stop offset=\"0.26\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"0.46\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 46%)\"/><stop offset=\"0.65\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 16%)\"/><stop offset=\"0.87\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#080a0e 29%)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#11151b 68%)\"/></linearGradient><linearGradient id=\"panel\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"0%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#161b22 15%)\"/><stop offset=\"0.22\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 13%)\"/><stop offset=\"0.52\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 40%)\"/><stop offset=\"0.77\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#161b22 36%)\"/></linearGradient><linearGradient id=\"raised\" x1=\"0%\" y1=\"0%\" x2=\"15%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 48%)\"/><stop offset=\"0.25\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),white 23%)\"/><stop offset=\"0.65\" stop-color=\"var(--paint, #e5e7ea)\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb,var(--paint, #e5e7ea),#181b24 36%)\"/></linearGradient><linearGradient id=\"tinted\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"0%\"><stop offset=\"0\" stop-color=\"#545e68\"/><stop offset=\"0.33\" stop-color=\"#232a31\"/><stop offset=\"0.69\" stop-color=\"#14191f\"/><stop offset=\"1\" stop-color=\"#303943\"/></linearGradient><linearGradient id=\"well\" x1=\"0%\" y1=\"0%\" x2=\"80%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#3f4750\"/><stop offset=\"0.21\" stop-color=\"#161b21\"/><stop offset=\"0.68\" stop-color=\"#252b32\"/><stop offset=\"1\" stop-color=\"#101419\"/></linearGradient><linearGradient id=\"lens\" x1=\"0%\" y1=\"0%\" x2=\"80%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#dbe6ef\"/><stop offset=\"0.32\" stop-color=\"#6d7a84\"/><stop offset=\"0.6\" stop-color=\"#46515b\"/><stop offset=\"1\" stop-color=\"#20262c\"/></linearGradient><linearGradient id=\"seat\" x1=\"0%\" y1=\"0%\" x2=\"45%\" y2=\"100%\"><stop offset=\"0\" stop-color=\"#2b323a\"/><stop offset=\"0.56\" stop-color=\"#434c54\"/><stop offset=\"1\" stop-color=\"#272d35\"/></linearGradient><radialGradient id=\"ambient\"><stop stop-color=\"#000\" stop-opacity=\".85\"/><stop offset=\".7\" stop-color=\"#000\" stop-opacity=\".51\"/><stop offset=\"1\" stop-color=\"#000\" stop-opacity=\"0\"/></radialGradient></defs>","transform":"translate(138 0)","layers":[{"svg":"<ellipse cy=\"301\" rx=\"116\" ry=\"240\" fill=\"url(#ambient)\"/><path d=\"M0 67 C-30 67-56 76-78 93 Q-91 105-90 152 Q-85 189-82 216 C-86 277-84 337-87 378 Q-89 419-86 451 C-84 486-73 498-59 506 C-45 514-23 518 0 518 C23 518 45 514 59 506 C73 498 84 486 86 451 Q89 419 87 378 C84 337 86 277 82 216 Q85 189 90 152 Q91 105 78 93 C56 76 30 67 0 67Z\" fill=\"url(#shell)\" stroke=\"#656e77\" stroke-width=\".85\"/><path d=\"M-70 178 Q0 144 70 178 Q61 282 60 372 C59 415 55 459 49 481 C46 497 25 504 0 504 C-25 504-46 497-49 481 C-55 459-59 415-60 372 Q-61 282-70 178Z\" fill=\"#15191f\" stroke=\"#12171c\" stroke-width=\"1.8\"/><clipPath id=\"cabin\"><path d=\"M-70 178 Q0 144 70 178 Q61 282 60 372 C59 415 55 459 49 481 C46 497 25 504 0 504 C-25 504-46 497-49 481 C-55 459-59 415-60 372 Q-61 282-70 178Z\"/></clipPath><g clip-path=\"url(#cabin)\"><path d=\"M-68 188 Q0 163 68 188 L59 374 L53 471 Q0 496-53 471 L-59 374Z\" fill=\"#11161b\" /><path d=\"M-68 216 Q-9 222 68 216 L67 232 L-66 232Z\" fill=\"#45424a\" /><rect x=\"-12\" y=\"224\" width=\"25\" height=\"12\" rx=\"1.5\" fill=\"#65737c\"/><rect x=\"-9\" y=\"226\" width=\"19\" height=\"7\" rx=\"1\" fill=\"#889fae\"/><circle cx=\"-34\" cy=\"232\" r=\"13\" fill=\"none\" stroke=\"#111519\" stroke-width=\"4\"/><path d=\"M-46 232h24m-12 0v9\" stroke=\"#454e56\" stroke-width=\"2\"/><rect x=\"-7\" y=\"247\" width=\"14\" height=\"83\" rx=\"4\" fill=\"#3c444b\"/><circle cy=\"263\" r=\"4\" fill=\"#171c22\"/><circle cy=\"274\" r=\"4\" fill=\"#171c22\"/><g transform=\"translate(-32 0)\"><path d=\"M-16 229 Q-9 225 9 225 Q18 226 19 244 L18 267 Q18 274 13 277 L-15 277 Q-21 273-20 260 L-20 244Z\" fill=\"url(#seat)\" stroke=\"#13181d\" stroke-width=\"1.5\"/><path d=\"M-12 234 Q0 229 12 233 L13 255 Q9 265 13 270 L-13 270 Q-10 264-13 255Z\" fill=\"#3b454e\" /><path d=\"M-14 239Q-11 252-14 261 M14 239Q11 254 14 261\" fill=\"none\" stroke=\"#72808a\" stroke-width=\"0.8\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><rect x=\"-10\" y=\"221\" width=\"20\" height=\"14\" rx=\"4\" fill=\"#424c55\" stroke=\"#181d22\"/></g><g transform=\"scale(-1 1)\"><g transform=\"translate(-32 0)\"><path d=\"M-16 229 Q-9 225 9 225 Q18 226 19 244 L18 267 Q18 274 13 277 L-15 277 Q-21 273-20 260 L-20 244Z\" fill=\"url(#seat)\" stroke=\"#13181d\" stroke-width=\"1.5\"/><path d=\"M-12 234 Q0 229 12 233 L13 255 Q9 265 13 270 L-13 270 Q-10 264-13 255Z\" fill=\"#3b454e\" /><path d=\"M-14 239Q-11 252-14 261 M14 239Q11 254 14 261\" fill=\"none\" stroke=\"#72808a\" stroke-width=\"0.8\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><rect x=\"-10\" y=\"221\" width=\"20\" height=\"14\" rx=\"4\" fill=\"#424c55\" stroke=\"#181d22\"/></g></g><path d=\"M-52 339Q-43 320-32 320h64q11 0 20 19l-4 42q-3 9-14 9h-68q-11 0-14-9Z\" fill=\"url(#seat)\" stroke=\"#151b21\" stroke-width=\"2\"/><path d=\"M-17 326v53 M17 326v53 M-49 351Q0 360 49 351\" fill=\"none\" stroke=\"#222a32\" stroke-width=\"2\" opacity=\"1\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-18 352l-2 4m40-4 2 4\" stroke=\"#984a52\" stroke-width=\"2\"/><path d=\"M-70 178 Q0 144 70 178 Q61 282 60 372 C59 415 55 459 49 481 C46 497 25 504 0 504 C-25 504-46 497-49 481 C-55 459-59 415-60 372 Q-61 282-70 178Z\" fill=\"url(#tinted)\" opacity=\".68\"/><path d=\"M-80 184 Q-44 169 19 159 Q-2 285-37 481 L-67 471Z\" fill=\"#c4d2e0\" opacity=\".10\"/></g><path d=\"M-70 178 Q0 144 70 178 Q61 282 60 372 C59 415 55 459 49 481 C46 497 25 504 0 504 C-25 504-46 497-49 481 C-55 459-59 415-60 372 Q-61 282-70 178Z\" fill=\"none\" stroke=\"#dce4e9\" stroke-width=\"0.75\" opacity=\"0.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-62 264 Q0 251 62 264\" fill=\"none\" stroke=\"#a3aeb7\" stroke-width=\"0.7\" opacity=\"0.42\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-55 422 Q0 432 55 422\" fill=\"none\" stroke=\"#acb5bd\" stroke-width=\"0.65\" opacity=\"0.31\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-79 209 Q-95 204-103 224 L-103 229 Q-94 227-82 222Z\" fill=\"url(#raised)\" stroke=\"#29313a\" stroke-width=\"1\"/><path d=\"M-53 86 Q-74 94-79 109 Q-84 123-77 121 Q-72 110-65 100Z\" fill=\"url(#lens)\" stroke=\"#272e34\" stroke-width=\".92\"/><path d=\"M-53 86 Q-74 94-79 109 Q-84 123-77 121 Q-72 110-65 100Z\" fill=\"none\" stroke=\"#d1dce4\" stroke-width=\"0.75\" opacity=\"0.51\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-81 473 Q-79 488-68 499 L-66 497 Q-76 486-80 473Z\" fill=\"#902d37\" /><path d=\"M-81 473 Q-79 488-68 499 L-66 497 Q-76 486-80 473Z\" fill=\"none\" stroke=\"#db6a6d\" stroke-width=\"0.88\" opacity=\"0.61\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-80 195 Q-77 283-78 369 Q-81 433-67 491\" fill=\"none\" stroke=\"#e1e9ee\" stroke-width=\"0.95\" opacity=\"0.63\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-81 257 L-66 265 M-83 314 L-63 322 M-85 368 L-61 377\" fill=\"none\" stroke=\"#20252a\" stroke-width=\"0.6\" opacity=\"0.48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-76 282l1 12m0 48 0 11\" fill=\"none\" stroke=\"#2f3840\" stroke-width=\"2.45\" opacity=\"0.68\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-76 282l1 12m0 48 0 11\" fill=\"none\" stroke=\"#dbe5ed\" stroke-width=\"0.8\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><g transform=\"scale(-1 1)\"><path d=\"M-79 209 Q-95 204-103 224 L-103 229 Q-94 227-82 222Z\" fill=\"url(#raised)\" stroke=\"#29313a\" stroke-width=\"1\"/><path d=\"M-53 86 Q-74 94-79 109 Q-84 123-77 121 Q-72 110-65 100Z\" fill=\"url(#lens)\" stroke=\"#272e34\" stroke-width=\".92\"/><path d=\"M-53 86 Q-74 94-79 109 Q-84 123-77 121 Q-72 110-65 100Z\" fill=\"none\" stroke=\"#d1dce4\" stroke-width=\"0.75\" opacity=\"0.51\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-81 473 Q-79 488-68 499 L-66 497 Q-76 486-80 473Z\" fill=\"#902d37\" /><path d=\"M-81 473 Q-79 488-68 499 L-66 497 Q-76 486-80 473Z\" fill=\"none\" stroke=\"#db6a6d\" stroke-width=\"0.88\" opacity=\"0.61\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-80 195 Q-77 283-78 369 Q-81 433-67 491\" fill=\"none\" stroke=\"#e1e9ee\" stroke-width=\"0.95\" opacity=\"0.63\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-81 257 L-66 265 M-83 314 L-63 322 M-85 368 L-61 377\" fill=\"none\" stroke=\"#20252a\" stroke-width=\"0.6\" opacity=\"0.48\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-76 282l1 12m0 48 0 11\" fill=\"none\" stroke=\"#2f3840\" stroke-width=\"2.45\" opacity=\"0.68\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-76 282l1 12m0 48 0 11\" fill=\"none\" stroke=\"#dbe5ed\" stroke-width=\"0.8\" opacity=\"0.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></g>"},{"cls":"c-f","svg":"<path d=\"M0 73 C-17 73-36 76-51 83 C-61 100-67 128-70 179 Q0 142 70 179 C67 128 61 100 51 83 C36 76 17 73 0 73Z\" fill=\"url(#panel)\" stroke=\"#515b64\" stroke-width=\".48\"/><path d=\"M0 73 C-17 73-36 76-51 83 C-61 100-67 128-70 179 Q0 142 70 179 C67 128 61 100 51 83 C36 76 17 73 0 73Z\" fill=\"none\" stroke=\"#f1f5f8\" stroke-width=\"0.75\" opacity=\"0.54\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"cls":"o-f","svg":"<path d=\"M0 78 Q-25 77-50 88 C-60 105-64 130-66 150 Q0 132 66 150 C64 130 60 105 50 88 Q25 77 0 78Z\" fill=\"#20252b\" stroke=\"#afb7be\" stroke-width=\"1\"/><path d=\"M0 88 Q-32 89-43 103 Q-53 118-54 137 Q0 123 54 137 Q53 118 43 103 Q32 89 0 88Z\" fill=\"url(#well)\" stroke=\"#53616b\" stroke-width=\"1.2\"/><path d=\"M-33 103Q0 91 33 103\" fill=\"none\" stroke=\"#727c84\" stroke-width=\"1\" opacity=\"0.61\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M-69 179 Q-65 143-49 113 Q-43 105-31 106 Q0 101 31 106 Q43 105 49 113 Q65 143 69 179 Q0 168-69 179Z\" fill=\"url(#raised)\" stroke=\"#727980\" stroke-width=\".8\"/><path d=\"M-52 124 Q0 109 52 124\" fill=\"none\" stroke=\"#f7fbff\" stroke-width=\"1.05\" opacity=\"0.56\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"cls":"c-t","svg":"<path d=\"M-71 488 Q-51 511 0 513 Q51 511 71 488\" fill=\"none\" stroke=\"#333b45\" stroke-width=\"0.68\" opacity=\"0.47\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>"},{"cls":"o-t","svg":"<path d=\"M-57 410 Q0 411 57 410 Q62 444 61 468 C59 496 40 507 0 510 C-40 507-59 496-61 468 Q-62 444-57 410Z\" fill=\"#13191f\" stroke=\"#a6adb5\" stroke-width=\"1.1\"/><path d=\"M-46 429 Q0 431 46 429 Q49 448 48 476 C44 495 20 499 0 499 C-20 499-44 495-48 476 Q-49 448-46 429Z\" fill=\"url(#well)\" stroke=\"#4a535d\" stroke-width=\"1\"/><path d=\"M-58 408 Q0 398 58 408 Q61 421 57 441 C51 455 30 458 0 459 C-30 458-51 455-57 441 Q-61 421-58 408Z\" fill=\"url(#raised)\" stroke=\"#808990\" stroke-width=\"1\"/><path d=\"M-51 412 Q0 404 51 412 L49 438 Q35 450 0 451 Q-35 450-49 438Z\" fill=\"url(#tinted)\" stroke=\"#20252c\" stroke-width=\"1.4\"/>"}]}}};
// </generated:cars>

/** Where each view sits in the 800 x 400 picture: [x, y, width, height] and its art box. */
const CAR_FRAMES = {
  threeQuarter: { place: [140, 0, 520, 398], box: [132, 7, 420, 322], matrix: [1, 0, 0, 1, 0, 0] },
  // From above, nose to the left: the art is turned a quarter of a turn.
  top: { place: [75, 20, 650, 360], box: [0, 0, 482, 242], matrix: [0, -1, 1, 0, -53, 266] },
};

/** Seats of the top view, in art coordinates; cx is the car's centre line (148 for the 3, 138 for the Y). */
const seatSpots = (cx) => ({
  seat_heater_front_left: [cx - 32, 251],
  seat_heater_front_right: [cx + 32, 251],
  seat_heater_rear_left: [cx - 41, 352],
  seat_heater_rear_center: [cx, 352],
  seat_heater_rear_right: [cx + 41, 352],
});
const SEAT_ROLES = Object.keys(seatSpots(0));

/** Wheels of the top view, just outside the body: the car's left side is the lower one. */
const wheelSpots = (cx) => ({
  tire_front_left: [cx - 90, 172],
  tire_front_right: [cx + 90, 172],
  tire_rear_left: [cx - 90, 428],
  tire_rear_right: [cx + 90, 428],
});

/** Marks of each view, in the coordinates of its art: [x, y]. */
const CAR_SPOTS = {
  threeQuarter: {
    model_3: { frunk: [255, 196], trunk: [505, 120], port: [516, 148] },
    model_y: { frunk: [250, 198], trunk: [498, 118], port: [510, 150] },
  },
  top: {
    // The marks of the lids sit on the centre line: the sides belong to the tyres.
    model_3: { frunk: [148, 150], trunk: [148, 440], port: [80, 468], ...seatSpots(148), ...wheelSpots(148) },
    model_y: { frunk: [138, 150], trunk: [138, 440], port: [80, 468], ...seatSpots(138), ...wheelSpots(138) },
  },
};

const DRAWN_CACHE = new Map();

/** SVG of one view of a car (without state classes or colour): { inner, spots }. */
function carDrawing(body, view) {
  const model = CAR_ART[body] ? body : "model_y";
  const key = `${model}|${view}`;
  if (DRAWN_CACHE.has(key)) return DRAWN_CACHE.get(key);
  const art = CAR_ART[model][view];
  const frame = CAR_FRAMES[view];
  const [px, py, pw, ph] = frame.place;
  const prefix = `td-${model}-${view}-`;
  const layers = art.layers.map((l) => (l.cls ? `<g class="${l.cls}">${l.svg}</g>` : l.svg)).join("");
  const inner = (art.defs + (art.transform ? `<g transform="${art.transform}">${layers}</g>` : layers))
    // Unique ids, so two drawings in the same page never share a gradient.
    .replace(/id="([^"]+)"|url\(#([^)]+)\)/g, (_, id, ref) => (id ? `id="${prefix}${id}"` : `url(#${prefix}${ref})`));
  const [a, b, c, d, e, f] = frame.matrix;
  const [bx, by, bw, bh] = frame.box;
  const map = ([x, y]) => {
    // Art coordinates -> turned -> position in the 800 x 400 picture, in percent.
    const tx = a * x + c * y + e;
    const ty = b * x + d * y + f;
    return [+((px + ((tx - bx) / bw) * pw) / 8).toFixed(1), +((py + ((ty - by) / bh) * ph) / 4).toFixed(1)];
  };
  const spots = Object.fromEntries(Object.entries(CAR_SPOTS[view][model]).map(([k, p]) => [k, map(p)]));
  // The charge port and its cable belong to the three-quarter view.
  let extra = "";
  if (view === "threeQuarter") {
    const [x, y] = CAR_SPOTS.threeQuarter[model].port;
    const cable = `M${x} ${y + 3} C${x + 24} ${y + 10} ${x + 44} ${y + 70} ${x + 34} ${y + 150}`;
    extra =
      `<ellipse class="o-p" cx="${x}" cy="${y}" rx="8" ry="6" fill="#050607"/>` +
      `<circle class="o-p port" cx="${x - 1}" cy="${y}" r="2.6"/>` +
      `<path class="cable" d="${cable}" fill="none" stroke="#1c1d20" stroke-width="5" stroke-linecap="round"/>` +
      `<path class="cable glow" d="${cable}" fill="none" stroke-width="1.6" stroke-linecap="round"/>`;
  }
  const svg =
    `<svg x="${px}" y="${py}" width="${pw}" height="${ph}" viewBox="${frame.box.join(" ")}" overflow="visible">` +
    (frame.matrix.join() === "1,0,0,1,0,0" ? inner + extra : `<g transform="matrix(${frame.matrix.join(" ")})">${inner}</g>`) +
    `</svg>`;
  const result = { svg, spots };
  DRAWN_CACHE.set(key, result);
  return result;
}

/** Forget the drawings made so far. */
export function clearDrawings() {
  DRAWN_CACHE.clear();
}

/** SVG of a drawn car, with its open parts: { html, spots } (spots in percent). */
export function drawnCar(body, color, view, state = {}) {
  const { svg, spots } = carDrawing(body, view);
  const cls = [
    "car3d",
    state.frunk && "fr",
    state.trunk && "tr",
    (state.port || state.plugged || state.charging) && "po",
    (state.plugged || state.charging) && "pl",
    state.charging && "ch",
  ]
    .filter(Boolean)
    .join(" ");
  const paint = COLORS[color] || (/^#[0-9a-f]{6}$/i.test(color || "") ? color : COLORS.white);
  return {
    html:
      `<svg class="${cls}" viewBox="0 0 800 400" xmlns="http://www.w3.org/2000/svg" role="img" style="--paint:${paint}">` +
      `<defs><filter id="td3-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="11"/></filter></defs>` +
      svg +
      `</svg>`,
    spots,
  };
}

/** Which drawing each view of the card shows. */
const DRAWN_VIEWS = { main: "threeQuarter", charger: "threeQuarter", controls: "top", climate: "top" };

// --- 3D style ------------------------------------------------------------------
// Still pictures drawn in the browser from 3D models (frontend/3d, models by
// Sketchfab authors under CC BY 4.0: see frontend/3d/LICENSES.md). The 3D module
// (three.js) is loaded only when a card uses this style; if it cannot run, the
// card draws the car instead.

export const MODELS_3D = ["model3_highland", "model3_classic", "modely_classic"];
const MODEL_3D_DEFAULT = { model_3: "model3_highland", model_y: "modely_classic" };
/** Colours of the seats in the 3D style (option interior_3d); without it, those of the model. */
export const INTERIORS_3D = ["black", "white"];
const VIEWS_3D = { main: "side", charger: "side", controls: "top", climate: "top" };

/** Which 3D model a car uses: the card option, or the one of its body. */
export function model3d(body, config = {}) {
  return MODELS_3D.includes(config.model_3d) ? config.model_3d : MODEL_3D_DEFAULT[body] || MODEL_3D_DEFAULT.model_3;
}

/** The colour of the seats a card asks for, if any. */
const interior3d = (config = {}) => (INTERIORS_3D.includes(config.interior_3d) ? config.interior_3d : undefined);

/**
 * How the car is shown for a style: "auto" (the default) is the still 3D picture.
 * Tesla's pictures are loaded only by "studio", that is only when somebody asks for them.
 */
export const styleMode = (style) => (style === "drawing" || style === "studio" ? style : "solid");

const BASE_3D = new URL("3d/", import.meta.url).href;
// The version HA gives the card (with the fingerprint of the card and of the 3D module):
// a new 3D module gets a new address, so browsers do not keep the old one.
const BUILD_3D = new URL(import.meta.url).searchParams.get("v") || VERSION;
let module3d;
/** The 3D module, loaded once (a promise; it fails where there is no WebGL). */
function load3d() {
  if (!module3d) {
    module3d = import(`${BASE_3D}tesla-dashboard-3d.js?v=${BUILD_3D}`).then((m) => {
      if (!m.supported()) throw new Error("WebGL not available");
      return m;
    });
  }
  return module3d;
}
/** What the live 3D car shows of the state of the car. */
const liveState = (s) => ({ frunk: Boolean(s.frunk), trunk: Boolean(s.trunk), plugged: Boolean(s.plugged || s.charging), charging: Boolean(s.charging) });
/** Pictures made so far: key -> { url, spots }, or { promise } while one is being drawn. */
const PICTURES_3D = new Map();
let failed3d = false;

export const DRAWN_CSS = `
  .r3d { scale: 1 !important; }
  .r3d-wait { position: absolute; inset: 0; }
  .car:has(> .r3d-wait) > :not(.r3d-wait) { visibility: hidden; }
  .live3d { position: absolute; inset: 0; z-index: 1; }
  .car:has(> .live3d canvas) > img.r3d { visibility: hidden; }
  .car:has(> .live3d) > .hs { z-index: 2; }
  .car:has(> .live3d.turned) > :not(.live3d) { opacity: 0; transition: opacity .2s; }
  .car3d { overflow: visible; }
  .car3d .o-f, .car3d .o-t, .car3d .o-p, .car3d .cable { opacity: 0; transition: opacity .7s ease; }
  .car3d .c-f, .car3d .c-t, .car3d .c-p { transition: opacity .7s ease; }
  .car3d.fr .o-f, .car3d.tr .o-t, .car3d.po .o-p, .car3d.pl .cable { opacity: 1; }
  .car3d.fr .c-f, .car3d.tr .c-t, .car3d.po .c-p { opacity: 0; }
  .car3d .port { fill: #3e6ae1; }
  .car3d.pl .port { fill: #64d2ff; }
  .car3d.ch .port { fill: #30d158; animation: td3-pulse 1.6s ease-in-out infinite; }
  .car3d .glow { stroke: #64d2ff; stroke-opacity: .35; }
  .car3d.ch .glow { stroke: #30d158; stroke-dasharray: 5 9; animation: td3-flow 1.1s linear infinite; stroke-opacity: .9; }
  @keyframes td3-pulse { 50% { opacity: .35; } }
  @keyframes td3-flow { to { stroke-dashoffset: -14; } }
`;

// --- Card texts and shared parts -------------------------------------------------

const CARD_TEXT = {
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
    wake: "Sveglia l'auto",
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
    wake: "Wake the car",
    failed: "Command failed",
  },
};

const VIEWS = ["main", "charger", "controls", "climate"];
/** Names accepted by the `view` option of the card, and by the parts of a section. */
const CARD_VIEWS = { main: "main", charge: "charger", charger: "charger", controls: "controls", climate: "climate" };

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
 * Patch `from` to look like `to`, keeping the nodes that did not change so
 * that CSS transitions run (a full innerHTML would restart them).
 */
export function morph(from, to) {
  if (from.nodeType === 3 || to.nodeType === 3) {
    if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
    return;
  }
  // A live 3D car: its canvas belongs to the 3D module.
  if (from.hasAttribute("data-live") && to.hasAttribute("data-live")) return;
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

const BASE_CSS = `
  .pe { position: relative; font-family: gotham, "Gotham", Tahoma, sans-serif; color: #fff; line-height: normal;
    -webkit-tap-highlight-color: transparent; user-select: none;
    /* Everything is sized in em: the layout scales with the card like the pictures do
       (16px when the card is 640px wide). */
    font-size: clamp(8px, 2.5cqw, 20px); --mdc-icon-size: 1.5em; }
  .pe .view { position: absolute; top: 0; left: 0; width: 100%; opacity: 0; pointer-events: none;
    transform: translateX(10%) scale(.98); transition: opacity .4s ease, transform .45s cubic-bezier(.2,.8,.2,1); }
  .pe .view.active { position: relative; opacity: 1; pointer-events: auto; transform: none; }
  .pe[data-view="main"] .view:not(.active) { transform: translateX(10%) scale(.98); }
  .pe:not([data-view="main"]) .v-main { transform: translateX(-10%) scale(.98); }
  .pe .el { position: absolute; transition: opacity .35s ease; }
  .pe [data-act] { cursor: pointer; }
  .pe .press { transition: scale .12s ease, filter .2s ease, opacity .35s ease; }
  .pe .press:active { scale: .88; filter: brightness(1.35); }
  .pe .pending { animation: td-pend 1.1s ease-in-out infinite; }
  @keyframes td-pend { 50% { filter: drop-shadow(0 0 8px #3e6ae1) brightness(1.4); } }
  .pe .fan-on img.on { animation: td-rot 3s linear infinite; }
  .pe .spinning { animation: td-rot 1s linear infinite; }
  @keyframes td-rot { to { rotate: 360deg; } }
  .pe .battery.charging div { background-image: linear-gradient(90deg, transparent 0, rgba(255,255,255,.55) 50%, transparent 100%);
    background-size: 30px 100%; background-repeat: no-repeat; animation: td-shine 1.6s linear infinite; }
  @keyframes td-shine { from { background-position: -30px 0; } to { background-position: 50px 0; } }
  .pe .err { animation: td-shake .5s; }
  @keyframes td-shake { 20%, 60% { translate: -4px 0; } 40%, 80% { translate: 4px 0; } }
  .pe .menu { color: #fff; font-size: 130%; font-weight: 550; font-family: Tahoma, sans-serif; pointer-events: none; }
  .pe .small { font-size: 90%; font-family: Tahoma, sans-serif; pointer-events: none; }
  .pe .big { font-size: 200%; }
  .pe .range { color: #8a8a8d; font-weight: bold; }
  .pe .pill { background: #fff; color: #000; border-radius: 1em; padding: .25em .875em; font-size: 90%; }
    flex-direction: column; align-items: center; justify-content: center; gap: .25em; font-size: .875em; }
  .pe .slider { display: flex; align-items: center; gap: .75em; }
  .pe input[type=range] { flex: 1; width: 100%; accent-color: #3e6ae1; }
  .pe .number { background: rgba(255,255,255,.06); border-radius: .75em; padding: .5em .75em; box-sizing: border-box; }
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
    stale: "Ultimi dati",
    frunk: "Frunk",
    trunk: "Bagagliaio",
    port: "Sportello",
    lock: "Blocca",
    unlock: "Sblocca",
    seats: "Sedili riscaldati",
    defrost: "Sbrinamento",
    vent: "Arieggia",
    toFull: "Al completo tra",
    startCharge: "Avvia ricarica",
    tires: "Gomme",
    tiresTitle: "Pneumatici",
    tireNames: { front_left: "Ant. sx", front_right: "Ant. dx", rear_left: "Post. sx", rear_right: "Post. dx" },
    tireLow: "Gomma bassa",
    tiresLow: "Gomme basse",
    stopCharge: "Ferma ricarica",
    target: "Temperatura impostata",
    cancel: "Annulla",
    ok: "Conferma",
    askUnlock: "Sbloccare l'auto?",
    askLock: "Bloccare l'auto?",
    askFrunk: "Aprire il frunk?",
    askFrunkClose: "Chiudere il frunk?",
    askTrunk: "Aprire il bagagliaio?",
    askTrunkClose: "Chiudere il bagagliaio?",
    askWindows: "Aprire i finestrini?",
    askWindowsClose: "Chiudere i finestrini?",
    askFlash: "Lampeggiare con i fari?",
    askHonk: "Suonare il clacson?",
    askKeyless: "Avviare l'auto senza chiave?",
    askGeneric: "Confermi il comando?",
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
    stale: "Last data",
    frunk: "Frunk",
    trunk: "Trunk",
    port: "Charge port",
    lock: "Lock",
    unlock: "Unlock",
    seats: "Heated seats",
    defrost: "Defrost",
    vent: "Vent",
    toFull: "Full in",
    startCharge: "Start charging",
    tires: "Tyres",
    tiresTitle: "Tyre pressure",
    tireNames: { front_left: "Front left", front_right: "Front right", rear_left: "Rear left", rear_right: "Rear right" },
    tireLow: "Low tyre",
    tiresLow: "Low tyres",
    stopCharge: "Stop charging",
    target: "Target temperature",
    cancel: "Cancel",
    ok: "Confirm",
    askUnlock: "Unlock the car?",
    askLock: "Lock the car?",
    askFrunk: "Open the frunk?",
    askFrunkClose: "Close the frunk?",
    askTrunk: "Open the trunk?",
    askTrunkClose: "Close the trunk?",
    askWindows: "Open the windows?",
    askWindowsClose: "Close the windows?",
    askFlash: "Flash the lights?",
    askHonk: "Honk the horn?",
    askKeyless: "Start the car without the key?",
    askGeneric: "Confirm the command?",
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
// Round buttons of the main view, the added ones included.
const MAX_ROUNDS = 6;

/** HTML of the studio card (four views, one on screen at a time). */
export function studioCard(ctx) {
  const { hass, v, s, view, T, U, fmt } = ctx;
  const E = v.entities;
  const st = (role) => (E[role] ? hass.states[E[role]] : undefined);
  const busy = (role) =>
    E[role] && ((ctx.pending && ctx.pending.has(E[role])) || (ctx.fired && ctx.fired.has(E[role]))) ? " pending" : "";
  const act = (a) => (a ? ` data-act="${esc(a)}"` : "");
  const toggle = (role) => (E[role] ? `toggle:${E[role]}` : "");
  const mdi = (name) => `<ha-icon icon="${esc(name)}"></ha-icon>`;
  // Card options of the buttons: hidden, icon and name of each, and the added ones.
  const opt = (role) => buttonOption(ctx.config, role);
  const hidden = (role) => Boolean(opt(role).hide);
  const shown = (role) => Boolean(E[role]) && !hidden(role);
  const icon = (role, fallback) => (opt(role).icon ? mdi(opt(role).icon) : fallback);
  const label = (role, fallback) => opt(role).name || fallback;
  const extraIcon = (b) => mdi(b.icon || (b.entity && hass.states[b.entity] && hass.states[b.entity].attributes.icon) || "mdi:gesture-tap-button");
  const extraName = (b) => b.name || (b.entity && hass.states[b.entity] && hass.states[b.entity].attributes.friendly_name) || "";
  const extraOn = (b) => (b.entity && isActive(hass.states[b.entity]) ? " active" : "");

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
    `<div class="hd" data-k="${key}">` +
    (ctx.fixed ? `<div class="back ghost"></div>` : `<div class="back press" data-act="view:main">${mdi("mdi:chevron-left")}</div>`) +
    `<div class="htitle">${esc(title)}</div><div class="back ghost"></div></div>`;

  const hotspot = (P, key, where, label, on, cls = "") =>
    `<div class="hs${on ? " on" : ""}${cls}" data-k="${key}" style="${P.place(where)}"><i></i><span>${esc(label)}</span></div>`;

  /**
   * The car of a view with its marks: ctx.picture(view) gives { html, spots,
   * place } or nothing when the view is not on screen (the box keeps its size).
   */
  const carPicture = (key, viewName, marks = () => "") => {
    const P = ctx.picture(viewName);
    return `<div class="car" data-k="${key}">` + (P ? P.html + marks(P) : "") + `</div>`;
  };

  const portLabel = s.charging
    ? `${U.charging}${fmt("charger_power") ? " · " + fmt("charger_power") : ""}`
    : s.plugged
      ? U.plugged
      : U.portOpen;
  const portSpot = (P, key, cls = "") =>
    hotspot(P, key, P.spots.port, portLabel, s.port || s.plugged || s.charging, " right" + cls + (s.charging ? " green" : s.plugged ? " plug" : ""));
  const openingSpots = (P, prefix) =>
    hotspot(P, `${prefix}-hs-frunk`, P.spots.frunk, U.frunkOpen, s.frunk, " left" + busy("frunk")) +
    hotspot(P, `${prefix}-hs-trunk`, P.spots.trunk, U.trunkOpen, s.trunk && !(s.port || s.plugged || s.charging), " right" + busy("trunk")) +
    portSpot(P, `${prefix}-hs-port`);

  /** Round button of the main row. */
  const round = (key, iconHtml, action, cls = "", text = "", title = "") =>
    `<div class="rb press${cls}" data-k="${key}"${title ? ` title="${esc(title)}"` : ""}${act(action)}><div class="ring">${iconHtml}</div>` +
    (text ? `<span>${esc(text)}</span>` : "") +
    `</div>`;

  /** Row of the menu under the buttons. */
  const menuRow = (key, iconName, title, sub, action, cls = "") =>
    `<div class="mr press${cls}" data-k="${key}"${act(action)}>${mdi(iconName)}` +
    `<div class="mt"><div>${esc(title)}</div>${sub ? `<small>${esc(sub)}</small>` : ""}</div>${mdi("mdi:chevron-right")}</div>`;

  const tires = tirePressures(hass, E);
  const lowTires = tires ? tires.tires.filter((x) => x.low) : [];
  const tireWarning = lowTires.length
    ? `<div class="tirewarn" data-k="m-tires" data-act="view:controls">${mdi("mdi:car-tire-alert")}<span>` +
      `${lowTires.length > 1 ? U.tiresLow : U.tireLow}: ` +
      `${lowTires.map((x) => `${U.tireNames[x.key].toLowerCase()} ${x.text}`).join(" · ")} ${tires.unit}</span></div>`
    : "";

  // Main view -------------------------------------------------------------
  const rounds = [
    lock && !hidden("lock")
      ? round("m-lock", icon("lock", mdi(locked ? "mdi:lock" : "mdi:lock-open-variant")), toggle("lock"), (locked ? "" : " active") + busy("lock"), "", label("lock", ""))
      : "",
    climate && !hidden("climate")
      ? round("m-fan", icon("climate", mdi("mdi:fan")), toggle("climate"), (climateOn ? " active fan-on" : "") + busy("climate"), "", label("climate", ""))
      : "",
    hidden("charge_port_door")
      ? ""
      : round("m-port", icon("charge_port_door", mdi("mdi:ev-plug-tesla")), "view:charger", s.port || s.charging ? " active" : "", "", label("charge_port_door", "")),
    shown("frunk") ? round("m-frunk", icon("frunk", ICONS.frunk(s.frunk)), toggle("frunk"), (s.frunk ? " active" : "") + busy("frunk"), "", label("frunk", "")) : "",
  ].filter(Boolean);
  // The buttons added in the options follow, up to six in the row.
  for (const b of customButtons(ctx.config, "main")) {
    if (rounds.length >= MAX_ROUNDS) break;
    rounds.push(round(`m-x${b.index}`, extraIcon(b), `custom:${b.index}`, extraOn(b), "", extraName(b)));
  }
  const mainRounds = rounds.join("");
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
    `</div><div class="status">${esc(statusText)}${locked ? "" : lock ? " · " + U.unlocked : ""}${ctx.stale ? ` · <span class="stale">${esc(staleLabel(ctx.stale, hass.language, U.stale))}</span>` : ""}</div>${tireWarning}</div>` +
    (shown("wake")
      ? `<div class="wake press${s.status === "asleep" ? " asleep" : ""}${busy("wake")}" data-k="m-wake" title="${esc(label("wake", T.wake))}"${act(`press:${E.wake}`)}>${icon("wake", mdi("mdi:sleep-off"))}</div>`
      : "") +
    (shown("refresh")
      ? `<div class="refresh press${busy("refresh") ? " spinning" : ""}" data-k="m-refresh" title="${esc(label("refresh", T.refresh))}"${act(`press:${E.refresh}`)}>${icon("refresh", mdi("mdi:refresh"))}</div>`
      : "") +
    carPicture("m-car", "main", (P) => openingSpots(P, "m")) +
    `<div class="rbs" data-k="m-rbs">${mainRounds}</div>` +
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
    `<input type="range" data-number="${esc(E[role])}" min="${esc(stateObj.attributes.min ?? 0)}" ` +
    `max="${esc(stateObj.attributes.max ?? 100)}" step="${esc(stateObj.attributes.step ?? 1)}" value="${parseFloat(stateObj.state) || 0}">`;
  // Start / stop: the car refuses to start without a cable, so no button then.
  const chargeSwitch = st("charge_switch");
  const chargeOn = Boolean(chargeSwitch && chargeSwitch.state === "on");
  const canCharge = chargeSwitch && !hidden("charge_switch") && (chargeOn || s.charging || s.plugged || !E.charge_cable);
  const facts = [
    s.charging && fmt("charger_power"),
    s.charging && fmt("time_to_full") && `${U.toFull} ${fmt("time_to_full")}`,
    fmt("charge_energy_added") && `+${fmt("charge_energy_added")}`,
  ].filter(Boolean);
  const charger =
    header("c-hd", U.charge) +
    carPicture("c-car", "charger", (P) => portSpot(P, "c-port")) +
    `<div class="big-pct" data-k="c-pct"><b>${pct == null ? "–" : Math.round(pct)}<small>%</small></b>` +
    `<span>${esc(fmt("battery_range") || "")}</span></div>` +
    (E.battery_level ? batteryBar("c-bat", true) : "") +
    `<div class="facts" data-k="c-facts">${esc(facts.join(" · ") || fmt("charging") || "")}</div>` +
    (canCharge
      ? `<div class="wide press${chargeOn ? " stop" : " start"}${busy("charge_switch")}" data-k="c-chargebtn"${act(toggle("charge_switch"))}>` +
        `${icon("charge_switch", mdi(chargeOn ? "mdi:stop" : "mdi:play"))}<span>${esc(label("charge_switch", chargeOn ? U.stopCharge : U.startCharge))}</span></div>`
      : "") +
    (limit && !hidden("charge_limit")
      ? `<div class="setting" data-k="c-limit"><div class="sh"><span>${T.setLimit}</span><b>${esc(fmt("charge_limit") || "")}</b></div>${slider(limit, "charge_limit")}</div>`
      : "") +
    (current && !hidden("charge_current")
      ? `<div class="setting" data-k="c-amps"><div class="sh"><span>${T.amps}</span><b>${esc(fmt("charge_current") || "")}</b></div>${slider(current, "charge_current")}</div>`
      : "") +
    (port && !hidden("charge_port_door")
      ? `<div class="wide press${busy("charge_port_door")}" data-k="c-portbtn"${act(toggle("charge_port_door"))}>` +
        `${icon("charge_port_door", mdi("mdi:ev-plug-tesla"))}<span>${portOpen ? T.close : T.open} ${esc(label("charge_port_door", U.port).toLowerCase())}</span></div>`
      : "");

  // Controls view ---------------------------------------------------------
  const pill = (P, key, role, cls) =>
    shown(role)
      ? `<div class="lidpill press${cls}${busy(role)}" data-k="${key}" style="${P.place(P.spots[role])}"${act(toggle(role))}>` +
        `<small>${esc(label(role, role === "frunk" ? U.frunk : U.trunk))}</small>${st(role) && st(role).state === "open" ? T.close : T.open}</div>`
      : "";
  const tile = (key, iconHtml, labelText, action, cls = "") =>
    `<div class="tile press${cls}" data-k="${key}"${act(action)}>${iconHtml}<span>${esc(labelText)}</span></div>`;
  const windowsOpen = Boolean(st("windows") && st("windows").state === "open");
  const tireValue = (x) => `<b>${x.text}</b>`;
  const aroundCar = (P) =>
    tires && ctx.drawn
      ? tires.tires
          .map(
            (x) =>
              `<div class="tp${x.low ? " low" : ""}${x.key.endsWith("right") ? " above" : ""}" data-k="k-tp-${x.key}" ` +
              `style="${P.place(P.spots[`tire_${x.key}`])}">${tireValue(x).replace("</b>", ` ${tires.unit}</b>`)}` +
              `<small>${U.tireNames[x.key]}</small></div>`,
          )
          .join("")
      : "";
  const tireCell = (x) =>
    `<div class="tc${x.low ? " low" : ""}${x.key.endsWith("left") ? " l" : ""}">${tireValue(x)}<small>${U.tireNames[x.key]}</small></div>`;
  const tirePanel =
    tires && !ctx.drawn && ctx.tiresOpen
      ? `<div class="tirebox" data-k="k-tires"><h4>${U.tiresTitle} · ${tires.unit}</h4><div class="tg">` +
        `${tireCell(tires.tires[0])}<div class="wheels"></div>${tireCell(tires.tires[1])}` +
        `${tireCell(tires.tires[2])}${tireCell(tires.tires[3])}</div></div>`
      : "";
  const controls =
    header("k-hd", T.controls) +
    carPicture("k-car", "controls", (P) => pill(P, "k-frunk", "frunk", " left") + pill(P, "k-trunk", "trunk", "") + portSpot(P, "k-port", " bare") + aroundCar(P)) +
    `<div class="tiles" data-k="k-tiles">` +
    (lock && !hidden("lock") ? tile("k-lock", icon("lock", mdi(locked ? "mdi:lock" : "mdi:lock-open-variant")), label("lock", locked ? U.unlock : U.lock), toggle("lock"), (locked ? "" : " active") + busy("lock")) : "") +
    (port && !hidden("charge_port_door") ? tile("k-portt", icon("charge_port_door", mdi("mdi:ev-plug-tesla")), label("charge_port_door", U.port), toggle("charge_port_door"), (portOpen ? " active" : "") + busy("charge_port_door")) : "") +
    (shown("trunk") ? tile("k-trunkt", icon("trunk", ICONS.trunk(s.trunk)), label("trunk", U.trunk), toggle("trunk"), (s.trunk ? " active" : "") + busy("trunk")) : "") +
    (shown("flash_lights") ? tile("k-flash", icon("flash_lights", mdi("mdi:car-light-high")), label("flash_lights", T.flash), toggle("flash_lights"), busy("flash_lights")) : "") +
    (shown("honk") ? tile("k-honk", icon("honk", mdi("mdi:bullhorn-outline")), label("honk", T.honk), toggle("honk"), busy("honk")) : "") +
    (shown("keyless_driving") ? tile("k-keyless", icon("keyless_driving", mdi("mdi:car-key")), label("keyless_driving", T.keyless), toggle("keyless_driving"), busy("keyless_driving")) : "") +
    (shown("windows") ? tile("k-windows", icon("windows", ICONS.vent), label("windows", T.windows), toggle("windows"), (windowsOpen ? " active" : "") + busy("windows")) : "") +
    (tires && !ctx.drawn
      ? tile("k-tiret", mdi("mdi:car-tire-alert"), U.tires, "tires", (ctx.tiresOpen ? " active" : "") + (lowTires.length ? " warn" : ""))
      : "") +
    customButtons(ctx.config, "controls").map((b) => tile(`k-x${b.index}`, extraIcon(b), extraName(b), `custom:${b.index}`, extraOn(b))).join("") +
    `</div>` +
    tirePanel;

  // Climate view ----------------------------------------------------------
  const unit = (hass.config && hass.config.unit_system && hass.config.unit_system.temperature) || "°C";
  const targetTemp = climate ? parseFloat(climate.attributes.temperature) : NaN;
  const seat = (key, role, at = "") => {
    const seatState = hidden(role) ? undefined : st(role);
    if (!seatState) return `<div class="seat none" data-k="${key}"></div>`;
    const raw = String(seatState.state).toLowerCase();
    const level = SEAT_LEVELS[raw] ?? 0;
    return (
      `<div class="seat press lv${level}${raw.startsWith("auto") ? " auto" : ""}${busy(role)}" data-k="${key}"${at ? ` style="${at}"` : ""}${act(`select:${E[role]}`)}>` +
      mdi("mdi:car-seat-heater") +
      `<div class="lv"><i></i><i></i><i></i></div></div>`
    );
  };
  const hasSeats = SEAT_ROLES.some((r) => shown(r));
  // With our own drawing the seats are controlled on the car seen from above.
  const onCar = Boolean(hasSeats && ctx.drawn);
  const climateView =
    header("t-hd", T.climate) +
    `<div class="temps" data-k="t-temps"><span>${T.inside} <b>${esc(fmt("inside_temperature") || "–")}</b></span>` +
    `<span>${T.outside} <b>${esc(fmt("outside_temperature") || "–")}</b></span></div>` +
    (climate && !hidden("climate")
      ? `<div class="thermo${climateOn ? " on" : ""}" data-k="t-thermo">` +
        `<div class="step press${busy("climate")}" data-act="temp:-">${mdi("mdi:chevron-left")}</div>` +
        `<div class="tv"><b>${Number.isFinite(targetTemp) ? targetTemp.toFixed(1).replace(/\.0$/, "") : "–"}<small>${unit}</small></b><span>${climateOn ? T.active : U.climateOff}</span></div>` +
        `<div class="step press${busy("climate")}" data-act="temp:+">${mdi("mdi:chevron-right")}</div></div>` +
        (hidden("climate") ? "" : `<div class="power press${climateOn ? " on" : ""}${busy("climate")}" data-k="t-power"${act(toggle("climate"))}>${icon("climate", mdi("mdi:power"))}</div>`)
      : "") +
    (onCar ? carPicture("t-car", "climate", (P) => SEAT_ROLES.map((r, i) => seat(`t-s${i + 1}`, r, P.place(P.spots[r]))).join("")) : "") +
    (hasSeats && !onCar
      ? `<div class="seats" data-k="t-seats"><small>${U.seats}</small>` +
        `<div class="srow">${seat("t-s1", "seat_heater_front_left")}${seat("t-s2", "seat_heater_front_right")}</div>` +
        `<div class="srow">${seat("t-s3", "seat_heater_rear_left")}${seat("t-s4", "seat_heater_rear_center")}${seat("t-s5", "seat_heater_rear_right")}</div></div>`
      : "") +
    `<div class="tiles" data-k="t-tiles">` +
    (shown("defrost") ? tile("t-defrost", icon("defrost", mdi("mdi:car-defrost-front")), label("defrost", U.defrost), toggle("defrost"), (st("defrost") && st("defrost").state === "on" ? " active" : "") + busy("defrost")) : "") +
    (shown("windows") ? tile("t-vent", icon("windows", ICONS.vent), U.vent, toggle("windows"), (windowsOpen ? " active" : "") + busy("windows")) : "") +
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
  ha-card.studio { padding: 0; background: radial-gradient(120% 70% at 50% 30%, #26282c 0, #121314 70%); color: #fff; overflow: hidden; position: relative; }
  .cdlg { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,.55); }
  .cdlg .box { width: min(300px, 80%); background: #1f2125; border-radius: 18px; padding: 22px 20px 14px; text-align: center; color: #fff;
    box-shadow: 0 10px 40px rgba(0,0,0,.6); }
  .cdlg .box ha-icon { --mdc-icon-size: 34px; color: #f5a623; display: block; margin: 0 auto 8px; }
  .cdlg .box b { display: block; font-size: 17px; font-weight: 600; margin-bottom: 6px; }
  .cdlg .box p { margin: 0 0 18px; color: #a8abb0; font-size: 13.5px; }
  .cdlg .btns { display: flex; gap: 10px; }
  .cdlg button { flex: 1; padding: 11px 0; border: 0; border-radius: 12px; background: rgba(255,255,255,.08); color: #fff; font: inherit; font-size: 15px; cursor: pointer; }
  .cdlg button.go { background: #3e6ae1; font-weight: 600; }
  .cdlg button:focus { outline: none; }
  .cdlg button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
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
  .st .status .stale { color: #f5a623; }
  .st .tirewarn { display: flex; align-items: center; gap: 6px; margin-top: 6px; color: #f5a623; font-size: 13px; font-weight: 600; cursor: pointer; }
  .st .tirewarn ha-icon { --mdc-icon-size: 17px; flex: none; }
  .st .car .tp { position: absolute; translate: -50% 0; text-align: center; line-height: 1.2; white-space: nowrap; pointer-events: none; }
  .st .car .tp.above { translate: -50% -100%; }
  .st .tp b { display: block; font-size: 13px; font-weight: 600; }
  .st .tp small { display: block; font-size: 9px; color: #9b9ca0; }
  .st .tile.warn { color: #f5a623; }
  .st .tile.warn.active { color: #b46b00; }
  .st .tirebox { margin-top: 10px; padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,.06); }
  .st .tirebox h4 { margin: 0 0 8px; font-size: 12px; font-weight: 600; color: #9b9ca0; }
  .st .tg { display: grid; grid-template-columns: 1fr 40px 1fr; gap: 8px 12px; align-items: center; }
  .st .tg .wheels { grid-column: 2; grid-row: 1 / 3; height: 70px; border: 2px solid #5c5e62; border-radius: 16px; position: relative; }
  .st .tg .wheels::before { content: ""; position: absolute; left: 5px; right: 5px; top: 18px; height: 24px; border: 1px solid #5c5e62; border-radius: 6px; }
  .st .tc b { display: block; font-size: 16px; }
  .st .tc small { color: #9b9ca0; font-size: 11px; }
  .st .tc.l { text-align: right; }
  .st .low b, .st .low small { color: #f5a623; }
  .st .refresh { position: absolute; top: 4px; right: 0; color: #9b9ca0; padding: 6px; }
  .st .wake { position: absolute; top: 4px; right: 36px; color: #9b9ca0; padding: 6px; }
  .st .wake.asleep { color: #e6e6e6; }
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
  /* The name of an open trunk may rise over the 3D picture. */
  .st .car:has(> .r3d) { overflow: visible; }
  .st .car .pic { width: 100%; height: 100%; object-fit: cover; display: block; animation: td-in .9s cubic-bezier(.2,.8,.2,1); }
  @keyframes td-in { from { opacity: 0; translate: 6% 0; } }
  .st .car .car3d { position: absolute; inset: 0; width: 100%; height: 100%; animation: td-in .9s cubic-bezier(.2,.8,.2,1); }
  .st .hs { position: absolute; width: 0; height: 0; opacity: 0; transition: opacity .5s ease; pointer-events: none; }
  .st .hs.on { opacity: 1; }
  .st .hs i { position: absolute; left: -6px; top: -6px; width: 12px; height: 12px; border-radius: 50%; background: #3e6ae1;
    box-shadow: 0 0 0 0 rgba(62,106,225,.7); animation: td-ping 1.8s ease-out infinite; }
  .st .hs span { position: absolute; bottom: 14px; left: 50%; translate: -50% 0; white-space: nowrap; font-size: 12px; font-weight: 600;
    background: rgba(18,19,20,.82); padding: 4px 9px; border-radius: 12px; border: 1px solid rgba(255,255,255,.12); }
  .st .hs.left span { left: -14px; translate: 0 0; }
  .st .hs.right span { left: auto; right: -14px; translate: 0 0; }
  .st .hs.bare span { display: none; }
  .st .hs.green i { background: #30d158; animation-name: td-ping-g; }
  .st .hs.green span { color: #30d158; }
  .st .hs.plug i { background: #64d2ff; }
  @keyframes td-ping { 70% { box-shadow: 0 0 0 12px rgba(62,106,225,0); } 100% { box-shadow: 0 0 0 0 rgba(62,106,225,0); } }
  @keyframes td-ping-g { 0% { box-shadow: 0 0 0 0 rgba(48,209,88,.7); } 70% { box-shadow: 0 0 0 14px rgba(48,209,88,0); } 100% { box-shadow: 0 0 0 0 rgba(48,209,88,0); } }
  .st .rbs { display: flex; justify-content: space-around; margin: 0 0 14px; container-type: inline-size; }
  .st .rb { display: flex; flex-direction: column; align-items: center; cursor: pointer; }
  .st .ring { width: min(54px, 20cqw); height: min(54px, 20cqw); border-radius: 50%; display: flex; align-items: center; justify-content: center;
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
  .st .car .seat { position: absolute; transform: translate(-50%, -50%); padding: 3px 4px; gap: 2px; border-radius: 9px; background: none; }
  .st .car .seat ha-icon { --mdc-icon-size: 17px; }
  .st .car .seat .lv { gap: 2px; }
  .st .car .seat .lv i { width: 5px; height: 2px; }
  .st .seat ha-icon { --mdc-icon-size: 28px; transition: color .3s; }
  .st .seat .lv { display: flex; gap: 3px; }
  .st .seat .lv i { width: 7px; height: 3px; border-radius: 2px; background: #3a3b3e; transition: background .3s; }
  .st .seat.lv1 ha-icon, .st .seat.lv2 ha-icon, .st .seat.lv3 ha-icon { color: #ff6b3d; }
  .st .seat.lv1 .lv i:nth-child(-n+1), .st .seat.lv2 .lv i:nth-child(-n+2), .st .seat.lv3 .lv i { background: #ff6b3d; }
`;

// --- Card --------------------------------------------------------------------

const CSS = `
  :host { display: block; }
  ha-card { overflow: hidden; padding: 12px 16px 16px; display: block; }
  .note { padding: 8px 0; color: var(--secondary-text-color); }
`;

const esc = (t) =>
  String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const FAILED_PICTURES = new Set();

/** Integrations whose data only refreshes on a timer (and starts empty after a restart). */
const FLEET_FAMILY = ["tesla_fleet", "teslemetry", "tessie"];

const UNKNOWN = new Set(["unknown", "unavailable"]);

/** Roles that must never be shown from an old value: they say what the car is doing now. */
const LIVE_ROLES = new Set(["online", "asleep", "user_present", "shift_state", "speed"]);

/** "Last data 08:13", or with the day when it is not today. */
export function staleLabel(ms, language, label) {
  const lang = (language || "en").startsWith("it") ? "it" : "en";
  const when = new Date(ms);
  const time = when.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
  const day = when.toDateString() === new Date().toDateString()
    ? ""
    : when.toLocaleDateString(lang, { day: "numeric", month: "short" }) + " ";
  return `${label} ${day}${time}`;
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
    // `view` pins the card to one view (charge, controls, climate): no way back to the main one.
    this._fixed = CARD_VIEWS[this._config.view] && CARD_VIEWS[this._config.view] !== "main" ? CARD_VIEWS[this._config.view] : undefined;
    this._view = this._fixed;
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
    this._remember();
    // No car yet: the integration may still be starting, so ask again now and then.
    if (this._vehicle === undefined || (this._vehicle === null && now - (this._loadedAt || 0) > 30000)) this._load();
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
      const picked = pickVehicle(vehicles, this._config.vehicle);
      this._vehicle = picked ? cardVehicle(picked, this._config) : null;
      // The card config wins over the choice made in the integration options of the car.
      this._mode = styleMode(this._config.style || (this._vehicle && this._vehicle.style));
    } catch (err) {
      this._error = String(err && err.message ? err.message : err);
      this._vehicle = null;
    } finally {
      this._loading = false;
      this._loadedAt = Date.now();
    }
    this._signature = undefined;
    this._memory = undefined;
    this._remember();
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
    const ids = [...Object.values(v.entities), ...customButtons(this._config, "main").concat(customButtons(this._config, "controls")).map((b) => b.entity).filter(Boolean)];
    const signature =
      this._hass.language + "|" + this._mode + "|" + (this._view || "main") + "|" + Boolean(this._tiresOpen) + "|" +
      [...this._pending.keys(), ...this._fired].join(",") + "|" + ids.map((id) => {
        const s = this._hass.states[id];
        return s ? s.state + (s.last_updated || "") : "";
      }).join("|");
    if (signature === this._signature) return;
    this._signature = signature;

    this._renderCard(v);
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
  _send(entityId, expected, domain, service, data = {}, onDone = undefined) {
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
    Promise.resolve(this._hass.callService(domain, service, { entity_id: entityId, ...data })).then(
      () => onDone && onDone(true),
      () => {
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
        if (onDone) onDone(false);
      },
    );
  }

  /**
   * Remember the last real state of the car's entities. The page keeps its own
   * memory; the integration's (saved across restarts) is where it starts from.
   */
  _remember() {
    const v = this._vehicle;
    if (!v || !this._hass) return;
    if (!this._memory) {
      this._memory = new Map(Object.entries(v.last_known || {}));
    }
    // Only once the car has answered: before that some entities report made-up
    // values (Tesla Fleet: a front trunk "open" because there is no data).
    const probe = this._hass.states[v.entities.online || v.entities.battery_level];
    if (!probe || UNKNOWN.has(probe.state)) return;
    for (const id of new Set(Object.values(v.entities))) {
      const s = this._hass.states[id];
      if (s && !UNKNOWN.has(s.state)) {
        this._memory.set(id, { state: s.state, attributes: s.attributes, at: s.last_updated });
      }
    }
  }

  /**
   * Old values for entities that have none, but only while the car itself has
   * not answered yet (right after a restart, with the car asleep): then "unknown"
   * means "not read yet", not "no value". Sets ``this._stale`` to the newest time.
   */
  _oldStates() {
    const old = new Map();
    this._stale = null;
    const v = this._vehicle;
    if (!v || !this._hass || !this._memory || !this._memory.size) return old;
    const states = this._hass.states;
    const probe = states[v.entities.online || v.entities.battery_level];
    if (probe && !UNKNOWN.has(probe.state)) return old;
    let newest = 0;
    for (const [role, id] of Object.entries(v.entities)) {
      if (LIVE_ROLES.has(role)) continue;
      const live = states[id];
      const mem = this._memory.get(id);
      // Covers answer "open" when the car has not given any data: not to be believed.
      const made = id.startsWith("cover.") && live && !UNKNOWN.has(live.state);
      if (live && !UNKNOWN.has(live.state) && !made) continue;
      if (!mem) {
        if (made) old.set(id, { ...live, state: "unknown" });
        continue;
      }
      old.set(id, { entity_id: id, state: mem.state, attributes: mem.attributes, last_changed: mem.at, last_updated: mem.at, context: {} });
      newest = Math.max(newest, mem.at ? new Date(mem.at).getTime() : 0);
    }
    if (old.size && newest) this._stale = newest;
    return old;
  }

  /**
   * After the car was woken (or its data refreshed), read it now. Tesla Fleet,
   * Teslemetry and Tessie read on their own timer (Tesla Fleet every 10 minutes) and
   * waking the car does not start a read: Home Assistant is asked to. Tesla Custom has a button that
   * reads at once: it is pressed when the card takes its data from there while the
   * command came from another integration. When the wake command gave up (Fleet waits
   * about 30 seconds, the car may need longer) the reads are retried for a couple of minutes.
   */
  _readNow(buttonId, failed = false) {
    const v = this._vehicle;
    if (!v || !this._hass) return;
    const sources = v.sources || [];
    // The integration the pressed button belongs to, and the one the card reads from.
    let from = sources.find((x) => Object.values(x.entities).includes(buttonId));
    if (!from) {
      const platform = this._hass.entities && this._hass.entities[buttonId] && this._hass.entities[buttonId].platform;
      if (FLEET_FAMILY.includes(platform)) from = { source: platform, entities: v.entities };
    }
    const data = sources.find((x) => x.source === v.source);
    const targets = [];
    const add = (src) => {
      if (!src || targets.some((t) => t.src === src)) return;
      const e = src.entities;
      const probe = e.online || e.battery_level;
      if (FLEET_FAMILY.includes(src.source)) {
        const sensor = e.battery_level || Object.values(e).find((id) => id.startsWith("sensor."));
        if (sensor) targets.push({ src, probe, read: () => this._call("homeassistant", "update_entity", sensor), slow: false });
      } else if (src.source === "tesla_custom" && src !== from && e.refresh) {
        targets.push({ src, probe, read: () => this._call("button", "press", e.refresh), slow: true });
      }
    };
    add(from);
    add(data);
    if (!targets.length) return;
    if (!failed) {
      targets.forEach((t) => t.read());
      return;
    }
    const isOn = (t) => {
      const state = t.probe && this._hass.states[t.probe];
      return Boolean(state && state.state === "on");
    };
    let tries = 0;
    const poll = () => {
      if (tries >= 8 || (tries > 0 && targets.every(isOn))) return;
      tries++;
      // The button of Tesla Custom wakes the car and waits: only a couple of times.
      targets.filter((t) => !isOn(t) && (!t.slow || tries === 1 || tries === 4)).forEach((t) => t.read());
      setTimeout(poll, 15000);
    };
    setTimeout(poll, 10000);
  }

  _call(domain, service, entityId) {
    return Promise.resolve(this._hass.callService(domain, service, { entity_id: entityId })).catch(() => {});
  }

  /** The states as the card shows them: real ones, old ones for the missing and commands in flight. */
  _viewHass() {
    const old = this._oldStates();
    if (!this._pending.size && !old.size) return this._hass;
    const states = Object.create(this._hass.states);
    for (const [id, o] of old) states[id] = o;
    for (const [id, p] of this._pending) {
      const real = states[id];
      if (real) states[id] = { ...real, state: p.state };
    }
    const hass = Object.create(this._hass);
    hass.states = states;
    return hass;
  }

  _renderCard(v) {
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
      fixed: Boolean(this._fixed),
      T: CARD_TEXT[lang],
      fmt,
      pending: new Set(this._pending.keys()),
      fired: this._fired,
      stale: this._stale,
      tiresOpen: Boolean(this._tiresOpen),
      config: this._config,
    };
    const mode = this._mode;
    const carUrl = teslaImage(v.body, v.color);
    const use3d = mode === "solid" && !failed3d;
    const drawn = mode === "drawing" || mode === "solid" || FAILED_PICTURES.has(carUrl);
    // Only the view on screen, and the one it is sliding away from, get a car.
    const shown = new Set([ctx.view, this._leaving]);
    const pct = ([x, y]) => `left:${x}%;top:${y}%`;
    const picture = (name) => {
      if (!shown.has(name)) return null;
      if (use3d) {
        const side = VIEWS_3D[name] === "side";
        const opts = {
          model: model3d(v.body, this._config), color: v.color, interior: interior3d(this._config), view: VIEWS_3D[name], frunk: Boolean(s.frunk), trunk: Boolean(s.trunk),
          // The charging post stands beside the car seen from the side only.
          plugged: side && Boolean(s.plugged || s.charging), charging: side && Boolean(s.charging),
        };
        const got = this._picture3d(opts);
        if (!failed3d) {
          // The live car turns over the still picture of the main and charge views.
          const live = (name === "main" || name === "charger") && this._config.interactive_3d ? `<div class="live3d" data-k="${name}-live" data-live></div>` : "";
          return got && got.url
            ? { html: `<img class="pic r3d" src="${got.url}" alt="" draggable="false">${live}`, spots: got.spots, place: pct }
            : { html: `<div class="r3d-wait"></div>`, spots: drawnCar(v.body, v.color, DRAWN_VIEWS[name], s).spots, place: pct };
        }
      }
      if (!drawn) {
        return {
          html: `<img class="pic" src="${carUrl}" alt="" draggable="false" style="scale:${CAR_ZOOM}">`,
          spots: SPOTS[v.body] || SPOTS.model_y,
          place: spot,
        };
      }
      const car = drawnCar(v.body, v.color, DRAWN_VIEWS[name], s);
      return { html: car.html, spots: car.spots, place: pct };
    };
    const html = studioCard({
      ...ctx,
      U: STUDIO_TEXT[lang],
      L: strings(hass),
      name: this._config.name || v.name,
      drawn,
      picture,
    });
    const current = this.shadowRoot.querySelector(`ha-card.${mode} > .pe`);
    if (!current) {
      this.shadowRoot.innerHTML =
        `<style>${CSS}${BASE_CSS}${STUDIO_CSS}${DRAWN_CSS}</style>` +
        `<ha-card class="studio ${mode}" aria-label="${esc(v.name)}">${html}</ha-card>`;
    } else {
      const tpl = document.createElement("template");
      tpl.innerHTML = html;
      morph(current, tpl.content.firstElementChild);
    }
    this._mountLive(v, s);
  }

  /** The 3D picture of a car (cached); undefined while it is being drawn. */
  _picture3d(opts) {
    const key = [opts.model, opts.color, opts.interior, opts.view, opts.frunk, opts.trunk, opts.plugged, opts.charging].join("|");
    let got = PICTURES_3D.get(key);
    if (!got) {
      // One drawing per picture, however many cards wait for it.
      const promise = load3d()
        .then((m) => m.render({ ...opts, base: `${BASE_3D}models/`, version: VERSION }))
        .then((picture) => PICTURES_3D.set(key, picture))
        .catch((err) => {
          // No WebGL, or the model did not load: draw the car instead.
          if (!failed3d) console.warn("Tesla Dashboard: 3D style not available, drawing the car instead.", err);
          failed3d = true;
          PICTURES_3D.delete(key);
        });
      got = { promise };
      PICTURES_3D.set(key, got);
    }
    if (!got.promise) return got;
    this._waiting = this._waiting || new Set();
    if (!this._waiting.has(key)) {
      this._waiting.add(key);
      got.promise.finally(() => {
        this._waiting.delete(key);
        this._signature = undefined;
        this._render();
      });
    }
    return undefined;
  }

  /** The live 3D car of the view on screen (option interactive_3d), mounted once per view. */
  _mountLive(v, s) {
    const el = this.shadowRoot.querySelector(".view.active .live3d");
    const live = this._live;
    if (live && live.el === el) {
      if (live.ctl) live.ctl.update(liveState(s));
      return;
    }
    if (live) {
      live.dead = true;
      if (live.ctl) live.ctl.dispose();
      this._live = undefined;
    }
    if (!el) return;
    const mine = { el };
    this._live = mine;
    load3d()
      .then((m) =>
        m.mount(el, {
          base: `${BASE_3D}models/`, version: VERSION,
          model: model3d(v.body, this._config),
          color: v.color,
          interior: interior3d(this._config),
          ...liveState(s),
          // The marks of the car only make sense while it faces the usual way.
          onMove: (spots) => el.classList.toggle("turned", !spots),
        }),
      )
      .then((ctl) => {
        if (mine.dead) ctl.dispose();
        else mine.ctl = ctl;
      })
      .catch(() => {});
  }

  disconnectedCallback() {
    if (this._live) {
      this._live.dead = true;
      if (this._live.ctl) this._live.ctl.dispose();
      this._live = undefined;
    }
  }

  _act(act, confirmed = false) {
    const [kind, ...rest] = act.split(":");
    const entityId = rest.join(":");
    const hass = this._hass;
    const stateObj = hass.states[entityId];
    const domain = entityId.split(".")[0];
    if (kind === "custom") {
      this._custom(Number(entityId), confirmed);
      return;
    }
    // A command of the car: the card options may ask first or run another action.
    const role = ["toggle", "press", "select"].includes(kind) && this._roleOf(entityId);
    if (role) {
      const option = buttonOption(this._config, role);
      const shownState = stateObj && this._pending.has(entityId) ? { ...stateObj, state: this._pending.get(entityId).state } : stateObj;
      const target = kind === "toggle" && shownState && ["lock", "cover", "climate", "switch"].includes(domain) ? toggleTarget(shownState) : undefined;
      if (!confirmed && needsConfirm(role, option, target)) {
        const U = STUDIO_TEXT[(hass.language || "en").startsWith("it") ? "it" : "en"];
        this._ask(confirmText(role, option, target, U), () => this._act(act, true));
        return;
      }
      if (option.tap_action && option.tap_action.action) {
        this._runAction(option.tap_action, entityId);
        return;
      }
    }
    if (kind === "view") {
      this._leaving = this._view || "main";
      clearTimeout(this._leavingTimer);
      this._leavingTimer = setTimeout(() => {
        this._leaving = undefined;
        this._signature = undefined;
        this._render();
      }, 600);
      this._view = entityId;
      this._signature = undefined;
      this._render();
    } else if (kind === "tires") {
      this._tiresOpen = !this._tiresOpen;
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
      // Refresh data / wake: the car answers, so read its data at once.
      this._send(entityId, undefined, "button", "press", {}, (ok) => this._readNow(entityId, !ok));
    } else if (kind === "select" && stateObj) {
      const options = stateObj.attributes.options || [];
      const next = options.length ? options[(options.indexOf(stateObj.state) + 1) % options.length] : undefined;
      this._send(entityId, next, "select", "select_next", { cycle: true });
    } else if (kind === "toggle" && (domain === "button" || domain === "script")) {
      // A button chosen in the card options: pressing it is the command.
      this._send(entityId, undefined, domain, domain === "button" ? "press" : "turn_on");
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

  /** The button of the car an entity plays (the first one, when it plays more). */
  _roleOf(entityId) {
    const entities = (this._vehicle && this._vehicle.entities) || {};
    return Object.keys(BUTTON_ROLES).find((role) => entities[role] === entityId);
  }

  /** A button added in the card options: its action, after the question when it has one. */
  _custom(index, confirmed) {
    const b = (Array.isArray(this._config.custom_buttons) ? this._config.custom_buttons : [])[index];
    if (!b) return;
    if (!confirmed && b.confirm === true) {
      const U = STUDIO_TEXT[(this._hass.language || "en").startsWith("it") ? "it" : "en"];
      this._ask(b.confirm_text || U.askGeneric, () => this._custom(index, true), b.name);
      return;
    }
    const action = b.tap_action && b.tap_action.action ? b.tap_action : b.entity ? { action: "toggle" } : null;
    if (action) this._runAction(action, b.entity);
  }

  /** Run a Home Assistant action (the tap_action of the card options) through the frontend. */
  _runAction(action, entityId) {
    const tap = { ...action };
    delete tap.confirmation; // the card has already asked
    this.dispatchEvent(
      new CustomEvent("hass-action", {
        detail: { config: { entity: entityId, tap_action: tap }, action: "tap" },
        bubbles: true,
        composed: true,
      }),
    );
  }

  /** Ask inside the card before a command; nothing runs until "Confirm". */
  _ask(question, onYes, subtitle) {
    const card = this.shadowRoot && this.shadowRoot.querySelector("ha-card");
    if (!card) return;
    const old = card.querySelector(".cdlg");
    if (old) old.remove();
    const U = STUDIO_TEXT[(this._hass.language || "en").startsWith("it") ? "it" : "en"];
    const sub = subtitle || this._config.name || (this._vehicle && this._vehicle.name) || "";
    card.insertAdjacentHTML(
      "beforeend",
      `<div class="cdlg" role="alertdialog" aria-modal="true" aria-label="${esc(question)}"><div class="box">` +
        `<ha-icon icon="mdi:alert-outline"></ha-icon><b>${esc(question)}</b>${sub ? `<p>${esc(sub)}</p>` : ""}` +
        `<div class="btns"><button type="button" class="no">${esc(U.cancel)}</button>` +
        `<button type="button" class="go">${esc(U.ok)}</button></div></div></div>`,
    );
    const dialog = card.lastElementChild;
    dialog.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const yes = ev.target.closest && ev.target.closest(".go");
      if (yes || (ev.target.closest && ev.target.closest(".no")) || ev.target === dialog) {
        dialog.remove();
        if (yes) onYes();
      }
    });
    dialog.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") dialog.remove();
    });
    dialog.querySelector(".go").focus();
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

// --- Card options ------------------------------------------------------------

/** The buttons of the card and the entity domains that can play them. */
export const BUTTON_ROLES = {
  lock: ["lock"],
  climate: ["climate"],
  frunk: ["cover", "switch", "button", "script"],
  trunk: ["cover", "switch", "button", "script"],
  charge_port_door: ["cover", "switch", "button", "script"],
  charge_switch: ["switch"],
  charge_limit: ["number"],
  charge_current: ["number"],
  windows: ["cover", "switch", "button", "script"],
  defrost: ["switch", "button", "script"],
  flash_lights: ["button", "script"],
  honk: ["button", "script"],
  keyless_driving: ["button", "script"],
  refresh: ["button", "script"],
  wake: ["button", "script"],
  seat_heater_front_left: ["select"],
  seat_heater_front_right: ["select"],
  seat_heater_rear_left: ["select"],
  seat_heater_rear_center: ["select"],
  seat_heater_rear_right: ["select"],
};

/**
 * The card options of one button of the car: `buttons.<role>` is an entity id
 * (the old form) or { entity, hide, icon, name, confirm, confirm_text, tap_action }.
 */
export function buttonOption(config, role) {
  const raw = config && config.buttons && config.buttons[role];
  if (!raw) return {};
  return typeof raw === "string" ? { entity: raw } : raw;
}

// Commands that ask before running unless the card says `confirm: false`,
// and for which target state ("unlocked", "open"...; none for a plain button).
const RISKY = {
  lock: (target) => target === "unlocked",
  frunk: (target) => target !== "closed",
  trunk: (target) => target !== "closed",
  windows: (target) => target !== "closed",
  flash_lights: () => true,
  honk: () => true,
  keyless_driving: () => true,
};

/** Whether a command of the car asks first: the card option wins over the default. */
export function needsConfirm(role, option, target) {
  if (option && typeof option.confirm === "boolean") return option.confirm;
  const rule = RISKY[role];
  return Boolean(rule && rule(target));
}

/** The question of the confirmation of a command of the car. */
export function confirmText(role, option, target, U) {
  if (option && option.confirm_text) return option.confirm_text;
  const opening = target !== "closed" && target !== "locked";
  const asks = {
    lock: opening ? U.askUnlock : U.askLock,
    frunk: opening ? U.askFrunk : U.askFrunkClose,
    trunk: opening ? U.askTrunk : U.askTrunkClose,
    windows: opening ? U.askWindows : U.askWindowsClose,
    flash_lights: U.askFlash,
    honk: U.askHonk,
    keyless_driving: U.askKeyless,
  };
  return asks[role] || U.askGeneric;
}

/** The buttons added in the card options that go in a view ("main" or "controls"). */
export function customButtons(config, where) {
  const list = config && Array.isArray(config.custom_buttons) ? config.custom_buttons : [];
  return list
    .map((b, index) => ({ ...(b || {}), index }))
    .filter((b) => (b.name || b.icon || b.entity || b.tap_action) && (!b.show || [].concat(b.show).includes(where)));
}

// States that show a button of the card options as off.
const OFF_STATES = new Set(["off", "closed", "locked", "unavailable", "unknown", "idle", "standby", "not_home", "paused", "docked", ""]);

/** Whether the entity of a button of the card options is on (open, unlocked, at home...). */
export function isActive(stateObj) {
  if (!stateObj) return false;
  const state = String(stateObj.state);
  if (OFF_STATES.has(state)) return false;
  return Number.isNaN(Number(state)) ? true : Number(state) !== 0;
}

const SOURCE_NAMES = {
  tesla_fleet: "Tesla Fleet",
  teslemetry: "Teslemetry",
  tessie: "Tessie",
  tesla_custom: "Tesla Custom Integration",
  esphome: "ESPHome (Bluetooth)",
};

const EDITOR_TEXT = {
  it: {
    vehicle: "Auto",
    name: "Nome",
    title: "Titolo",
    vehicles: "Auto da mostrare (tutte se non scegli nulla)",
    columns: "Larghezza delle section",
    map_collapsed: "Mappa chiusa all'apertura",
    columnsAuto: "Automatica",
    columnsN: "{n} colonne",
    partsYaml: "Le parti di questa vista sono divise in più section: si cambiano da YAML.",
    parts: "Cosa mostrare (nell'ordine)",
    partsHelp: "Trascina per cambiare l'ordine. La mappa compare solo se l'auto ha una posizione.",
    partLabels: {
      heading: "Titolo",
      card: "Scheda completa",
      charge: "Ricarica",
      controls: "Comandi",
      climate: "Clima",
      map: "Mappa",
    },
    style: "Stile",
    view: "Vista",
    fullCard: "Scheda completa (con le quattro viste)",
    charge: "Solo ricarica",
    controls: "Solo comandi",
    climate: "Solo clima",
    source: "Dati da",
    commands: "Comandi da",
    buttons: "Pulsanti dell'auto",
    buttonsHelp: "Ogni pulsante usa l'entità della sorgente scelta; puoi cambiarla qui.",
    hidden: "nascosto",
    hide: "Nascondi",
    entity: "Entità",
    icon: "Icona",
    confirm: "Conferma",
    confirmDefault: "Predefinita",
    confirmAlways: "Sempre",
    confirmNever: "Mai",
    confirm_text: "Testo della conferma",
    tap_action: "Azione al tocco",
    tapHelp: "Vuota: il comando normale del pulsante.",
    custom_buttons: "Pulsanti personalizzati",
    customHelp: "Compaiono nella vista principale (al massimo sei tondi in tutto) e in Comandi.",
    stateEntity: "Entità per lo stato (facoltativa)",
    show: "Dove",
    showMain: "Vista principale",
    showControls: "Comandi",
    askFirst: "Chiedi conferma",
    asOptions: "Come nelle opzioni dell'auto",
    asCar: "Come impostata per l'auto",
    asEachCar: "Come impostata per ogni auto",
    auto: "Automatico (3D)",
    studio: "Studio (immagini del configuratore Tesla)",
    drawing: "Disegno",
    solid: "3D",
    model_3d: "Modello 3D",
    modelAuto: "Automatico (dal disegno dell'auto)",
    model3_highland: "Model 3 (2024+)",
    model3_classic: "Model 3 (2017–2023)",
    modely_classic: "Model Y (2020–2024)",
    interior_3d: "Colore degli interni",
    interiorAuto: "Quello del modello",
    interiorBlack: "Neri",
    interiorWhite: "Bianchi",
    interactive_3d: "3D interattivo (l'auto si gira col dito)",
    interactiveHelp: "Spento di norma: usa la scheda grafica mentre tocchi l'auto e può essere pesante sui dispositivi meno recenti.",
    sameSource: "Stessa sorgente dei dati",
    roles: {
      lock: "Serratura",
      climate: "Climatizzatore",
      frunk: "Frunk",
      trunk: "Bagagliaio",
      charge_port_door: "Sportello di ricarica",
      charge_switch: "Avvia e ferma la ricarica",
      charge_limit: "Limite di ricarica",
      charge_current: "Corrente di ricarica",
      windows: "Finestrini",
      defrost: "Sbrinamento",
      flash_lights: "Lampeggio",
      honk: "Clacson",
      keyless_driving: "Avvio senza chiave",
      refresh: "Aggiorna dati",
      wake: "Sveglia",
      seat_heater_front_left: "Sedile anteriore sinistro",
      seat_heater_front_right: "Sedile anteriore destro",
      seat_heater_rear_left: "Sedile posteriore sinistro",
      seat_heater_rear_center: "Sedile posteriore centrale",
      seat_heater_rear_right: "Sedile posteriore destro",
    },
  },
  en: {
    vehicle: "Car",
    name: "Name",
    title: "Title",
    vehicles: "Cars to show (all when none is chosen)",
    columns: "Width of the sections",
    map_collapsed: "Map collapsed on load",
    columnsAuto: "Automatic",
    columnsN: "{n} columns",
    partsYaml: "The parts of this view are split over several sections: change them in YAML.",
    parts: "What to show (in order)",
    partsHelp: "Drag to change the order. The map only shows when the car has a position.",
    partLabels: {
      heading: "Title",
      card: "Full card",
      charge: "Charge",
      controls: "Controls",
      climate: "Climate",
      map: "Map",
    },
    style: "Style",
    view: "View",
    fullCard: "Full card (all four views)",
    charge: "Charge only",
    controls: "Controls only",
    climate: "Climate only",
    source: "Data from",
    commands: "Commands from",
    buttons: "Buttons of the car",
    buttonsHelp: "Every button uses the entity of the chosen source; change it here.",
    hidden: "hidden",
    hide: "Hide",
    entity: "Entity",
    icon: "Icon",
    confirm: "Confirmation",
    confirmDefault: "Default",
    confirmAlways: "Always",
    confirmNever: "Never",
    confirm_text: "Confirmation text",
    tap_action: "Tap action",
    tapHelp: "Empty: the normal command of the button.",
    custom_buttons: "Custom buttons",
    customHelp: "They show in the main view (at most six round buttons in all) and in Controls.",
    stateEntity: "Entity for the state (optional)",
    show: "Where",
    showMain: "Main view",
    showControls: "Controls",
    askFirst: "Ask for confirmation",
    asOptions: "As in the car options",
    asCar: "As set for the car",
    asEachCar: "As set for each car",
    auto: "Automatic (3D)",
    studio: "Studio (Tesla configurator pictures)",
    drawing: "Drawing",
    solid: "3D",
    model_3d: "3D model",
    modelAuto: "Automatic (from the car's body)",
    model3_highland: "Model 3 (2024+)",
    model3_classic: "Model 3 (2017–2023)",
    modely_classic: "Model Y (2020–2024)",
    interior_3d: "Interior colour",
    interiorAuto: "The model's own",
    interiorBlack: "Black",
    interiorWhite: "White",
    interactive_3d: "Interactive 3D (turn the car with a finger)",
    interactiveHelp: "Off by default: it uses the graphics card while you touch the car and can be heavy on older devices.",
    sameSource: "Same source as the data",
    roles: {
      lock: "Lock",
      climate: "Climate",
      frunk: "Frunk",
      trunk: "Trunk",
      charge_port_door: "Charge port",
      charge_switch: "Start and stop charging",
      charge_limit: "Charge limit",
      charge_current: "Charge current",
      windows: "Windows",
      defrost: "Defrost",
      flash_lights: "Flash lights",
      honk: "Honk",
      keyless_driving: "Keyless driving",
      refresh: "Refresh data",
      wake: "Wake up",
      seat_heater_front_left: "Front left seat",
      seat_heater_front_right: "Front right seat",
      seat_heater_rear_left: "Rear left seat",
      seat_heater_rear_center: "Rear centre seat",
      seat_heater_rear_right: "Rear right seat",
    },
  },
};

/**
 * Form field that picks how the car is drawn. The drawing is no longer offered
 * (the 3D style draws it when 3D cannot run), but a card that has it keeps it.
 */
function styleField(T, option, current) {
  return {
    name: "style",
    selector: {
      select: {
        mode: "dropdown",
        options: [
          option("default", T.asOptions),
          option("auto", T.auto),
          option("studio", T.studio),
          option("3d", T.solid),
          ...(current === "drawing" ? [option("drawing", T.drawing)] : []),
        ],
      },
    },
  };
}

/** Fields of the 3D style: which model, the colour of its seats, and whether it turns. */
function solidFields(T, option) {
  return [
    {
      name: "model_3d",
      selector: {
        select: { mode: "dropdown", options: [option("auto", T.modelAuto), ...MODELS_3D.map((m) => option(m, T[m]))] },
      },
    },
    {
      name: "interior_3d",
      selector: {
        select: { mode: "dropdown", options: [option("auto", T.interiorAuto), option("black", T.interiorBlack), option("white", T.interiorWhite)] },
      },
    },
    { name: "interactive_3d", selector: { boolean: {} } },
  ];
}

/** Drop the 3D options a config does not need. */
function cleanSolid(cfg) {
  if (cfg.model_3d === "auto" || styleMode(cfg.style) !== "solid") delete cfg.model_3d;
  if (!INTERIORS_3D.includes(cfg.interior_3d) || styleMode(cfg.style) !== "solid") delete cfg.interior_3d;
  if (!cfg.interactive_3d || styleMode(cfg.style) !== "solid") delete cfg.interactive_3d;
}

/** The buttons as the card editor shows them: every role with its entity and options. */
export function editorButtons(config, defaults) {
  const out = {};
  for (const role of Object.keys(BUTTON_ROLES)) {
    const o = buttonOption(config, role);
    const item = { ...o, entity: o.entity || defaults[role] };
    item.confirm = o.confirm === true ? "always" : o.confirm === false ? "never" : "default";
    for (const k of Object.keys(item)) if (item[k] === undefined) delete item[k];
    out[role] = item;
  }
  return out;
}

/** The entity of every button: from the commands source, else the data source. */
export function buttonEntities(vehicle, commands) {
  const other = commands && (vehicle.sources || []).find((s) => s.source === commands);
  const out = {};
  for (const role of Object.keys(BUTTON_ROLES)) {
    const id = (other && other.entities[role]) || vehicle.entities[role];
    if (id) out[role] = id;
  }
  return out;
}

/** The car as a card shows it: buttons from the chosen source and the card overrides. */
/**
 * The car as seen from one source integration (the same car can come from
 * Tesla Fleet and from Tesla Custom). ESPHome only has a few roles, so it is
 * only used for commands, never as the source of the data. The position stays
 * the one chosen for the car.
 */
export function withSource(vehicle, source) {
  const other = source && source !== "esphome" && (vehicle.sources || []).find((x) => x.source === source);
  if (!other) return vehicle;
  const location = vehicle.entities && vehicle.entities.location;
  const entities = location ? { ...other.entities, location } : other.entities;
  return { ...vehicle, source: other.source, entities };
}

/**
 * The tracker to draw: the one of the car, or the fallback while the first has no
 * coordinates.
 */
export function liveTracker(states, entity, fallback) {
  const located = (id) => {
    const state = id && states && states[id];
    return Boolean(state && state.attributes && state.attributes.latitude != null);
  };
  return !located(entity) && located(fallback) ? fallback : entity;
}

export function cardVehicle(vehicle, config) {
  const cfg = config || {};
  vehicle = withSource(vehicle, cfg.source);
  const entities = { ...vehicle.entities, ...buttonEntities(vehicle, cfg.commands) };
  for (const role of Object.keys(cfg.buttons || {})) {
    const id = buttonOption(cfg, role).entity;
    if (BUTTON_ROLES[role] && id) entities[role] = id;
  }
  return { ...vehicle, entities };
}

/** Card editor: car, name, style, source of the commands and entity of every button. */
class TeslaDashboardCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
    this._update();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._vehicles) {
      this._vehicles = [];
      fetchVehicles(hass, true).then((v) => {
        this._vehicles = v;
        this._update();
      });
    }
    this._update();
  }

  _vehicle(config) {
    const v = pickVehicle(this._vehicles || [], config.vehicle);
    return v && withSource(v, config.source);
  }

  /** Values of the first fields of the form (the ones that are not about the commands). */
  _leadData(cfg) {
    return { style: cfg.style || "default", view: CARD_VIEWS[cfg.view] || "main", model_3d: cfg.model_3d || "auto", interior_3d: cfg.interior_3d || "auto", interactive_3d: Boolean(cfg.interactive_3d) };
  }

  /** The first fields of the form: the car, and what the card shows. */
  _leadFields(T, option) {
    return [
      {
        name: "vehicle",
        selector: { select: { mode: "dropdown", options: (this._vehicles || []).map((x) => option(x.entry_id, x.name)) } },
      },
      { name: "name", selector: { text: {} } },
      styleField(T, option, this._config.style),
      ...(styleMode(this._config.style) === "solid" ? solidFields(T, option) : []),
      {
        name: "view",
        selector: {
          select: {
            mode: "dropdown",
            options: [option("main", T.fullCard), option("charge", T.charge), option("controls", T.controls), option("climate", T.climate)],
          },
        },
      },
    ];
  }

  _update() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => this._changed(ev.detail.value));
      this.appendChild(this._form);
    }
    const T = EDITOR_TEXT[(this._hass.language || "en").startsWith("it") ? "it" : "en"];
    const cfg = this._config;
    const v = this._vehicle(cfg);
    const base = v && pickVehicle(this._vehicles || [], cfg.vehicle);
    const defaults = v ? buttonEntities(v, cfg.commands) : {};
    const sources = v ? (v.sources || []).filter((s) => s.source !== v.source) : [];
    // Where the data can come from: any source with the whole car (not ESPHome).
    const dataSources = v ? (v.sources || []).filter((s) => s.source !== "esphome") : [];
    const option = (value, label) => ({ value, label });
    this._form.hass = this._hass;
    this._form.data = {
      ...cfg,
      ...this._leadData(cfg),
      source: cfg.source || "default",
      commands: cfg.commands || "default",
      buttons: editorButtons(cfg, defaults),
      custom_buttons: Array.isArray(cfg.custom_buttons) ? cfg.custom_buttons : [],
    };
    this._form.schema = [
      ...this._leadFields(T, option),
      ...(v && dataSources.length > 1
        ? [
            {
              name: "source",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    // The source chosen for the car in its entry (Reconfigure).
                    option("default", `${T.asCar} (${SOURCE_NAMES[base.source] || base.source})`),
                    ...dataSources.map((x) => option(x.source, SOURCE_NAMES[x.source] || x.source)),
                  ],
                },
              },
            },
          ]
        : []),
      ...(v
        ? [
            {
              name: "commands",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    option("default", `${T.sameSource} (${SOURCE_NAMES[v.source] || v.source})`),
                    ...sources.map((s) => option(s.source, SOURCE_NAMES[s.source] || s.source)),
                  ],
                },
              },
            },
            {
              type: "expandable",
              name: "buttons",
              title: T.buttons,
              icon: "mdi:gesture-tap",
              schema: Object.entries(BUTTON_ROLES).map(([role, domains]) => ({
                type: "expandable",
                name: role,
                title: T.roles[role] + (buttonOption(cfg, role).hide ? ` · ${T.hidden}` : ""),
                schema: [
                  { name: "hide", selector: { boolean: {} } },
                  { name: "entity", selector: { entity: { filter: { domain: domains } } } },
                  { name: "icon", selector: { icon: {} } },
                  { name: "name", selector: { text: {} } },
                  {
                    name: "confirm",
                    selector: {
                      select: {
                        mode: "list",
                        options: [option("default", T.confirmDefault), option("always", T.confirmAlways), option("never", T.confirmNever)],
                      },
                    },
                  },
                  { name: "confirm_text", selector: { text: {} } },
                  { name: "tap_action", selector: { ui_action: {} } },
                ],
              })),
            },
          ]
        : []),
      {
        name: "custom_buttons",
        selector: {
          object: {
            multiple: true,
            label_field: "name",
            fields: {
              name: { label: T.name, required: true, selector: { text: {} } },
              icon: { label: T.icon, selector: { icon: {} } },
              tap_action: { label: T.tap_action, selector: { ui_action: {} } },
              entity: { label: T.stateEntity, selector: { entity: {} } },
              show: {
                label: T.show,
                selector: { select: { multiple: true, options: [option("main", T.showMain), option("controls", T.showControls)] } },
              },
              confirm: { label: T.askFirst, selector: { boolean: {} } },
              confirm_text: { label: T.confirm_text, selector: { text: {} } },
            },
          },
        },
      },
    ];
    this._form.computeLabel = (s) => T.roles[s.name] || T[s.name] || s.name;
    this._form.computeHelper = (s) =>
      ({ commands: T.buttonsHelp, parts: T.partsHelp, tap_action: T.tapHelp, custom_buttons: T.customHelp, interactive_3d: T.interactiveHelp })[s.name];
  }

  _changed(value) {
    const cfg = { ...value };
    if (cfg.style === "default") delete cfg.style;
    cleanSolid(cfg);
    if (cfg.commands === "default") delete cfg.commands;
    if (cfg.source === "default") delete cfg.source;
    if (cfg.view === "main") delete cfg.view;
    if (cfg.map_collapsed === true) delete cfg.map_collapsed; // the default
    const v = this._vehicle(cfg);
    const sameCar = cfg.vehicle === this._config.vehicle;
    // Keep only what differs from the defaults: an entity alone stays a plain entity id.
    const before = v ? buttonEntities(v, this._config.commands) : {};
    const defaults = v ? buttonEntities(v, cfg.commands) : {};
    const overrides = {};
    for (const role of Object.keys(BUTTON_ROLES)) {
      const shown = (sameCar && cfg.buttons && cfg.buttons[role]) || {};
      const old = sameCar ? buttonOption(this._config, role) : {};
      const entity = shown.entity && shown.entity !== before[role] ? shown.entity : old.entity;
      const item = {};
      if (entity && entity !== defaults[role]) item.entity = entity;
      if (shown.hide) item.hide = true;
      if (shown.icon) item.icon = shown.icon;
      if (shown.name) item.name = shown.name;
      if (shown.confirm === "always") item.confirm = true;
      if (shown.confirm === "never") item.confirm = false;
      if (shown.confirm_text) item.confirm_text = shown.confirm_text;
      if (shown.tap_action && shown.tap_action.action) item.tap_action = shown.tap_action;
      const keys = Object.keys(item);
      if (keys.length === 1 && item.entity) overrides[role] = item.entity;
      else if (keys.length) overrides[role] = item;
    }
    if (Object.keys(overrides).length) cfg.buttons = overrides;
    else delete cfg.buttons;
    const extra = (Array.isArray(cfg.custom_buttons) ? cfg.custom_buttons : [])
      .map((b) => Object.fromEntries(Object.entries(b || {}).filter(([, x]) => x !== "" && x != null && !(Array.isArray(x) && !x.length))))
      .filter((b) => Object.keys(b).length);
    if (extra.length) cfg.custom_buttons = extra;
    else delete cfg.custom_buttons;
    for (const k of Object.keys(cfg)) if (cfg[k] === "" || cfg[k] == null) delete cfg[k];
    this._config = cfg;
    this._update();
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
  }
}

// --- Strategies --------------------------------------------------------------

/** What a section of a car can hold; the default is one section with these three. */
export const SECTION_PARTS = ["heading", "card", "charge", "controls", "climate", "map"];
const DEFAULT_PARTS = ["heading", "card", "map"];

/**
 * Sections of the cars. `parts` says what goes in them and in which order: a
 * list of parts makes one section per car, a list of lists makes several
 * (for example [["heading", "card"], ["charge", "climate", "map"]]).
 */
export function sectionCards(v, parts, L, options = {}) {
  // `map_collapsed` is for the map card; the rest goes to the Tesla cards.
  const { map_collapsed: mapCollapsed, ...extra } = options;
  const cards = [];
  for (const part of [].concat(parts)) {
    if (part === "heading") {
      cards.push({ type: "heading", heading: v.name, heading_style: "title", icon: "mdi:car-electric" });
    } else if (part === "card") {
      cards.push({ type: "custom:tesla-dashboard-card", vehicle: v.entry_id, ...extra });
    } else if (part === "charge" || part === "controls" || part === "climate") {
      cards.push({ type: "custom:tesla-dashboard-card", vehicle: v.entry_id, view: part, ...extra });
    } else if (part === "map" && v.entities.location) {
      cards.push({
        type: "custom:tesla-dashboard-map-card",
        title: L.map,
        entity: v.entities.location,
        vehicle: v.entry_id,
        ...(typeof mapCollapsed === "boolean" ? { collapsed: mapCollapsed } : {}),
      });
    }
  }
  return cards;
}

export function vehicleSections(vehicles, L, config = {}) {
  let groups = Array.isArray(config.parts) && config.parts.length ? config.parts : DEFAULT_PARTS;
  if (!groups.some(Array.isArray)) groups = [groups];
  const span = Number(config.columns);
  const sections = [];
  for (const v of vehicles) {
    for (const group of groups) {
      const extra = {};
      if (config.commands) extra.commands = config.commands;
      if (config.source) extra.source = config.source;
      if (config.style && config.style !== "default") extra.style = config.style;
      if (config.model_3d) extra.model_3d = config.model_3d;
      if (config.interior_3d) extra.interior_3d = config.interior_3d;
      if (config.interactive_3d) extra.interactive_3d = true;
      if (typeof config.map_collapsed === "boolean") extra.map_collapsed = config.map_collapsed;
      const cards = sectionCards(v, group, L, extra);
      if (!cards.length) continue;
      sections.push({ type: "grid", ...(span >= 1 && span <= 4 ? { column_span: span } : {}), cards });
    }
  }
  return sections;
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
  };
  if (!vehicles.length) {
    view.sections = [{ type: "grid", cards: [{ type: "markdown", content: L.noVehicle }] }];
    return view;
  }
  view.sections = vehicleSections(vehicles, L, cfg);
  view.max_columns = Math.max(2, Math.min(4, view.sections.length));
  return view;
}

/** Editor of the dashboard and view strategies: title, cars, parts of each car's section. */
class TeslaViewEditor extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
    this._update();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._vehicles) {
      this._vehicles = [];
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
      this._form.addEventListener("value-changed", (ev) => this._changed(ev.detail.value));
      this.appendChild(this._form);
    }
    const T = EDITOR_TEXT[(this._hass.language || "en").startsWith("it") ? "it" : "en"];
    const option = (value, label) => ({ value, label });
    const cfg = this._config;
    const nested = Array.isArray(cfg.parts) && cfg.parts.some(Array.isArray);
    // Commands can come from any source integration one of the cars has.
    const sources = [...new Set(this._vehicles.flatMap((v) => (v.sources || []).map((x) => x.source)))];
    const dataSources = sources.filter((x) => x !== "esphome");
    this._form.hass = this._hass;
    this._form.data = {
      ...cfg,
      vehicles: cfg.vehicles || [],
      style: cfg.style || "default",
      model_3d: cfg.model_3d || "auto",
      interior_3d: cfg.interior_3d || "auto",
      interactive_3d: Boolean(cfg.interactive_3d),
      parts: nested ? DEFAULT_PARTS : cfg.parts || DEFAULT_PARTS,
      columns: String(cfg.columns || "auto"),
      map_collapsed: cfg.map_collapsed !== false,
      source: cfg.source || "default",
      commands: cfg.commands || "default",
    };
    this._form.schema = [
      { name: "title", selector: { text: {} } },
      {
        name: "vehicles",
        selector: {
          select: { multiple: true, mode: "list", options: this._vehicles.map((x) => option(x.entry_id, x.name)) },
        },
      },
      styleField(T, option, cfg.style),
      ...(styleMode(cfg.style) === "solid" ? solidFields(T, option) : []),
      ...(nested
        ? []
        : [
            {
              name: "parts",
              selector: {
                select: {
                  multiple: true,
                  reorder: true,
                  mode: "list",
                  options: SECTION_PARTS.map((p) => option(p, T.partLabels[p])),
                },
              },
            },
          ]),
      {
        name: "columns",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              option("auto", T.columnsAuto),
              ...[1, 2, 3, 4].map((n) => option(String(n), T.columnsN.replace("{n}", n))),
            ],
          },
        },
      },
      { name: "map_collapsed", selector: { boolean: {} } },
      ...(dataSources.length > 1
        ? [
            {
              name: "source",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [option("default", T.asEachCar), ...dataSources.map((x) => option(x, SOURCE_NAMES[x] || x))],
                },
              },
            },
          ]
        : []),
      {
        name: "commands",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              option("default", T.sameSource),
              ...sources.map((x) => option(x, SOURCE_NAMES[x] || x)),
            ],
          },
        },
      },
    ];
    this._form.computeLabel = (f) => T[f.name] || f.name;
    this._form.computeHelper = (f) =>
      ({ commands: T.buttonsHelp, parts: T.partsHelp, tap_action: T.tapHelp, custom_buttons: T.customHelp, interactive_3d: T.interactiveHelp })[f.name];
    this._nested = nested;
    this._yamlNote = nested ? T.partsYaml : "";
    if (!this._note) {
      this._note = document.createElement("p");
      this._note.style.cssText = "color:var(--secondary-text-color);margin:8px 0 0";
      this.appendChild(this._note);
    }
    this._note.textContent = this._yamlNote;
  }

  _changed(value) {
    const cfg = { ...value };
    if (cfg.style === "default") delete cfg.style;
    cleanSolid(cfg);
    if (cfg.columns === "auto") delete cfg.columns;
    else cfg.columns = Number(cfg.columns);
    if (cfg.map_collapsed === true) delete cfg.map_collapsed; // the default
    if (cfg.commands === "default") delete cfg.commands;
    if (cfg.source === "default") delete cfg.source;
    if (this._nested) cfg.parts = this._config.parts;
    for (const k of Object.keys(cfg)) {
      if (cfg[k] === "" || cfg[k] == null || (Array.isArray(cfg[k]) && !cfg[k].length)) delete cfg[k];
    }
    this._config = cfg;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
  }
}

class TeslaDashboardStrategy extends HTMLElement {
  static async getConfigElement() {
    return document.createElement("tesla-dashboard-view-editor");
  }

  static async generate(config, hass) {
    const view = await teslaView(hass, config);
    return { title: (config && config.title) || "Tesla", views: [view] };
  }
}

class TeslaViewStrategy extends HTMLElement {
  static async getConfigElement() {
    return document.createElement("tesla-dashboard-view-editor");
  }

  static async generate(config, hass) {
    return teslaView(hass, config);
  }
}

/** One section for one car, added from "Add section" in a sections view. */
class TeslaSectionStrategy extends HTMLElement {
  static getStubConfig() {
    return { type: "custom:tesla-dashboard" };
  }

  static async getConfigElement() {
    return document.createElement("tesla-dashboard-section-editor");
  }

  static async generate(config, hass) {
    const cfg = config || {};
    const L = strings(hass);
    let vehicles = [];
    try {
      vehicles = await fetchVehicles(hass, true);
    } catch (err) {
      // Not set up: the message below explains what to do.
    }
    const v = pickVehicle(vehicles, cfg.vehicle);
    if (!v) return { type: "grid", cards: [{ type: "markdown", content: L.noVehicle }] };
    const parts = Array.isArray(cfg.parts) && cfg.parts.length ? cfg.parts : DEFAULT_PARTS;
    const extra = {};
    if (cfg.commands) extra.commands = cfg.commands;
    if (cfg.source) extra.source = cfg.source;
    if (cfg.style && cfg.style !== "default") extra.style = cfg.style;
    if (cfg.model_3d) extra.model_3d = cfg.model_3d;
    if (cfg.interior_3d) extra.interior_3d = cfg.interior_3d;
    if (cfg.interactive_3d) extra.interactive_3d = true;
    if (cfg.buttons && Object.keys(cfg.buttons).length) extra.buttons = cfg.buttons;
    if (Array.isArray(cfg.custom_buttons) && cfg.custom_buttons.length) extra.custom_buttons = cfg.custom_buttons;
    if (typeof cfg.map_collapsed === "boolean") extra.map_collapsed = cfg.map_collapsed;
    return { type: "grid", cards: sectionCards(v, parts, L, extra) };
  }
}

/** Editor of that section: the car, what to show and in which order, and where the commands come from. */
class TeslaSectionEditor extends TeslaDashboardCardEditor {
  _leadData(cfg) {
    return {
      parts: cfg.parts || DEFAULT_PARTS,
      style: cfg.style || "default",
      model_3d: cfg.model_3d || "auto",
      interior_3d: cfg.interior_3d || "auto",
      interactive_3d: Boolean(cfg.interactive_3d),
      map_collapsed: cfg.map_collapsed !== false,
    };
  }

  _leadFields(T, option) {
    return [
      {
        name: "vehicle",
        selector: { select: { mode: "dropdown", options: (this._vehicles || []).map((x) => option(x.entry_id, x.name)) } },
      },
      styleField(T, option, this._config.style),
      ...(styleMode(this._config.style) === "solid" ? solidFields(T, option) : []),
      {
        name: "parts",
        selector: {
          select: {
            multiple: true,
            reorder: true,
            mode: "list",
            options: SECTION_PARTS.map((p) => option(p, T.partLabels[p])),
          },
        },
      },
      { name: "map_collapsed", selector: { boolean: {} } },
    ];
  }
}

// --- Map with a date and time range ------------------------------------------

const MAP_TEXT = {
  it: {
    title: "Posizione",
    today: "Oggi",
    yesterday: "Ieri",
    last24: "24 ore",
    week: "7 giorni",
    prevDay: "Giorno precedente",
    expand: "Mostra la mappa",
    collapse: "Nascondi la mappa",
    nextDay: "Giorno successivo",
    from: "Dal",
    to: "Al",
    points: "{n} posizioni",
    none: "Nessuna posizione nel periodo scelto.",
    loading: "Carico il percorso…",
    error: "Impossibile leggere la cronologia.",
    noLocation: "Questa auto non ha una posizione.",
    onlyNow: "Mappa semplice: mostra solo le ultime ore fino a ora.",
    since: "storico dal {date}",
  },
  en: {
    title: "Location",
    today: "Today",
    yesterday: "Yesterday",
    last24: "24 hours",
    week: "7 days",
    prevDay: "Previous day",
    expand: "Show the map",
    collapse: "Hide the map",
    nextDay: "Next day",
    from: "From",
    to: "To",
    points: "{n} positions",
    none: "No position in the chosen period.",
    loading: "Loading the route…",
    error: "Could not read the history.",
    noLocation: "This car has no location.",
    onlyNow: "Simple map: it only shows the last hours up to now.",
    since: "history from {date}",
  },
};

const MAP_PRESETS = ["today", "yesterday", "last24", "week"];
const MAP_COLOR = "#cc0000";

const pad2 = (n) => String(n).padStart(2, "0");

/** A Date as the value of an <input type="datetime-local"> (local time). */
export function toLocalInput(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * The range of a preset: `end` is null while it runs up to now (and is then
 * refreshed), a Date for a closed range such as "yesterday".
 */
export function mapRange(preset, now = new Date()) {
  const midnight = (back) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  switch (preset) {
    case "yesterday":
      return { start: midnight(1), end: midnight(0) };
    case "last24":
      return { start: new Date(now.getTime() - 24 * 3600000), end: null };
    case "week":
      return { start: new Date(now.getTime() - 7 * 24 * 3600000), end: null };
    default:
      return { start: midnight(0), end: null };
  }
}

/**
 * The range one step back (-1) or forward (+1). A range of about a day moves by
 * calendar days (landing on "today" or "yesterday" when it can); a longer one moves
 * by its own length. Returns null when it would go past now.
 */
export function shiftRange(range, dir, now = new Date()) {
  const day = (d, n = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const end = range.end || now;
  const span = end - range.start;
  if (span <= 26 * 3600000) {
    const target = day(range.start, dir);
    const today = day(now);
    if (target > today) return null;
    if (target.getTime() === today.getTime()) return { preset: "today", range: mapRange("today", now) };
    const preset = target.getTime() === day(now, -1).getTime() ? "yesterday" : "custom";
    return { preset, range: { start: target, end: day(target, 1) } };
  }
  const start = new Date(range.start.getTime() + dir * span);
  const stop = new Date(end.getTime() + dir * span);
  if (dir > 0 && range.end === null) return null;
  if (stop > now) return { preset: "custom", range: { start: new Date(now.getTime() - span), end: null } };
  return { preset: "custom", range: { start, end: stop } };
}

/** Positions from a history answer, without consecutive repeats. */
export function historyPoints(response, entityId) {
  const states = (response && response[entityId]) || [];
  const points = [];
  let last;
  for (const s of states) {
    const a = s.a || s.attributes;
    const lat = a && a.latitude;
    const lon = a && a.longitude;
    if (!lat || !lon) continue;
    const key = `${lat},${lon}`;
    if (key === last) continue;
    last = key;
    const when = s.lu ?? s.last_updated ?? s.lc ?? s.last_changed;
    const stamp = typeof when === "number" ? new Date(when * 1000) : new Date(when);
    points.push({ point: [lat, lon], timestamp: stamp });
  }
  return points;
}

const MAP_CSS = `
  :host { display: block; }
  ha-card { overflow: hidden; }
  .head { display: flex; align-items: center; justify-content: space-between; width: 100%; box-sizing: border-box;
    padding: 12px 16px; border: 0; background: transparent; font: inherit; font-size: 18px; font-weight: 600;
    color: var(--primary-text-color); cursor: pointer; text-align: left; }
  .head ha-icon { color: var(--secondary-text-color); transition: transform 0.2s; }
  ha-card.open .head { padding-bottom: 0; }
  ha-card.open .head ha-icon { transform: rotate(180deg); }
  .body { display: none; }
  ha-card.open .body { display: block; }
  .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 16px; }
  .chip { border: 1px solid var(--divider-color); background: transparent; color: var(--primary-text-color);
    border-radius: 16px; padding: 4px 12px; font: inherit; font-size: 13px; cursor: pointer; }
  .chip.nav { padding: 4px 10px; font-size: 15px; line-height: 1; }
  .chip:disabled { opacity: 0.35; cursor: default; }
  .chip.on { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
  .range { display: flex; flex-wrap: wrap; gap: 8px 14px; padding: 0 16px 10px; color: var(--secondary-text-color); font-size: 13px; }
  .range label { display: flex; align-items: center; gap: 6px; }
  input[type="datetime-local"] { font: inherit; font-size: 13px; color: var(--primary-text-color);
    background: var(--secondary-background-color); border: 1px solid var(--divider-color); border-radius: 8px; padding: 4px 8px; }
  .map { position: relative; height: var(--tesla-map-height, 340px); background: var(--secondary-background-color); }
  .map > * { position: absolute; inset: 0; width: 100%; height: 100%; }
  .status { padding: 8px 16px 12px; font-size: 13px; color: var(--secondary-text-color); min-height: 1.4em; }
`;

/**
 * A location map with a date and time range. Home Assistant's own map card can
 * only show "the last N hours up to now", so this card reads the history of the
 * car's tracker for the chosen range and hands the route to Home Assistant's map
 * element. If that element is not available it falls back to the standard map card.
 */
export class TeslaDashboardMapCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._preset = "today";
    this._range = mapRange("today");
    this._token = 0;
  }

  setConfig(config) {
    this._config = { default_zoom: 15, ...config };
    this._entity = config.entity;
    // Set when the card follows the tracker of a car (not one written by hand).
    this._chosen = undefined;
    this._spare = undefined;
    this._entryId = undefined;
    // Collapsed unless the config says `collapsed: false`.
    this._open = config.collapsed === false;
    this._built = false;
    if (this._hass) this._start();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this._map) this._map.hass = hass;
    if (this._fallback) this._fallback.hass = hass;
    if (first && this._config) this._start();
    else if (this._spare) this._follow();
  }

  getCardSize() {
    return this._open ? 7 : 1;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  connectedCallback() {
    this._timer = setInterval(() => {
      if (this._built && this._open && !this._range.end) this._load();
    }, 120000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  get _T() {
    return MAP_TEXT[((this._hass && this._hass.language) || "en").startsWith("it") ? "it" : "en"];
  }

  async _start() {
    if (!this._entity || !this._entryId) {
      try {
        const vehicles = await fetchVehicles(this._hass);
        const v =
          pickVehicle(vehicles, this._config.vehicle) ||
          vehicles.find((x) => x.entities && x.entities.location === this._entity);
        const location = v && v.entities && v.entities.location;
        this._entity = this._entity || location;
        if (location && this._entity === location) {
          this._chosen = location;
          this._spare = v.location_fallback;
          this._entity = liveTracker(this._hass.states, this._chosen, this._spare);
        }
        this._name = v && v.name;
        this._entryId = v && v.entry_id;
      } catch (err) {
        this._entity = undefined;
      }
    }
    this._build();
    if (!this._entity) {
      this._setStatus(this._T.noLocation);
      return;
    }
    // A collapsed map loads nothing until it is opened.
    if (this._open) this._load();
  }

  /** Switch tracker when the chosen one stops or starts giving a position. */
  _follow() {
    const entity = liveTracker(this._hass.states, this._chosen, this._spare);
    if (entity === this._entity) return;
    this._entity = entity;
    if (this._open) this._load();
  }

  _toggle() {
    this._open = !this._open;
    this._applyOpen();
    if (this._open) {
      this._load();
    } else {
      // Drop the map: it is built again, with the right size, when it opens.
      this._token++;
      this._map = undefined;
      this._fallback = undefined;
      const holder = this.shadowRoot.getElementById("map");
      if (holder) holder.innerHTML = "";
    }
  }

  _applyOpen() {
    const root = this.shadowRoot;
    const head = root.getElementById("toggle");
    head.setAttribute("aria-expanded", String(this._open));
    head.title = this._open ? this._T.collapse : this._T.expand;
    root.querySelector("ha-card").classList.toggle("open", this._open);
  }

  _build() {
    const T = this._T;
    const title = this._config.title || T.title;
    this.shadowRoot.innerHTML = `<style>${MAP_CSS}</style>
      <ha-card>
        <button class="head" id="toggle" aria-expanded="false" title="${this._open ? T.collapse : T.expand}">
          <span>${esc(title)}</span>
          <ha-icon icon="mdi:chevron-down"></ha-icon>
        </button>
        <div class="body">
        <div class="bar">
          <button class="chip nav" id="prev" title="${T.prevDay}" aria-label="${T.prevDay}">‹</button>
          ${MAP_PRESETS.map((p) => `<button class="chip" data-preset="${p}">${T[p]}</button>`).join("")}
          <button class="chip nav" id="next" title="${T.nextDay}" aria-label="${T.nextDay}">›</button>
        </div>
        <div class="range">
          <label>${T.from} <input type="datetime-local" id="from"></label>
          <label>${T.to} <input type="datetime-local" id="to"></label>
        </div>
        <div class="map" id="map"></div>
        <div class="status" id="status"></div>
        </div>
      </ha-card>`;
    const root = this.shadowRoot;
    root.getElementById("toggle").addEventListener("click", () => this._toggle());
    this._applyOpen();
    for (const [id, dir] of [["prev", -1], ["next", 1]]) {
      root.getElementById(id).addEventListener("click", () => {
        const step = shiftRange(this._range, dir);
        if (!step) return;
        this._preset = step.preset;
        this._range = step.range;
        this._load();
      });
    }
    root.querySelectorAll(".chip[data-preset]").forEach((b) =>
      b.addEventListener("click", () => {
        this._preset = b.dataset.preset;
        this._range = mapRange(this._preset);
        this._load();
      }),
    );
    // Browsers differ on when a date-time field reports a pick (on every segment, when the
    // picker closes, or only on blur), so listen to all of them and apply after a short pause.
    for (const [id, which] of [["from", "start"], ["to", "end"]]) {
      const input = root.getElementById(id);
      for (const type of ["input", "change", "blur"]) {
        input.addEventListener(type, () => this._queueEdit(which, input.value));
      }
    }
    this._map = undefined;
    this._fallback = undefined;
    this._built = true;
  }

  _queueEdit(which, value) {
    clearTimeout(this._editTimer);
    this._editTimer = setTimeout(() => this._edit(which, value), 600);
  }

  _edit(which, value) {
    const date = value ? new Date(value) : null;
    if (which === "start" && !date) return;
    const current = this._range[which];
    if (date && current && Math.abs(date - current) < 60000) return;
    if (!date && !current) return;
    // a "to" field left showing the current time is not an edit
    if (which === "end" && !current && date && Math.abs(date - new Date()) < 120000) return;
    this._preset = "custom";
    this._range = { ...this._range, [which]: date };
    if (this._range.end && this._range.end <= this._range.start) {
      // keep the range valid: the other end follows
      if (which === "start") this._range.end = null;
      else this._range.start = new Date(this._range.end.getTime() - 3600000);
    }
    this._load();
  }

  _setStatus(text) {
    const el = this.shadowRoot && this.shadowRoot.getElementById("status");
    if (el) el.textContent = text || "";
  }

  _syncControls() {
    const root = this.shadowRoot;
    root.querySelectorAll(".chip[data-preset]").forEach((b) => b.classList.toggle("on", b.dataset.preset === this._preset));
    root.getElementById("next").disabled = !shiftRange(this._range, 1);
    const end = this._range.end || new Date();
    const from = root.getElementById("from");
    const to = root.getElementById("to");
    // never overwrite the field the user is typing in
    if (root.activeElement !== from) from.value = toLocalInput(this._range.start);
    if (root.activeElement !== to) to.value = toLocalInput(end);
    from.max = to.max = toLocalInput(new Date());
  }

  async _haMap() {
    if (customElements.get("ha-map")) return true;
    try {
      const helpers = await window.loadCardHelpers();
      await helpers.createCardElement({ type: "map", entities: [{ entity: this._entity }] });
    } catch (err) {
      /* fall through to the wait below */
    }
    await Promise.race([customElements.whenDefined("ha-map"), new Promise((r) => setTimeout(r, 4000))]);
    return Boolean(customElements.get("ha-map"));
  }

  async _load() {
    if (!this._built || !this._entity) return;
    const token = ++this._token;
    const T = this._T;
    this._syncControls();
    this._setStatus(T.loading);
    const start = this._range.start;
    const end = this._range.end || new Date();
    let points = [];
    let oldest = null;
    try {
      // The integration keeps its own, thinned-out history that goes back much further
      // than the recorder; without it the recorder's history is read.
      const track = await this._track(start, end);
      if (track && track.enabled && track.oldest !== null) {
        oldest = track.oldest;
        points = track.points.map(([ts, lat, lon]) => ({ point: [lat, lon], timestamp: new Date(ts * 1000) }));
      } else {
        const response = await this._hass.callWS({
          type: "history/history_during_period",
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          entity_ids: [this._entity],
          include_start_time_state: true,
          significant_changes_only: false,
          minimal_response: false,
          no_attributes: false,
        });
        points = historyPoints(response, this._entity);
      }
    } catch (err) {
      if (token === this._token) this._setStatus(T.error);
      return;
    }
    if (token !== this._token) return;
    const haMap = await this._haMap();
    if (token !== this._token) return; // closed or changed while waiting
    if (haMap) {
      this._showRoute(points, end - start > 144 * 3600000);
      const fmt = (d) => d.toLocaleString(this._hass.language || undefined, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      let text = (points.length ? T.points.replace("{n}", points.length) : T.none) + `  ·  ${fmt(start)} → ${fmt(end)}`;
      if (oldest !== null && oldest * 1000 > start.getTime()) {
        text += `  ·  ${T.since.replace("{date}", new Date(oldest * 1000).toLocaleDateString(this._hass.language || undefined))}`;
      }
      this._setStatus(text);
    } else {
      this._showFallback(start);
      this._setStatus(T.onlyNow);
    }
  }

  async _track(start, end) {
    if (!this._entryId) return null;
    try {
      return await this._hass.callWS({
        type: "tesla_dashboard/track",
        entry_id: this._entryId,
        start: start.getTime() / 1000,
        end: end.getTime() / 1000,
        limit: 5000,
      });
    } catch (err) {
      return null; // an older integration without the history: read the recorder
    }
  }

  _showRoute(points, fullDatetime) {
    const holder = this.shadowRoot.getElementById("map");
    if (!this._map) {
      holder.innerHTML = "";
      this._map = document.createElement("ha-map");
      this._map.hass = this._hass;
      this._map.zoom = this._config.default_zoom;
      this._map.themeMode = this._config.theme_mode || "auto";
      this._map.zoomPosition = "topleft";
      holder.appendChild(this._map);
    }
    this._map.entities = [{ entity_id: this._entity, color: MAP_COLOR }];
    this._map.autoFit = true;
    this._map.paths = points.length
      ? [{ points, name: this._name || this._entity, fullDatetime, color: MAP_COLOR, gradualOpacity: 0.8 }]
      : [];
  }

  async _showFallback(start) {
    const holder = this.shadowRoot.getElementById("map");
    const hours = Math.max(1, Math.ceil((Date.now() - start.getTime()) / 3600000));
    try {
      const helpers = await window.loadCardHelpers();
      const card = await helpers.createCardElement({
        type: "map",
        entities: [{ entity: this._entity }],
        hours_to_show: hours,
        default_zoom: this._config.default_zoom,
        theme_mode: this._config.theme_mode || "auto",
      });
      card.hass = this._hass;
      this._fallback = card;
      holder.innerHTML = "";
      holder.appendChild(card);
    } catch (err) {
      this._setStatus(this._T.error);
    }
  }
}

// --- Registration ------------------------------------------------------------

if (typeof window !== "undefined" && typeof customElements !== "undefined") {
  const define = (name, cls) => {
    if (!customElements.get(name)) customElements.define(name, cls);
  };
  define("tesla-dashboard-card", TeslaDashboardCard);
  define("tesla-dashboard-card-editor", TeslaDashboardCardEditor);
  define("tesla-dashboard-map-card", TeslaDashboardMapCard);
  define("ll-strategy-dashboard-tesla-dashboard", TeslaDashboardStrategy);
  define("ll-strategy-view-tesla-dashboard", TeslaViewStrategy);
  define("ll-strategy-section-tesla-dashboard", TeslaSectionStrategy);
  define("tesla-dashboard-section-editor", TeslaSectionEditor);
  define("tesla-dashboard-view-editor", TeslaViewEditor);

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
  if (!window.customCards.some((c) => c.type === "tesla-dashboard-map-card")) {
    window.customCards.push({
      type: "tesla-dashboard-map-card",
      name: it ? "Tesla Dashboard – mappa" : "Tesla Dashboard – map",
      description: it
        ? "Posizione e percorso dell'auto, con selettore di data e ora (di default oggi)."
        : "Position and route of the car, with a date and time range (today by default).",
    });
  }
  window.customStrategies = window.customStrategies || [];
  const strategies = [
    [
      "dashboard",
      it
        ? "Una scheda per ogni auto, con mappa, pronta senza configurare nulla."
        : "One card per car, with a map, ready without any setup.",
    ],
    [
      "view",
      it ? "Una vista a sections con le tue Tesla." : "A sections view with your Teslas.",
    ],
    [
      "section",
      it
        ? "Una section per una Tesla: scegli l'auto e cosa mostrare (scheda, ricarica, clima, comandi, mappa)."
        : "A section for one Tesla: choose the car and what to show (card, charge, climate, controls, map).",
    ],
  ];
  for (const [strategyType, description] of strategies) {
    if (!window.customStrategies.some((c) => c.type === "tesla-dashboard" && c.strategyType === strategyType)) {
      window.customStrategies.push({ type: "tesla-dashboard", strategyType, name: "Tesla Dashboard", description });
    }
  }
  console.info(`%c TESLA-DASHBOARD %c ${VERSION} `, "background:#cc0000;color:#fff", "");
}
