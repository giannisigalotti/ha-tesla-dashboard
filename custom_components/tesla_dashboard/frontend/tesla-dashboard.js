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
 * configurator pictures, loaded on the fly) and "drawing" (our own 3D drawings,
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
// not load. Each car is a small 3D model made of cross-sections along its
// length (millimetres: x from the front bumper backwards, y to the right, z
// up), seen by three cameras (front 3/4, side, rear 3/4) and shaded in the
// colour of the car. Frunk and trunk open in 3D: both positions are in the
// picture and CSS fades from one to the other, like the charge port and cable.

export const MODELS = {
  model_3: {
    length: 4694,
    axles: [830, 3705],
    wheel: 334,
    tread: 235,
    track: 1580,
    // [x, value] along the length: centre line of the top (hood, glass, trunk),
    // top of the front wings, beltline (where the side meets the glass or the
    // hood), bottom, half width and half width of the top.
    top: [[0, 575], [40, 628], [80, 662], [161, 698], [241, 732], [322, 762], [402, 794], [482, 820], [563, 840], [643, 854], [724, 868], [804, 878], [884, 890], [965, 902], [1045, 915], [1125, 935], [1206, 990], [1286, 1033], [1367, 1075], [1447, 1118], [1527, 1157], [1608, 1191], [1688, 1229], [1769, 1260], [1849, 1290], [1929, 1319], [2010, 1345], [2090, 1362], [2171, 1383], [2251, 1396], [2412, 1421], [2573, 1435], [2733, 1443], [2894, 1443], [3055, 1439], [3216, 1426], [3376, 1404], [3537, 1379], [3698, 1345], [3859, 1298], [4020, 1247], [4180, 1191], [4341, 1136], [4502, 1089], [4582, 1075], [4625, 1062], [4652, 1010], [4676, 900], [4694, 720]],
    crown: [[0, 610], [80, 690], [161, 724], [241, 760], [322, 790], [402, 823], [482, 849], [563, 870], [643, 884], [724, 899], [804, 909], [884, 921], [965, 934], [1045, 946], [1125, 952], [1300, 958]],
    belt: [[0, 540], [40, 590], [80, 622], [241, 690], [402, 752], [563, 800], [724, 830], [884, 852], [1045, 876], [1125, 890], [1300, 912], [1950, 931], [2400, 956], [3000, 995], [3600, 1040], [3900, 1058], [4180, 1060], [4502, 1040], [4582, 1030], [4625, 1012], [4652, 965], [4676, 880], [4694, 700]],
    bottom: [[0, 470], [30, 375], [80, 295], [160, 215], [400, 178], [830, 152], [2300, 140], [3705, 152], [4300, 200], [4453, 248], [4600, 300], [4660, 380], [4694, 480]],
    width: [[0, 380], [40, 600], [120, 745], [250, 845], [450, 905], [650, 921], [1300, 925], [3500, 925], [4150, 920], [4450, 895], [4600, 845], [4664, 770], [4694, 680]],
    roof: [[0, 300], [150, 640], [700, 720], [1125, 730], [1600, 660], [2400, 610], [3000, 610], [3600, 640], [4150, 700], [4400, 700], [4600, 650], [4694, 500]],
    cowl: 1125,
    glassEnd: 4150,
    hood: [250, 1125],
    deck: { from: 4150, corner: 4600, above: 640, angle: 50 },
    port: [4545, 905],
    doors: [1290, 2470, 3330],
    // Side windows [front edge at the belt, front edge at the top, back edge at
    // the belt, back edge at the top]: front door, rear door, rear quarter.
    glass: { front: [1330, 2130, 2440, 2400], rear: [2520, 2490, 3570, 3380], quarter: [3650, 3570, 3860, 3780] },
    roofEnd: 3420,
    // Seats: x of the hip of the front and rear seat, height of the headrests.
    seats: [2150, 3230, 1230],
    // Headlight: inner and outer end on the front, back end on the wing.
    lamp: [420, 610, 640],
    // Lower intake: half width, bottom and top.
    intake: [560, 330, 385],
    rim: 0.72,
  },
  model_y: {
    length: 4751,
    axles: [895, 3785],
    wheel: 356,
    tread: 255,
    track: 1636,
    top: [[0, 668], [80, 752], [240, 822], [480, 892], [720, 937], [960, 972], [1150, 1010], [1300, 1100], [1500, 1225], [1750, 1380], [2050, 1540], [2350, 1600], [2700, 1624], [3000, 1616], [3300, 1595], [3600, 1556], [3900, 1492], [4200, 1400], [4450, 1300], [4560, 1250], [4620, 1222], [4672, 1150], [4712, 1030], [4751, 790]],
    crown: [[0, 690], [80, 778], [240, 848], [480, 918], [720, 963], [960, 996], [1150, 1028], [1300, 1036]],
    belt: [[0, 628], [80, 712], [240, 780], [480, 848], [720, 893], [960, 926], [1150, 958], [1300, 985], [2000, 995], [3000, 1030], [3800, 1075], [4200, 1105], [4450, 1124], [4600, 1108], [4672, 1060], [4712, 975], [4751, 730]],
    bottom: [[0, 500], [60, 360], [150, 262], [400, 218], [895, 182], [2300, 168], [3785, 182], [4300, 232], [4500, 292], [4660, 400], [4751, 520]],
    width: [[0, 400], [40, 620], [120, 775], [250, 875], [450, 935], [700, 955], [1300, 960], [3500, 962], [4200, 955], [4450, 930], [4620, 875], [4710, 800], [4751, 700]],
    roof: [[0, 320], [150, 660], [700, 750], [1150, 770], [1700, 690], [2500, 655], [3300, 655], [3900, 668], [4460, 690], [4620, 660], [4751, 520]],
    cowl: 1150,
    glassEnd: 4430,
    hood: [270, 1150],
    deck: { from: 3350, corner: 4560, above: 600, angle: 72 },
    port: [4590, 985],
    doors: [1330, 2500, 3390],
    glass: { front: [1380, 2230, 2520, 2480], rear: [2590, 2560, 3620, 3430], quarter: [3700, 3640, 4260, 4020] },
    roofEnd: 3950,
    seats: [2200, 3300, 1270],
    lamp: [440, 640, 660],
    intake: [600, 380, 440],
    rim: 0.7,
  },
};

/** Smooth curve through [x, y] points, without overshoot (monotone cubic). */
function smoothCurve(points) {
  const n = points.length;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m = [d[0]];
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1]
    );
  };
}

const SUB = 2; // points of a section between two of its control points
const SHOULDER = 4 * SUB; // index of the shoulder: above it, the glass or the hood
const CROWN = 6 * SUB; // index of the top of the front wings: the hood is inside
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

/** Catmull-Rom through the control points of a section, SUB points per span. */
function spline(ctrl) {
  const out = [];
  const n = ctrl.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = ctrl[i - 1] || [2 * ctrl[0][0] - ctrl[1][0], 2 * ctrl[0][1] - ctrl[1][1]];
    const [p1, p2] = [ctrl[i], ctrl[i + 1]];
    const p3 = ctrl[i + 2] || [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    for (let k = 0; k < SUB; k++) {
      const t = k / SUB;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push(
        [0, 1].map(
          (c) =>
            0.5 *
            (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3),
        ),
      );
    }
  }
  out.push(ctrl[n - 1]);
  return out;
}

const MODEL_CACHE = new Map();

function carModel(body) {
  const key = MODELS[body] ? body : "model_y";
  if (MODEL_CACHE.has(key)) return MODEL_CACHE.get(key);
  const spec = MODELS[key];
  const f = {};
  for (const k of ["top", "crown", "belt", "bottom", "width", "roof"]) f[k] = smoothCurve(spec[k]);
  const smoothstep = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const sections = new Map();
  /**
   * Points [half width, height] of the section at x, from the bottom to the
   * centre of the top. In front of the windscreen the wings rise above the
   * hood (their crown); further back the top is the glass house.
   */
  const section = (x) => {
    const k = Math.round(x);
    if (sections.has(k)) return sections.get(k);
    const w = f.width(k);
    const zb = f.bottom(k);
    const zs = f.belt(k);
    const zt = Math.max(f.top(k), zs + 24);
    const rw = Math.min(f.roof(k), w * 0.95);
    const hs = zs - zb;
    const hu = zt - zs;
    const ws = w * 0.94;
    const hood = 1 - smoothstep(spec.cowl - 140, spec.cowl + 220, k);
    const crown = Math.max(zt + 8, f.crown(Math.min(k, spec.cowl + 175)));
    const glass = [
      [ws + (rw - ws) * 0.55, zs + 0.42 * hu],
      [rw, zt - 0.1 * hu],
      [rw * 0.55, zt - 0.015 * hu],
      [0, zt],
    ];
    const wings = [
      [w * 0.885, zs + 0.7 * (crown - zs)],
      [w * 0.74, crown],
      [w * 0.42, zt + 0.12 * (crown - zt)],
      [0, zt],
    ];
    const upper = glass.map((g, i) => [g[0] + (wings[i][0] - g[0]) * hood, g[1] + (wings[i][1] - g[1]) * hood]);
    const pts = spline([
      [w * 0.86, zb],
      [w * 0.968, zb + 0.1 * hs],
      [w, zb + 0.46 * hs],
      [w * 0.982, zb + 0.82 * hs],
      [ws, zs],
      ...upper,
    ]);
    sections.set(k, pts);
    return pts;
  };
  /** Half width of the body at x and height z (0 above the roof). */
  const sideY = (x, z) => {
    const s = section(x);
    if (z <= s[0][1]) return s[0][0];
    for (let j = 0; j < s.length - 1; j++) {
      const [y0, z0] = s[j];
      const [y1, z1] = s[j + 1];
      if (z <= z1 && z1 > z0) return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
    }
    return 0;
  };
  /** Point of the front (or rear) of the car at a lateral offset y and height z. */
  const endPoint = (rear, y, z) => {
    const L = spec.length;
    const ay = Math.abs(y);
    const edge = rear ? L : 0;
    if (ay <= sideY(edge, z)) return [edge, y, z];
    let lo = rear ? L - 1400 : 0;
    let hi = rear ? L : 1400;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      const wide = sideY(mid, z) >= ay;
      if (rear ? wide : !wide) lo = mid;
      else hi = mid;
    }
    return [(lo + hi) / 2, y, z];
  };
  const model = { ...spec, key, f, section, sideY, endPoint };
  MODEL_CACHE.set(key, model);
  return model;
}

/**
 * A point on the left side of the car (y < 0):
 *   ["s", x, z]  on the side at x and height z
 *   ["f", y, z]  on the front, y from the centre (negative: left)
 *   ["r", y, z]  on the rear
 *   ["j", x, j]  on the section at x, at its point j (0 bottom ... top centre)
 */
function surfacePoint(m, p) {
  const [kind, a, b] = p;
  if (kind === "s") return [a, -m.sideY(a, b), b];
  if (kind === "f") return m.endPoint(false, a, b);
  if (kind === "r") return m.endPoint(true, a, b);
  const s = m.section(a);
  const j = Math.max(0, Math.min(s.length - 1, b));
  const j0 = Math.floor(j);
  const j1 = Math.min(s.length - 1, j0 + 1);
  const t = j - j0;
  return [a, -(s[j0][0] + (s[j1][0] - s[j0][0]) * t), s[j0][1] + (s[j1][1] - s[j0][1]) * t];
}

const mirrorY = (p) => [p[0], -p[1], p[2]];

/** Point inside the car near p, to tell the outside of a surface. */
function insidePoint(m, p) {
  const x = Math.min(m.length - 450, Math.max(450, p[0]));
  return [x, 0, (m.f.bottom(x) + m.f.top(x)) / 2];
}

/** Normal of a polygon (Newell), turned outwards. */
function outerNormal(m, pts) {
  let n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    n = add(n, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]);
  }
  n = unit(n);
  const c = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
  return dot(n, sub(c, insidePoint(m, c))) < 0 ? mul(n, -1) : n;
}

/** Turn a point around a lateral axis (a hinge) at [x, z] by an angle in degrees. */
function hinge(p, [hx, hz], deg) {
  const a = (deg * Math.PI) / 180;
  const dx = p[0] - hx;
  const dz = p[2] - hz;
  return [hx + dx * Math.cos(a) - dz * Math.sin(a), p[1], hz + dx * Math.sin(a) + dz * Math.cos(a)];
}

export const CAMERAS = {
  front: { az: 26, el: 6, end: -1, dist: 10000 },
  side: { az: 0, el: 5, end: -1 },
  rear: { az: 36, el: 8, end: 1, dist: 10000 },
};

function camera(m, name) {
  const c = CAMERAS[name] || CAMERAS.front;
  const a = (c.az * Math.PI) / 180;
  const e = (c.el * Math.PI) / 180;
  const target = [m.length / 2, 0, 640];
  const toEye = [c.end * Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)];
  const eye = add(target, mul(toEye, c.dist || 16000));
  const fwd = mul(toEye, -1);
  const right = unit(cross(fwd, [0, 0, 1]));
  const up = cross(right, fwd);
  return {
    eye,
    project(p) {
      const q = sub(p, eye);
      const z = dot(q, fwd);
      return [dot(q, right) / z, -dot(q, up) / z, z];
    },
  };
}

// Light and studio: a key light from the front left, a soft box above and a
// dark floor, reflected by the paint (more at grazing angles) and the glass.
const KEY_LIGHT = unit([-0.35, -0.55, 0.76]);
const toLinear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const toHex = (c) =>
  "#" + c.map((v) => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2)).toString(16).padStart(2, "0")).join("");

function studioLight(r) {
  // Soft box above, dark horizon, dim floor: blended, so the paint does not band.
  const ramp = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const z = r[2];
  return 0.06 + 0.07 * ramp(0.02, -0.5, z) + 0.28 * ramp(0.02, 0.2, z) + 0.6 * ramp(0.18, 0.5, z);
}

function shade(base, n, view, material) {
  const ndv = Math.max(0, dot(n, view));
  const r = sub(mul(n, 2 * ndv), view);
  const env = studioLight(r);
  const diffuse = Math.max(0, dot(n, KEY_LIGHT));
  const sky = 0.5 + 0.5 * n[2];
  const spec = Math.max(0, dot(r, KEY_LIGHT)) ** 60;
  if (material === "glass") {
    const k = 0.06 + 0.55 * (1 - ndv) ** 3;
    return base.map((c, i) => c * (0.5 + 0.5 * sky) + env * k * (i === 2 ? 0.5 : 0.4) + spec * 0.2);
  }
  if (material === "matte") return base.map((c) => c * (0.25 + 0.5 * diffuse + 0.25 * sky));
  const fres = 0.05 + 0.5 * (1 - ndv) ** 4;
  return base.map((c) => c * (0.16 + 0.58 * diffuse + 0.26 * sky) * (1 - fres) + env * fres + spec * 0.55);
}

const GLASS = toLinear("#10161d");
const DARK = "#07080a";

/** One drawn car, cached: { svg (without state classes), spots }. */
const DRAWING_CACHE = new Map();

const W = 800;
const H = 400;

function carDrawing(body, color, view) {
  const key = `${body}|${color}|${view}`;
  if (DRAWING_CACHE.has(key)) return DRAWING_CACHE.get(key);
  const m = carModel(body);
  const cam = camera(m, view);
  const paint = toLinear(COLORS[color] || (/^#[0-9a-f]{6}$/i.test(color || "") ? color : COLORS.white));
  const L = m.length;
  const items = []; // { depth, pts (2D, raw), fill, stroke, width, cls, kind }
  const raw = (p) => cam.project(p);
  const visible = (n, c) => dot(n, sub(cam.eye, c)) > 0;
  const viewDir = (c) => unit(sub(cam.eye, c));
  const center = (pts) => mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);

  // Stations along the length, closer together at the ends.
  const N = 36;
  const xs = Array.from({ length: N + 1 }, (_, i) => (L * (1 - Math.cos((Math.PI * i) / N))) / 2);
  const secs = xs.map((x) => m.section(x));
  const J = secs[0].length;
  const at = (i, j, side) => [xs[i], side * secs[i][j][0], secs[i][j][1]];
  const frunkHinge = [m.hood[1], m.f.top(m.hood[1])];
  const deckHinge = [m.deck.from, m.f.top(m.deck.from)];
  const inFrunk = (c, j) => j >= CROWN && c[0] > m.hood[0] && c[0] < m.hood[1];
  // The trunk lid (or tailgate) is the top between the C pillars, then all of
  // the back above the lights.
  const deckEdge = (x) => (x < m.glassEnd ? CROWN : SHOULDER);
  const inDeck = (c, j) => (c[0] > m.deck.from && j >= deckEdge(c[0])) || (c[0] > m.deck.corner && c[2] > m.deck.above);

  // The holes under the lids, one shape each, behind everything that is in front of them.
  const holes = { "h-f": { depth: -Infinity, parts: [], fill: DARK, cls: "o-f" }, "h-t": { depth: -Infinity, parts: [], fill: DARK, cls: "o-t" } };
  const addFace = (pts, j) => {
    const c = center(pts);
    // Windscreen, roof and rear window are glass, and so are the A pillars;
    // further back the sides of the glass house are paint (roof rails and
    // C pillars), with the side windows drawn on them.
    // A thin band of paint separates the glass roof from the rear window, which
    // is narrower than the roof: the C pillars are paint.
    const band = c[0] > m.roofEnd && c[0] < m.roofEnd + 170;
    const glass =
      j >= SHOULDER && c[0] > m.cowl && c[0] < m.glassEnd && !band && (c[0] < m.glass.front[1] - 60 || j >= CROWN + (c[0] > m.roofEnd ? 1 : 0));
    const n = outerNormal(m, pts);
    const lid = inFrunk(c, j) ? "f" : inDeck(c, j) ? "t" : "";
    const material = glass ? "glass" : "paint";
    const base = glass ? GLASS : paint;
    const push = (p, normal, cls, under = false) => {
      const cc = center(p);
      if (!visible(normal, cc) && !under) return;
      const fill = under
        ? toHex(paint.map((v) => v * 0.28))
        : cls && cls.startsWith("h")
          ? DARK
          : toHex(shade(base, visible(normal, cc) ? normal : mul(normal, -1), viewDir(cc), material));
      if (cls.startsWith("h")) {
        const hole = holes[cls];
        hole.depth = Math.max(hole.depth, raw(cc)[2]);
        hole.parts.push(p.map(raw));
        return;
      }
      const q = p.map(raw);
      items.push({ depth: raw(cc)[2], pts: q, fill, cls });
    };
    if (!lid) {
      push(pts, n, "");
      return;
    }
    // Closed lid, the hole under it and the open lid.
    push(pts, n, `c-${lid}`);
    if (visible(n, c)) push(pts, n, `h-${lid}`);
    const [pivot, deg] = lid === "f" ? [frunkHinge, -52] : [deckHinge, m.deck.angle];
    const turned = pts.map((p) => hinge(p, pivot, deg));
    const tn = unit(sub(hinge(add(c, n), pivot, deg), hinge(c, pivot, deg)));
    const tc = center(turned);
    if (visible(tn, tc)) push(turned, tn, `o-${lid}`);
    else push(turned, tn, `o-${lid}`, true);
  };

  for (const side of [-1, 1]) {
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < J - 1; j++) addFace([at(i, j, side), at(i + 1, j, side), at(i + 1, j + 1, side), at(i, j + 1, side)], j);
    }
  }
  for (const i of [0, N]) {
    for (let j = 0; j < J - 1; j++) addFace([at(i, j, -1), at(i, j + 1, -1), at(i, j + 1, 1), at(i, j, 1)], j);
  }

  for (const hole of Object.values(holes)) if (hole.parts.length) items.push({ ...hole, decal: true });

  // Mirrors: a small rounded wing at the base of the A pillar.
  for (const side of [-1, 1]) {
    const x0 = m.doors[0] + 120;
    const z0 = m.f.belt(x0) + 55;
    const y0 = m.sideY(x0, z0) - 20;
    const ring = (out, s) =>
      Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * 2 * Math.PI;
        return [x0 + 40 * out + Math.cos(a) * 115 * s, side * (y0 + out * 210), z0 + 15 * out + Math.sin(a) * 62 * s];
      });
    const rings = [ring(0, 0.55), ring(0.5, 1), ring(1, 0.92), ring(1.04, 0.5)];
    for (let r = 0; r < rings.length - 1; r++) {
      for (let k = 0; k < 8; k++) {
        const pts = [rings[r][k], rings[r][(k + 1) % 8], rings[r + 1][(k + 1) % 8], rings[r + 1][k]];
        let n = unit(cross(sub(pts[1], pts[0]), sub(pts[3], pts[0])));
        const c = center(pts);
        const mid = [x0 + 40 * 0.5, side * (y0 + 105), z0];
        if (dot(n, sub(c, mid)) < 0) n = mul(n, -1);
        if (!visible(n, c)) continue;
        items.push({ depth: raw(c)[2] - 400, pts: pts.map(raw), fill: toHex(shade(r === 0 ? toLinear("#202226") : paint, n, viewDir(c), "paint")) });
      }
    }
  }

  // Decals: lights, seams, handles, wheel arches, charge port.
  const BIAS = 140;
  const decal = (points, opts) => {
    for (const side of opts.mirror ? [-1, 1] : [-1]) {
      const pts = points.map((p) => {
        const q = surfacePoint(m, p);
        return side === 1 ? mirrorY(q) : q;
      });
      const n = outerNormal(m, pts);
      const c = center(pts);
      if (!visible(n, c)) continue;
      items.push({ depth: raw(c)[2] - BIAS - (opts.lift || 0), pts: pts.map(raw), ...opts, decal: true });
    }
  };
  const line = (points, opts) => {
    for (const side of opts.mirror ? [-1, 1] : [-1]) {
      const pts = points.map((p) => {
        const q = surfacePoint(m, p);
        return side === 1 ? mirrorY(q) : q;
      });
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k];
        const b = pts[k + 1];
        // Normal of the surface under the segment, from the mesh nearby.
        const c = center([a, b]);
        const q = surfacePoint(m, ["s", c[0], c[2]]);
        const n = unit(sub(q, insidePoint(m, q)));
        const nn = side === 1 ? mirrorY(n) : n;
        if (opts.top ? false : !visible(nn, c)) continue;
        items.push({ depth: raw(c)[2] - BIAS - (opts.lift || 0), pts: [raw(a), raw(b)], line: true, ...opts });
      }
    }
  };
  const sample = (from, to, steps, fn) => Array.from({ length: steps + 1 }, (_, k) => fn(from + ((to - from) * k) / steps));

  const belt = (x) => m.f.belt(x);
  const bottom = (x) => m.f.bottom(x);
  const seam = { stroke: "rgba(0,0,0,.42)", width: 1.5 };
  const seamLight = { stroke: "rgba(255,255,255,.10)", width: 1 };

  // Wheel arches.
  const archR = m.wheel + 44;
  for (const ax of m.axles) {
    const pts = [];
    const zFloor = (x) => bottom(x) + 6;
    for (let k = 0; k <= 24; k++) {
      const a = Math.PI - (Math.PI * k) / 24;
      pts.push(["s", ax + archR * Math.cos(a), m.wheel + archR * Math.sin(a)]);
    }
    pts.push(["s", ax + archR, zFloor(ax + archR)], ["s", ax - archR, zFloor(ax - archR)]);
    pts.unshift(["s", ax - archR, zFloor(ax - archR)]);
    decal(pts, { fill: DARK, arch: true });
  }

  // Doors and handles.
  const [d0, d1, d2] = m.doors;
  const doorBottom = (x) => bottom(x) + 95;
  line(sample(belt(d0) - 10, doorBottom(d0), 8, (z) => ["s", d0 - (belt(d0) - z) * 0.05, z]), seam);
  line(sample(belt(d1) - 6, doorBottom(d1), 8, (z) => ["s", d1, z]), seam);
  line(
    sample(0, 1, 10, (t) => {
      const x = d2 - 40 * t - 120 * t * t;
      const z = belt(d2) - 4 - t * (belt(d2) - (m.wheel + archR + 30));
      return ["s", x, z];
    }),
    seam,
  );
  line(sample(d0 + 10, d2 - 140, 14, (x) => ["s", x, doorBottom(x)]), seam);
  line(sample(m.cowl - 160, L - 260, 26, (x) => ["s", x, belt(x) - 28]), seamLight);
  for (const hx of [d0 + 420, d1 + 360]) {
    const hz = belt(hx) - 92;
    decal([["s", hx, hz + 14], ["s", hx + 170, hz + 14], ["s", hx + 170, hz - 10], ["s", hx, hz - 10]], { fill: "rgba(0,0,0,.22)" });
  }

  // Side windows: a dark frame (pillars, trim), through the glass the far
  // windows and the seats, and over them the reflections of the sky.
  const winShape = ([f0, f1, b0, b1], jb, jt) => {
    const out = sample(f0, b0, 8, (x) => ["j", x, jb]);
    out.push(...sample(0, 1, 10, (t) => ["j", b0 + (b1 - b0) * t, jb + (jt - jb) * t]).slice(1));
    out.push(...sample(b1, f1, 10, (x) => ["j", x, jt]).slice(1));
    out.push(...sample(0, 1, 8, (t) => ["j", f1 + (f0 - f1) * t, jt + (jb - jt) * t]).slice(1, -1));
    return out;
  };
  const gl = m.glass;
  const frameShape = winShape([gl.front[0] - 30, gl.front[1] - 80, gl.quarter[2] + 30, gl.quarter[3] + 10], SHOULDER + 0.02, CROWN - 0.2);
  const world = (shape, side) => shape.map((q) => (side === 1 ? mirrorY(surfacePoint(m, q)) : surfacePoint(m, q)));
  const seatShape = (hx, zt) => [[hx - 110, zt - 640], [hx + 170, zt - 640], [hx + 185, zt - 260], [hx + 140, zt - 210], [hx + 150, zt - 20], [hx + 50, zt], [hx + 20, zt - 170], [hx - 45, zt - 240]];
  const [seatF, seatR, seatTop] = m.seats;
  for (const side of [-1, 1]) {
    const frame = world(frameShape, side);
    const fc = center(frame);
    if (!visible(outerNormal(m, frame), fc)) continue;
    const panes = [gl.front, gl.rear, gl.quarter].map((w) => winShape(w, SHOULDER + 0.25, CROWN - 0.38));
    const near = panes.map((shape) => world(shape, side));
    const far = panes.map((shape) => world(shape, -side));
    const sideOf = (pts, y) => pts.map(([x, z]) => [x, y, z]);
    const seats = [];
    for (const [hx, y] of [[seatF, 370], [seatR, 340]]) for (const sy of [-side * y, side * y]) seats.push(sideOf(seatShape(hx, seatTop), sy));
    const parts = [
      ...far.map((pts) => ({ pts: pts.map(raw), fill: "url(#td3-sky)" })),
      ...seats.map((pts, k) => ({ pts: pts.map(raw), fill: k % 2 ? "#202328" : "#17191d", stroke: "rgba(255,255,255,.07)" })),
    ];
    // Big flat shapes sort by their nearest point, so no panel of the body ends up over them.
    const nearest = (pts) => Math.min(...pts.map((q) => raw(q)[2]));
    items.push({ depth: nearest(frame) - 40, pts: frame.map(raw), fill: "#0d0f12", decal: true });
    items.push({ depth: nearest(frame) - 50, group: { clip: near.map((pts) => pts.map(raw)), parts }, decal: true });
    for (const pts of near) items.push({ depth: nearest(pts) - 60, pts: pts.map(raw), fill: "url(#td3-glass)", stroke: "rgba(255,255,255,.1)", width: 0.8, decal: true });
  }
  // The seam between the glass roof and the rear window.
  line(sample(CROWN, J - 1, 10, (jj) => ["j", m.roofEnd, jj]), { stroke: "rgba(0,0,0,.5)", width: 1.4, mirror: true, top: true });

  // Frunk and trunk seams (they go away when the lid opens).
  const lidSeam = { ...seam, top: true };
  line(sample(CROWN, J - 1, 8, (j) => ["j", m.hood[0], j]), { ...lidSeam, mirror: true, cls: "c-f" });
  line(sample(m.hood[0], m.hood[1] - 20, 12, (x) => ["j", x, CROWN]), { ...lidSeam, mirror: true, cls: "c-f" });
  line(sample(deckEdge(m.deck.from + 1), J - 1, 8, (j) => ["j", m.deck.from, j]), { ...lidSeam, mirror: true, cls: "c-t" });
  line(sample(m.deck.from, m.deck.corner, 16, (x) => ["j", x, deckEdge(x)]), { ...lidSeam, mirror: true, cls: "c-t" });
  line(sample(m.f.belt(m.deck.corner), m.deck.above, 5, (z) => ["s", m.deck.corner, z]), { ...lidSeam, mirror: true, cls: "c-t" });

  // Lights.
  const hz = m.f.belt(60);
  const lamp = m.lamp;
  const fb = (x) => m.f.belt(x);
  decal(
    [
      ["f", -lamp[0], hz + 6],
      ["f", -lamp[1], hz + 26],
      ["s", 150, fb(150) + 22],
      ["s", 330, fb(330) + 22],
      ["s", lamp[2] - 120, fb(lamp[2] - 120) + 14],
      ["s", lamp[2], fb(lamp[2])],
      ["s", lamp[2] - 90, fb(lamp[2] - 90) - 22],
      ["s", 380, fb(380) - 40],
      ["s", 200, fb(200) - 62],
      ["f", -lamp[1] - 20, hz - 70],
      ["f", -lamp[0] - 70, hz - 58],
    ],
    { fill: "#121418", stroke: "rgba(255,255,255,.3)", width: 1, mirror: true, lift: 260 },
  );
  line([["f", -lamp[0] - 20, hz - 2], ["f", -lamp[1], hz + 14], ["s", 150, fb(150) + 10], ["s", 330, fb(330) + 10], ["s", lamp[2] - 130, fb(lamp[2] - 130) + 2]], {
    stroke: "#f2f8ff",
    width: 2,
    mirror: true,
    lift: 300,
  });
  decal([["s", 250, fb(250) - 22], ["s", 380, fb(380) - 14], ["s", 360, fb(360) - 38], ["s", 240, fb(240) - 50]], { fill: "#3a3f47", mirror: true, lift: 300 });
  const ib = m.intake;
  decal(
    [["f", -ib[0], ib[2]], ["f", ib[0], ib[2]], ["f", ib[0] + 40, ib[1] + 18], ["f", ib[0] + 10, ib[1]], ["f", -ib[0] - 10, ib[1]], ["f", -ib[0] - 40, ib[1] + 18]],
    { fill: "#0d0f12" },
  );
  const tb = (x) => m.f.belt(x);
  const tt = m.f.top(L) - 24;
  const wr = m.f.width(L);
  decal(
    [["s", L - 420, tb(L - 420) - 28], ["s", L - 220, tb(L - 220) - 22], ["s", L - 60, tb(L - 60) - 26], ["r", -wr * 0.86, tt], ["r", -wr * 0.5, tt - 8], ["r", -wr * 0.5, tt - 70], ["r", -wr * 0.86, tt - 78], ["s", L - 90, tb(L - 90) - 92], ["s", L - 240, tb(L - 240) - 86], ["s", L - 430, tb(L - 430) - 62]],
    { fill: "#6e0910", stroke: "#e0333b", width: 1.5, mirror: true, lift: 320 },
  );
  decal([["r", -wr * 0.8, m.f.bottom(L) + 40], ["r", wr * 0.8, m.f.bottom(L) + 40], ["r", wr * 0.85, m.f.bottom(L) + 130], ["r", -wr * 0.85, m.f.bottom(L) + 130]], { fill: "#0d0f12" });

  // Charge port: closed door, open recess with the light, door turned out.
  const [px, pz] = m.port;
  const portRect = [["s", px - 75, pz + 45], ["s", px + 75, pz + 45], ["s", px + 75, pz - 45], ["s", px - 75, pz - 45]];
  decal(portRect, { fill: "none", stroke: "rgba(0,0,0,.45)", width: 1.2, cls: "c-p" });
  decal(portRect, { fill: "#050607", cls: "o-p" });
  const portCentre = surfacePoint(m, ["s", px, pz]);
  const doorPts = portRect.map((p) => {
    const q = surfacePoint(m, p);
    const dx = q[0] - (px - 75);
    const a = (80 * Math.PI) / 180;
    return [px - 75 + dx * Math.cos(a), q[1] - dx * Math.sin(a), q[2]];
  });
  items.push({
    depth: raw(center(doorPts))[2] - BIAS * 2,
    pts: doorPts.map(raw),
    fill: toHex(shade(paint, [0.2, -0.98, 0], viewDir(center(doorPts)), "paint")),
    cls: "o-p",
    decal: true,
  });
  items.push({ depth: raw(portCentre)[2] - BIAS * 1.5, dot: raw(add(portCentre, [0, -6, 0])), at: portCentre, r: 34, cls: "o-p port", decal: true });

  // Wheels.
  const wheels = [];
  for (const side of [-1, 1]) {
    for (const ax of m.axles) {
      const yOut = side * (m.track / 2 + m.tread / 2);
      const yIn = side * (m.track / 2 - m.tread / 2);
      const circle = (y, r, k = 36, z0 = m.wheel) =>
        Array.from({ length: k }, (_, i) => {
          const a = (i / k) * 2 * Math.PI;
          return [ax + r * Math.cos(a), y, z0 + r * Math.sin(a)];
        });
      const out = circle(yOut, m.wheel);
      const inn = circle(yIn, m.wheel);
      const parts = [];
      const tyre = toLinear("#16171a");
      for (let k = 0; k < out.length; k++) {
        const q = [out[k], out[(k + 1) % out.length], inn[(k + 1) % out.length], inn[k]];
        const c = center(q);
        const n = unit(sub(c, [ax, c[1], m.wheel]));
        if (!visible(n, c)) continue;
        parts.push({ depth: raw(c)[2], pts: q.map(raw), fill: toHex(shade(tyre, n, viewDir(c), "matte")) });
      }
      parts.sort((a, b) => b.depth - a.depth);
      const faceN = [0, side, 0];
      const near = visible(faceN, [ax, yOut, m.wheel]);
      const face = near ? out : inn;
      parts.push({ pts: face.map(raw), fill: "#121316" });
      if (near) {
        // Rim: dark barrel, five double spokes, a bright lip and the hub.
        const rimR = m.wheel * m.rim;
        const y = yOut + side * 4;
        const pt = (ang, r, dy = 0) => [ax + r * Math.cos(ang), y + side * dy, m.wheel + r * Math.sin(ang)];
        parts.push({ pts: circle(y, rimR).map(raw), fill: "#1f2226" });
        for (let s = 0; s < 10; s++) {
          const a = (Math.floor(s / 2) / 5) * 2 * Math.PI + (s % 2 ? 0.17 : -0.17) + 0.3;
          const lean = s % 2 ? 0.1 : -0.1;
          const spoke = [pt(a - 0.09, rimR * 0.26, 10), pt(a - 0.05 + lean, rimR * 0.95, 4), pt(a + 0.05 + lean, rimR * 0.95, 4), pt(a + 0.09, rimR * 0.26, 10)];
          const lit = Math.cos(a + 2.2) * 0.5 + 0.5;
          parts.push({ pts: spoke.map(raw), fill: toHex(toLinear("#b8bec5").map((v) => v * (0.55 + 0.45 * lit))) });
        }
        parts.push({ pts: circle(y, rimR).map(raw), fill: "none", stroke: "#cfd4da", width: 1.6 });
        parts.push({ pts: circle(y, rimR * 0.93).map(raw), fill: "none", stroke: "rgba(0,0,0,.5)", width: 1 });
        parts.push({ pts: circle(y + side * 12, rimR * 0.27, 18).map(raw), fill: "#9aa0a8" });
        parts.push({ pts: circle(y + side * 14, rimR * 0.15, 14).map(raw), fill: "#2b2e33" });
      }
      // A near wheel shows only through its arch and below the body.
      let clip = null;
      if (near) {
        const arc = sample(0, 24, 24, (k) => {
          const a = Math.PI - (Math.PI * k) / 24;
          const q = surfacePoint(m, ["s", ax + archR * Math.cos(a), m.wheel + archR * Math.sin(a)]);
          return side === 1 ? mirrorY(q) : q;
        });
        const yg = side * (m.track / 2 + m.tread);
        const low = (x) => {
          const q = surfacePoint(m, ["s", x, bottom(x) + 10]);
          return side === 1 ? mirrorY(q) : q;
        };
        clip = [[ax - archR, yg, -60], low(ax - archR), ...arc, low(ax + archR), [ax + archR, yg, -60]].map(raw);
      }
      wheels.push({ near, parts, clip });
    }
  }

  // Cable from the port to the ground, towards the camera.
  const p0 = add(portCentre, [0, -30, 0]);
  const cable = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16;
    const u = 1 - t;
    const P1 = add(p0, [-20, -300, -60]);
    const P2 = add(p0, [-120, -620, -pz + 60]);
    const P3 = [px - 320, p0[1] - 1000, 0];
    cable.push(add(add(mul(p0, u * u * u), mul(P1, 3 * u * u * t)), add(mul(P2, 3 * u * t * t), mul(P3, t * t * t))));
  }

  // Ground shadow.
  const shadow = [[-60, -m.track / 2 - 260], [L + 60, -m.track / 2 - 260], [L + 60, m.track / 2 + 260], [-60, m.track / 2 + 260]].map(([x, y]) =>
    raw([x, y, 0]),
  );

  // Fit everything in a 1600 x 800 picture.
  const all = [...items.flatMap((it) => it.pts || (it.parts ? it.parts.flat() : [])), ...wheels.flatMap((w) => w.parts.flatMap((p) => p.pts))];
  const minX = Math.min(...all.map((p) => p[0]));
  const maxX = Math.max(...all.map((p) => p[0]));
  const minY = Math.min(...all.map((p) => p[1]));
  const maxY = Math.max(...all.map((p) => p[1]));
  const k = Math.min((W * 0.96) / (maxX - minX), (H * 0.9) / (maxY - minY));
  const ox = W / 2 - ((minX + maxX) / 2) * k;
  const oy = H * 0.53 - ((minY + maxY) / 2) * k;
  const X = (p) => Math.round(p[0] * k + ox);
  const Y = (p) => Math.round(p[1] * k + oy);
  /** Size on the picture of a length in millimetres at a point of the car. */
  const size = (mm, p) => +((mm / raw(p)[2]) * k).toFixed(1);
  const d = (pts, close = true) => {
    let out = "";
    let px = 0;
    let py = 0;
    pts.forEach((p, i) => {
      const x = X(p);
      const y = Y(p);
      out += i ? `l${x - px} ${y - py}` : `M${x} ${y}`;
      px = x;
      py = y;
    });
    return out + (close ? "z" : "");
  };
  const clipId = `td3-${m.key}-${view}`;
  let gid = 0;
  const draw = (it) => {
    const cls = it.cls ? ` class="${it.cls}"` : "";
    if (it.dot) return `<circle${cls} cx="${X(it.dot)}" cy="${Y(it.dot)}" r="${Math.max(1.5, size(it.r, it.at))}"/>`;
    if (it.group) {
      const id = `${clipId}-g${gid++}`;
      const clip = it.group.clip.map((p) => d(p)).join("");
      const inner = it.group.parts.map((p) => `<path d="${d(p.pts)}" fill="${p.fill}"${p.stroke ? ` stroke="${p.stroke}" stroke-width=".8"` : ""}/>`).join("");
      return `<clipPath id="${id}"><path d="${clip}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
    }
    if (it.parts) return `<path${cls} d="${it.parts.map((p) => d(p)).join("")}" fill="${it.fill}"/>`;
    if (it.line)
      return `<path${cls} d="${d(it.pts, false)}" fill="none" stroke="${it.stroke}" stroke-width="${it.width}" stroke-linecap="round"/>`;
    const stroke = it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.width}"` : it.decal ? "" : ` stroke="${it.fill}"`;
    return `<path${cls} d="${d(it.pts)}" fill="${it.fill}"${stroke}/>`;
  };
  // Faces smaller than a pixel only weigh on the page: their neighbours cover them.
  const area = (pts) =>
    Math.abs(pts.reduce((sum, p, i) => {
      const q = pts[(i + 1) % pts.length];
      return sum + (p[0] * q[1] - q[0] * p[1]) * k * k;
    }, 0)) / 2;
  const kept = items.filter((it) => it.decal || it.line || !it.pts || area(it.pts) > 0.8);
  kept.sort((a, b) => b.depth - a.depth);
  const wheelSvg = (near) =>
    wheels
      .filter((w) => w.near === near)
      .map((w, i) =>
        w.clip
          ? `<clipPath id="${clipId}-${i}"><path d="${d(w.clip)}"/></clipPath><g clip-path="url(#${clipId}-${i})">${w.parts.map(draw).join("")}</g>`
          : w.parts.map(draw).join(""),
      )
      .join("");
  const spot = (p) => {
    const q = raw(p);
    return [+((X(q) / W) * 100).toFixed(1), +((Y(q) / H) * 100).toFixed(1)];
  };
  const hoodMid = (m.hood[0] * 0.6 + m.hood[1] * 0.4);
  const deckMid = m.deck.from * 0.35 + m.deck.corner * 0.65;
  const result = {
    svg:
      `<path d="${d(shadow)}" fill="#000" opacity=".55" filter="url(#td3-blur)"/>` +
      wheelSvg(false) +
      `<g class="body">${kept.map(draw).join("")}</g>` +
      wheelSvg(true) +
      `<path class="cable" d="${d(cable.map(raw), false)}" fill="none" stroke="#1c1d20" stroke-width="${size(36, p0)}" stroke-linecap="round"/>` +
      `<path class="cable glow" d="${d(cable.map(raw), false)}" fill="none" stroke-width="${size(9, p0)}" stroke-linecap="round"/>`,
    spots: {
      frunk: spot([hoodMid, -200, m.f.top(hoodMid)]),
      trunk: spot([deckMid, -200, m.f.top(deckMid)]),
      port: spot(portCentre),
    },
  };
  DRAWING_CACHE.set(key, result);
  return result;
}

/** Forget the drawings made so far (after changing MODELS or CAMERAS). */
export function clearDrawings() {
  DRAWING_CACHE.clear();
  MODEL_CACHE.clear();
}

/** SVG of a drawn car, with its open parts: { html, spots } (spots in percent). */
export function drawnCar(body, color, view, state = {}) {
  const { svg, spots } = carDrawing(body, color, view);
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
  return {
    html:
      `<svg class="${cls}" viewBox="0 0 800 400" xmlns="http://www.w3.org/2000/svg" role="img">` +
      `<defs><filter id="td3-blur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="11"/></filter>` +
      `<linearGradient id="td3-glass" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#cfdbe8" stop-opacity=".62"/><stop offset=".4" stop-color="#8fa0b2" stop-opacity=".25"/><stop offset=".7" stop-color="#4a5560" stop-opacity=".1"/><stop offset="1" stop-color="#10141a" stop-opacity=".3"/></linearGradient>` +
      `<linearGradient id="td3-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b7c3d0"/><stop offset=".55" stop-color="#6b7683"/><stop offset="1" stop-color="#2d333a"/></linearGradient></defs>` +
      svg +
      `</svg>`,
    spots,
  };
}

/** Which drawing each view of the card shows. */
const DRAWN_VIEWS = { main: "front", charger: "rear", controls: "side", climate: "front" };

export const DRAWN_CSS = `
  .car3d { overflow: visible; }
  .car3d .body > path:not([stroke-width]), .car3d > path:not([stroke-width]) { stroke-width: .9; stroke-linejoin: round; }
  .car3d .o-f, .car3d .o-t, .car3d .o-p, .car3d .cable { opacity: 0; transition: opacity .7s ease; }
  .car3d .c-f, .car3d .c-t, .car3d .c-p { transition: opacity .7s ease; }
  .car3d.fr .o-f, .car3d.tr .o-t, .car3d.po .o-p, .car3d.pl .cable { opacity: 1; }
  .car3d.fr .c-f, .car3d.tr .c-t, .car3d.po .c-p { opacity: 0; }
  .car3d .port { fill: #3e6ae1; }
  .car3d.pl .port { fill: #64d2ff; }
  .car3d.ch .port { fill: #30d158; animation: td3-pulse 1.6s ease-in-out infinite; }
  .car3d .glow { stroke: #64d2ff; stroke-opacity: .35; }
  .car3d.ch .glow { stroke: #30d158; stroke-dasharray: 14 26; animation: td3-flow 1.1s linear infinite; stroke-opacity: .9; }
  @keyframes td3-pulse { 50% { opacity: .35; } }
  @keyframes td3-flow { to { stroke-dashoffset: -40; } }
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
