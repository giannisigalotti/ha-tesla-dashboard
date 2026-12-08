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
 * Three styles: "photo" (the user's own pictures), "studio" (Tesla's
 * configurator pictures, loaded on the fly) and "drawing" (our own drawings,
 * coloured with the colour chosen in the integration options).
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

/** Marks of each view, in the coordinates of its art: [x, y]. */
const CAR_SPOTS = {
  threeQuarter: {
    model_3: { frunk: [255, 196], trunk: [505, 120], port: [516, 148] },
    model_y: { frunk: [250, 198], trunk: [498, 118], port: [510, 150] },
  },
  top: {
    // The marks of the lids sit on the edge of the car, so their labels do not cover the openings.
    model_3: { frunk: [236, 150], trunk: [236, 440], port: [80, 468], ...seatSpots(148) },
    model_y: { frunk: [236, 150], trunk: [236, 440], port: [80, 468], ...seatSpots(138) },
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

export const DRAWN_CSS = `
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
    swap(key, [[btn("Tesla_Back_Button.jpg"), true]], at("8%", "7%", { w: "3.125em", h: "3.125em" }), "view:main", " press");

  const pct = s.battery;
  const fill = pct == null ? "#333" : pct <= 10 ? "Red" : pct <= 25 ? "Yellow" : "Green";
  /** Battery bar, range and (main view) status in a row, so they never overlap. */
  const topLine = (key, left, status = "") =>
    `<div class="el topline" data-k="${key}" style="${at("2.6%", left, { center: false })}">` +
    `<div class="battery${s.charging ? " charging" : ""}${hide(E.battery_level)}"${act(E.battery_level ? `more:${E.battery_level}` : "")}>` +
    `<div style="width:${pct ?? 0}%;background-color:${fill}"></div></div>` +
    `<span class="range${hide(fmt("battery_range"))}">${esc(fmt("battery_range") || "")}</span>` +
    (status ? `<span class="bold">${esc(status)}</span>` : "") +
    `</div>`;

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
    topLine("m-top", "4.9%", s.status === "asleep" ? T.asleep : T.parked) +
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
    topLine("c-top", "68%") +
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
          at("40%", "58%", { w: "3.125em", h: "3.125em" }),
          toggle("climate"),
          " press" + busy("climate"),
        )
      : "") +
    label("t-target", target, at("42.5%", "73.7%"), "big") +
    (E.windows
      ? swap("t-vent", [[btn("Tesla_Vent_Windows_Button.jpg"), true]], at("41%", "90.5%", { w: "3.75em", h: "3.75em" }), toggle("windows"), " press" + busy("windows"))
      : "") +
    (E.defrost || E.windows
      ? swap(
          "t-defrost",
          [[btn("Tesla_Climate_Button_Defrost_Off_324.jpg"), true]],
          at("77%", "74.5%", { w: "13.125em", h: "9.375em" }),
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
  ha-card.photo { padding: 0; background: #161719; color: #fff; overflow: hidden; container-type: inline-size; }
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
  .pe .lbl { padding: .5em; white-space: nowrap; }
  .pe .row { padding: .625em 1em; }
  .pe .topline { display: flex; align-items: center; gap: .6em; white-space: nowrap; }
  .pe .topline .hide { display: none; }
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
  .pe .battery { flex: none; width: 2.8em; height: .94em; border-radius: .2em; cursor: pointer; background: #333; overflow: hidden; }
  .pe .battery div { height: 100%; border-radius: .2em; transition: width .8s ease; }
  .pe .pill { background: #fff; color: #000; border-radius: 1em; padding: .25em .875em; font-size: 90%; }
  .pe .cmd { width: 5em; height: 3.75em; background: #141613; color: #8a8a8d; display: flex;
    flex-direction: column; align-items: center; justify-content: center; gap: .25em; font-size: .875em; }
  .pe .cmd ha-icon { --mdc-icon-size: 1.8em; color: #8a8a8d; }
  .pe .slider { display: flex; align-items: center; gap: .75em; }
  .pe input[type=range] { flex: 1; width: 100%; accent-color: #3e6ae1; }
  .pe .number { background: rgba(255,255,255,.06); border-radius: .75em; padding: .5em .75em; box-sizing: border-box; }
  .pe .nhead { display: flex; align-items: center; gap: .6em; margin-bottom: .25em; }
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
  const { hass, v, s, view, T, U, fmt } = ctx;
  const E = v.entities;
  const st = (role) => (E[role] ? hass.states[E[role]] : undefined);
  const busy = (role) =>
    E[role] && ((ctx.pending && ctx.pending.has(E[role])) || (ctx.fired && ctx.fired.has(E[role]))) ? " pending" : "";
  const act = (a) => (a ? ` data-act="${a}"` : "");
  const toggle = (role) => (E[role] ? `toggle:${E[role]}` : "");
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
    carPicture("m-car", "main", (P) => openingSpots(P, "m")) +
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
    carPicture("c-car", "charger", (P) => portSpot(P, "c-port")) +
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
  const pill = (P, key, role, cls) =>
    E[role]
      ? `<div class="lidpill press${cls}${busy(role)}" data-k="${key}" style="${P.place(P.spots[role])}"${act(toggle(role))}>` +
        `<small>${role === "frunk" ? U.frunk : U.trunk}</small>${st(role) && st(role).state === "open" ? T.close : T.open}</div>`
      : "";
  const tile = (key, iconHtml, labelText, action, cls = "") =>
    `<div class="tile press${cls}" data-k="${key}"${act(action)}>${iconHtml}<span>${esc(labelText)}</span></div>`;
  const windowsOpen = Boolean(st("windows") && st("windows").state === "open");
  const controls =
    header("k-hd", T.controls) +
    carPicture("k-car", "controls", (P) => pill(P, "k-frunk", "frunk", " left") + pill(P, "k-trunk", "trunk", "") + portSpot(P, "k-port", " bare")) +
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
  const seat = (key, role, at = "") => {
    const seatState = st(role);
    if (!seatState) return `<div class="seat none" data-k="${key}"></div>`;
    const raw = String(seatState.state).toLowerCase();
    const level = SEAT_LEVELS[raw] ?? 0;
    return (
      `<div class="seat press lv${level}${raw.startsWith("auto") ? " auto" : ""}${busy(role)}" data-k="${key}"${at ? ` style="${at}"` : ""}${act(`select:${E[role]}`)}>` +
      mdi("mdi:car-seat-heater") +
      `<div class="lv"><i></i><i></i><i></i></div></div>`
    );
  };
  const hasSeats = SEAT_ROLES.some((r) => E[r]);
  // With our own drawing the seats are controlled on the car seen from above, like in the photo style.
  const onCar = Boolean(hasSeats && ctx.drawn);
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
    (onCar ? carPicture("t-car", "climate", (P) => SEAT_ROLES.map((r, i) => seat(`t-s${i + 1}`, r, P.place(P.spots[r]))).join("")) : "") +
    (hasSeats && !onCar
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
  .st .car .seat { position: absolute; transform: translate(-50%, -50%); padding: 3px 4px; gap: 2px; border-radius: 9px; background: rgba(18,19,22,.66); backdrop-filter: blur(4px); }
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
      const picked = pickVehicle(vehicles, this._config.vehicle);
      this._vehicle = picked ? cardVehicle(picked, this._config) : null;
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

    this._renderPhoto(v);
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
    if (mode === "studio" || mode === "drawing") {
      const carUrl = teslaImage(v.body, v.color);
      const drawn = mode === "drawing" || FAILED_PICTURES.has(carUrl);
      // Only the view on screen, and the one it is sliding away from, get a car.
      const shown = new Set([ctx.view, this._leaving]);
      const picture = (name) => {
        if (!shown.has(name)) return null;
        if (!drawn) {
          return {
            html: `<img class="pic" src="${carUrl}" alt="" draggable="false" style="scale:${CAR_ZOOM}">`,
            spots: SPOTS[v.body] || SPOTS.model_y,
            place: spot,
          };
        }
        const car = drawnCar(v.body, v.color, DRAWN_VIEWS[name], s);
        return { html: car.html, spots: car.spots, place: ([x, y]) => `left:${x}%;top:${y}%` };
      };
      html = studioCard({
        ...ctx,
        U: STUDIO_TEXT[lang],
        L: strings(hass),
        name: this._config.name || v.name,
        drawn,
        picture,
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
        `<style>${CSS}${PHOTO_CSS}${mode === "photo" ? "" : STUDIO_CSS + DRAWN_CSS}</style>` +
        `<ha-card class="${mode === "photo" ? "photo" : "studio"} ${mode}" aria-label="${esc(v.name)}">${html}</ha-card>`;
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
  charge_limit: ["number"],
  charge_current: ["number"],
  windows: ["cover", "switch", "button", "script"],
  defrost: ["switch", "button", "script"],
  flash_lights: ["button", "script"],
  honk: ["button", "script"],
  keyless_driving: ["button", "script"],
  refresh: ["button", "script"],
  seat_heater_front_left: ["select"],
  seat_heater_front_right: ["select"],
  seat_heater_rear_left: ["select"],
  seat_heater_rear_center: ["select"],
  seat_heater_rear_right: ["select"],
};

const SOURCE_NAMES = {
  tesla_fleet: "Tesla Fleet",
  teslemetry: "Teslemetry",
  tessie: "Tessie",
  tesla_custom: "Tesla Custom Integration",
};

const EDITOR_TEXT = {
  it: {
    vehicle: "Auto",
    name: "Nome",
    style: "Stile",
    commands: "Comandi da",
    buttons: "Pulsanti",
    buttonsHelp: "Ogni pulsante usa l'entità della sorgente scelta; puoi cambiarla qui.",
    asOptions: "Come nelle opzioni dell'auto",
    auto: "Automatico (foto se ci sono, altrimenti studio)",
    photo: "Foto (le tue immagini)",
    studio: "Studio (immagini del configuratore Tesla)",
    drawing: "Disegno",
    sameSource: "Stessa sorgente dei dati",
    roles: {
      lock: "Serratura",
      climate: "Climatizzatore",
      frunk: "Frunk",
      trunk: "Bagagliaio",
      charge_port_door: "Sportello di ricarica",
      charge_limit: "Limite di ricarica",
      charge_current: "Corrente di ricarica",
      windows: "Finestrini",
      defrost: "Sbrinamento",
      flash_lights: "Lampeggio",
      honk: "Clacson",
      keyless_driving: "Avvio senza chiave",
      refresh: "Aggiorna dati",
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
    style: "Style",
    commands: "Commands from",
    buttons: "Buttons",
    buttonsHelp: "Every button uses the entity of the chosen source; change it here.",
    asOptions: "As in the car options",
    auto: "Automatic (photos when there, studio otherwise)",
    photo: "Photo (your own pictures)",
    studio: "Studio (Tesla configurator pictures)",
    drawing: "Drawing",
    sameSource: "Same source as the data",
    roles: {
      lock: "Lock",
      climate: "Climate",
      frunk: "Frunk",
      trunk: "Trunk",
      charge_port_door: "Charge port",
      charge_limit: "Charge limit",
      charge_current: "Charge current",
      windows: "Windows",
      defrost: "Defrost",
      flash_lights: "Flash lights",
      honk: "Honk",
      keyless_driving: "Keyless driving",
      refresh: "Refresh data",
      seat_heater_front_left: "Front left seat",
      seat_heater_front_right: "Front right seat",
      seat_heater_rear_left: "Rear left seat",
      seat_heater_rear_center: "Rear centre seat",
      seat_heater_rear_right: "Rear right seat",
    },
  },
};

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
export function cardVehicle(vehicle, config) {
  const cfg = config || {};
  const entities = { ...vehicle.entities, ...buttonEntities(vehicle, cfg.commands) };
  for (const [role, id] of Object.entries(cfg.buttons || {})) {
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
    return pickVehicle(this._vehicles || [], config.vehicle);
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
    const defaults = v ? buttonEntities(v, cfg.commands) : {};
    const sources = v ? (v.sources || []).filter((s) => s.source !== v.source) : [];
    const option = (value, label) => ({ value, label });
    this._form.hass = this._hass;
    this._form.data = {
      ...cfg,
      style: cfg.style || "default",
      commands: cfg.commands || "default",
      buttons: { ...defaults, ...(cfg.buttons || {}) },
    };
    this._form.schema = [
      {
        name: "vehicle",
        selector: { select: { mode: "dropdown", options: (this._vehicles || []).map((x) => option(x.entry_id, x.name)) } },
      },
      { name: "name", selector: { text: {} } },
      {
        name: "style",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              option("default", T.asOptions),
              option("auto", T.auto),
              option("photo", T.photo),
              option("studio", T.studio),
              option("drawing", T.drawing),
            ],
          },
        },
      },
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
              schema: Object.entries(BUTTON_ROLES).map(([role, domains]) => ({
                name: role,
                selector: { entity: { filter: { domain: domains } } },
              })),
            },
          ]
        : []),
    ];
    this._form.computeLabel = (s) => T.roles[s.name] || T[s.name] || s.name;
    this._form.computeHelper = (s) => (s.name === "commands" ? T.buttonsHelp : undefined);
  }

  _changed(value) {
    const cfg = { ...value };
    if (cfg.style === "default") delete cfg.style;
    if (cfg.commands === "default") delete cfg.commands;
    const v = this._vehicle(cfg);
    const sameCar = cfg.vehicle === this._config.vehicle;
    // Keep only the buttons that differ from the source defaults.
    const before = v ? buttonEntities(v, this._config.commands) : {};
    const defaults = v ? buttonEntities(v, cfg.commands) : {};
    const overrides = {};
    for (const [role, id] of Object.entries((sameCar && cfg.buttons) || {})) {
      const chosen = id && id !== before[role] ? id : (this._config.buttons || {})[role];
      if (chosen && chosen !== defaults[role]) overrides[role] = chosen;
    }
    if (Object.keys(overrides).length) cfg.buttons = overrides;
    else delete cfg.buttons;
    for (const k of Object.keys(cfg)) if (cfg[k] === "" || cfg[k] == null) delete cfg[k];
    this._config = cfg;
    this._update();
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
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
