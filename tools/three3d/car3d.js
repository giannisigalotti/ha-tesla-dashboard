// The 3D style of the Tesla Dashboard card, built into frontend/3d/tesla-dashboard-3d.js
// (npm run build). The card loads it only when a car uses the 3D style.
//
// render() draws one still picture of a car (a PNG data URL) and returns where the
// parts of the car (frunk, trunk, charge port, seats, tyres) fall on it, in percent.
// mount() puts a live car in an element: it can be turned all around and tilted, and
// draws only while it moves. A car on charge gets a charging post
// and a cable to its port, drawn here (no model file).
//
// Coordinates of the models: the front of the car is +X, its left side is -Z and the
// floor is y = 0. Parts are given as fractions of the car's box: x 0 = rear, 1 = front;
// y 0 = floor, 1 = roof; z 0 = left, 1 = right.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// seats: the materials of the seats (in the Model 3 2024+ they share theirs with the
// light parts of the cabin).
export const MODELS = {
  model3_highland: { file: "model3-highland.glb", seats: ["Ln7Mtl"] },
  model3_classic: { file: "model3-classic.glb", seats: ["Seats"] },
  modely_classic: { file: "modely-classic.glb", seats: ["Seats"] },
};
const INTERIORS = { black: 0x1c1c1e, white: 0xe9e6e0 };

// Neutral tone mapping keeps these colours as they are (ACES washes them out).
const PAINTS = { white: 0xe4e6e9, black: 0x08090b, silver: 0x8e9197, grey: 0x3f4247, blue: 0x1636a8, red: 0xa00a12 };

// Where the marks of the card sit, as fractions of the car's box.
const SPOTS = {
  frunk: [0.86, 0.78, 0.5],
  trunk: [0.07, 0.86, 0.5],
  port: [0.1, 0.62, 0.0], // z: see onBody()
  seat_heater_front_left: [0.5, 0.55, 0.3],
  seat_heater_front_right: [0.5, 0.55, 0.7],
  seat_heater_rear_left: [0.3, 0.55, 0.27],
  seat_heater_rear_center: [0.3, 0.55, 0.5],
  seat_heater_rear_right: [0.3, 0.55, 0.73],
  tire_front_left: [0.81, 0.2, -0.12],
  tire_front_right: [0.81, 0.2, 1.12],
  tire_rear_left: [0.2, 0.2, -0.12],
  tire_rear_right: [0.2, 0.2, 1.12],
};

// The paint of an open frunk or trunk turns orange, as in Tesla's app. The outline of
// the trunk lid is the one of Garage for Tesla (MIT, Diogo Pires).
const OPEN_GLSL = `
float tdTrunk(vec3 f) {
  float zl = f.y >= .66 ? .12 : (f.y >= .6 ? .11 : mix(.25, .15, clamp((f.y - .44) / .16, 0., 1.)));
  return min(min(min(f.z - zl, 1. - zl - f.z), min(f.y - .44, .95 - f.y)), .19 - f.x);
}
float tdFrunk(vec3 f) {
  return min(min(f.x - .76, f.y - .47), min(f.z - .14, .86 - f.z));
}`;

let shared;
function setup() {
  if (shared) return shared;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  shared = { renderer, env, models: new Map() };
  return shared;
}

function loadModel(base, model, version) {
  const { models } = setup();
  const file = (MODELS[model] || MODELS.model3_highland).file;
  if (!models.has(file)) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const p = loader.loadAsync(base + file + (version ? `?v=${version}` : "")).then((g) => g.scene);
    p.catch(() => models.delete(file));
    models.set(file, p);
  }
  return models.get(file);
}

function shadow(size) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, "rgba(0,0,0,.8)");
  grd.addColorStop(0.4, "rgba(0,0,0,.4)");
  grd.addColorStop(0.7, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size.x * 1.05, size.z * 1.2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.005;
  return m;
}

// The light comes low from one side (seen from the middle of the car).
const SUN = new THREE.Vector3(5, 4.2, -2.6);

/**
 * A polished floor for the views from the side: it mirrors the car, fading and blurring
 * away from the tyres, and takes a long soft shadow and a glow from the slanting light.
 * Everything else of it is transparent, so the card shows through.
 * draw(renderer, scene, cam, target) draws a picture of the scene with its floor.
 */
function floor(size, hidden) {
  const L = size.x;
  const target = (type) => new THREE.WebGLRenderTarget(4, 4, { type });
  const mirror = target(THREE.HalfFloatType);
  mirror.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const cast = target(THREE.UnsignedByteType);
  cast.setSize(512, 512);
  const flat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lamp = new THREE.OrthographicCamera(-L * 0.75, L * 0.75, L * 0.75, -L * 0.75, 0.01 * L, 6 * L);
  lamp.position.copy(SUN).setLength(3 * L);
  lamp.lookAt(0, 0, 0);
  lamp.updateMatrixWorld();
  const uniforms = {
    tMirror: { value: mirror.texture },
    tDepth: { value: mirror.depthTexture },
    tCast: { value: cast.texture },
    mirrorVP: { value: new THREE.Matrix4() },
    mirrorInv: { value: new THREE.Matrix4() },
    lampVP: { value: new THREE.Matrix4().multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse) },
    eye: { value: new THREE.Vector3() },
    res: { value: new THREE.Vector2(1, 1) },
    carL: { value: L },
    carH: { value: size.y },
    sun: { value: new THREE.Vector2(SUN.x, SUN.z).normalize() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    vertexShader: `
      varying vec3 vW;
      void main() {
        vW = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D tMirror, tDepth, tCast;
      uniform mat4 mirrorVP, mirrorInv, lampVP;
      uniform vec3 eye;
      uniform vec2 res, sun;
      uniform float carL, carH;
      varying vec3 vW;
      // Height over the floor of what the mirror shows at a point.
      float height(vec2 uv) {
        vec4 p = mirrorInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.);
        return max(0., p.y / p.w);
      }
      void main() {
        float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
        vec4 m = mirrorVP * vec4(vW, 1.);
        vec2 uv = m.xy / m.w * .5 + .5;
        // The higher the part, the softer its reflection.
        float blur = .002;
        if (texture2D(tMirror, uv).a > .01) blur += .014 * min(1., height(uv) / carH);
        else blur += .006;
        vec4 ref = vec4(0.);
        for (int i = 0; i < 24; i++) {
          float r = sqrt((float(i) + .5) / 24.);
          float a = float(i) * 2.39996 + turn;
          vec2 q = uv + r * blur * vec2(cos(a), sin(a) * res.x / res.y);
          vec4 c = texture2D(tMirror, q);
          ref += c.a > .01 ? c * pow(1. - clamp(height(q) / (carH * .95), 0., 1.), 1.6) : vec4(0.);
        }
        ref /= 24.;
        // A floor mirrors more when it is seen from low down.
        float low = 1. - normalize(eye - vW).y;
        ref *= mix(.12, .95, low) * smoothstep(0., .1, gl_FragCoord.y / res.y);

        vec2 l = (lampVP * vec4(vW, 1.)).xy * .5 + .5;
        float shade = 0.;
        for (int i = 0; i < 24; i++) {
          float r = sqrt((float(i) + .5) / 24.);
          float a = float(i) * 2.39996 + turn;
          shade += texture2D(tCast, l + r * .035 * vec2(cos(a), sin(a))).a;
        }
        float edge = smoothstep(1.15, .5, length(vW.xz) / carL);
        shade *= .42 / 24. * edge;
        // The glow of the light on the floor, on the side it comes from.
        vec2 g = (vW.xz - sun * carL * .42) / carL;
        float along = dot(g, sun), across = dot(g, vec2(-sun.y, sun.x));
        float glow = .17 * exp(-(along * along * 5. + across * across * 7.)) * (1. - shade * 1.6) * edge;
        // No hard end at the sides of the picture.
        vec2 at = gl_FragCoord.xy / res;
        float frame = smoothstep(0., .3, at.y) * smoothstep(0., .15, at.x) * smoothstep(1., .85, at.x);
        glow *= frame;
        shade *= frame;

        vec3 light = ref.a > 0. ? ref.rgb / ref.a : vec3(0.);
        light = linearToOutputTexel(vec4(toneMapping(light), 1.)).rgb;
        vec4 ground = vec4(vec3(glow), glow + shade * (1. - glow));
        gl_FragColor = vec4(light * ref.a, ref.a) + ground * (1. - ref.a);
      }`,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(L * 2.6, L * 2.6), material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.002;
  plane.renderOrder = -1;
  plane.visible = false;
  const off = [plane, ...hidden];
  const under = new THREE.PerspectiveCamera();
  const px = new THREE.Vector2();
  let dirty = true;
  return {
    plane,
    changed() {
      dirty = true;
    },
    draw(renderer, scene, cam, target) {
      const shown = off.map((o) => o.visible);
      off.forEach((o) => (o.visible = false));
      renderer.setClearColor(0x000000, 0);
      if (dirty) {
        scene.overrideMaterial = flat;
        renderer.setRenderTarget(cast);
        renderer.render(scene, lamp);
        scene.overrideMaterial = null;
        dirty = false;
      }
      renderer.getDrawingBufferSize(px);
      mirror.setSize(px.x, px.y);
      // The same camera, as far under the floor as it is over it.
      under.copy(cam);
      under.position.y *= -1;
      under.lookAt(target.x, -target.y, target.z);
      under.updateMatrixWorld();
      renderer.setRenderTarget(mirror);
      renderer.render(scene, under);
      renderer.setRenderTarget(null);
      uniforms.mirrorVP.value.multiplyMatrices(under.projectionMatrix, under.matrixWorldInverse);
      uniforms.mirrorInv.value.copy(uniforms.mirrorVP.value).invert();
      uniforms.eye.value.copy(cam.position);
      uniforms.res.value.copy(px);
      off.forEach((o, i) => (o.visible = shown[i]));
      plane.visible = true;
      renderer.render(scene, cam);
    },
    dispose() {
      mirror.depthTexture.dispose();
      mirror.dispose();
      cast.dispose();
      flat.dispose();
      material.dispose();
      plane.geometry.dispose();
    },
  };
}

/**
 * The point of the left flank at the x and y of a spot. The box of a car is as wide as
 * its mirrors, so its side is well outside of the body at the rear.
 */
function onBody(car, box, point) {
  const from = new THREE.Vector3(point.x, point.y, box.min.z - 1);
  const hit = new THREE.Raycaster(from, new THREE.Vector3(0, 0, 1)).intersectObject(car, true)[0];
  return hit && hit.point.z < (box.min.z + box.max.z) / 2 ? hit.point : point;
}

/**
 * A charging post at the rear left of the car and a cable from it to the charge port.
 * Its light is green while charging, blue when the cable is only plugged in.
 */
function charger(box, size, port) {
  const k = size.x / 4.7; // the models are about 4.7 long
  const g = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: 0xd9dbde, roughness: 0.35, clearcoat: 0.5, envMapIntensity: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.55, envMapIntensity: 0.5 });
  const light = new THREE.MeshBasicMaterial({ color: 0x30d158 });
  const base = new THREE.Vector3(box.min.x + size.x * 0.02, 0, box.min.z - 0.5 * k);
  // Lighter than the black of the card, so the cable shows against it.
  const rubber = new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.4, envMapIntensity: 0.8 });
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.2 * k, 1.25 * k, 0.16 * k), body);
  post.position.set(base.x, 0.625 * k, base.z);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24 * k, 0.36 * k, 0.2 * k), body);
  head.position.set(base.x, 1.12 * k, base.z);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03 * k, 0.22 * k, 0.012 * k), light);
  strip.position.set(base.x + 0.06 * k, 1.13 * k, base.z - 0.106 * k);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3 * k, 0.03 * k, 0.26 * k), dark);
  foot.position.set(base.x, 0.015 * k, base.z);
  // The cable leaves the post, lies on the floor and rises to the port.
  const out = new THREE.Vector3(base.x, 0.95 * k, base.z + 0.1 * k);
  const plug = port.clone().add(new THREE.Vector3(0, 0, -0.01 * k));
  const curve = new THREE.CatmullRomCurve3([
    out,
    new THREE.Vector3(base.x + 0.05 * k, 0.35 * k, base.z + 0.18 * k),
    new THREE.Vector3(base.x + 0.25 * k, 0.03 * k, base.z + 0.32 * k),
    new THREE.Vector3(plug.x + 0.35 * k, 0.03 * k, plug.z - 0.28 * k),
    new THREE.Vector3(plug.x + 0.12 * k, plug.y * 0.55, plug.z - 0.16 * k),
    plug,
  ]);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.026 * k, 10), rubber);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * k, 0.045 * k, 0.16 * k, 16), rubber);
  handle.position.copy(plug).add(new THREE.Vector3(0, 0, -0.06 * k));
  handle.rotation.x = Math.PI / 2;
  g.add(post, head, strip, foot, cable, handle);
  g.visible = false;
  return {
    group: g,
    set(plugged, charging) {
      g.visible = Boolean(plugged || charging);
      light.color.setHex(charging ? 0x30d158 : 0x3e6ae1);
    },
  };
}

/** A painted copy of a model, standing on the floor at the origin. */
async function buildCar(base, model, color, version, interior) {
  const car = (await loadModel(base, model, version)).clone(true);
  const seats = (MODELS[model] || MODELS.model3_highland).seats;
  car.updateMatrixWorld(true);
  const box0 = new THREE.Box3().setFromObject(car, true);
  const c = box0.getCenter(new THREE.Vector3());
  car.position.sub(new THREE.Vector3(c.x, box0.min.y, c.z));
  car.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(car, true);
  const size = box.getSize(new THREE.Vector3());
  const open = { frunk: { value: 0 }, trunk: { value: 0 } };
  car.traverse((o) => {
    // The copies share their materials with the model: change a copy of them.
    if (o.isMesh && o.material && INTERIORS[interior] && seats.includes(o.material.name)) {
      o.material = o.material.clone();
      o.material.color.setHex(INTERIORS[interior]);
      // A white texture under the colour would keep the seats light.
      if (interior === "black") o.material.map = null;
      o.material.needsUpdate = true;
    }
    if (!o.isMesh || !o.material || o.material.name !== "Paint") return;
    const m = new THREE.MeshPhysicalMaterial({
      name: "Paint",
      color: PAINTS[color] ?? (/^#[0-9a-f]{6}$/i.test(color || "") ? parseInt(color.slice(1), 16) : PAINTS.white),
      metalness: 0.15,
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
      // Fewer reflections, so the colour of the car is the colour of its paint.
      envMapIntensity: 0.4,
    });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.tdMin = { value: box.min.clone() };
      sh.uniforms.tdSize = { value: size.clone() };
      sh.uniforms.tdFrunkOpen = open.frunk;
      sh.uniforms.tdTrunkOpen = open.trunk;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform vec3 tdMin;\nuniform vec3 tdSize;\nvarying vec3 tdF;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntdF = ((modelMatrix * vec4(transformed, 1.0)).xyz - tdMin) / tdSize;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float tdFrunkOpen;\nuniform float tdTrunkOpen;\nvarying vec3 tdF;\n" + OPEN_GLSL)
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n" +
            "{ vec3 f = vec3(tdF.x, tdF.y, tdF.z);\n" +
            "  if ((tdFrunkOpen > .5 && tdFrunk(f) > 0.) || (tdTrunkOpen > .5 && tdTrunk(f) > 0.)) diffuseColor.rgb = vec3(1.0, .42, .02); }",
        )
        // Darker where the body turns away from the eye: the edges of the car stand out.
        .replace(
          "#include <opaque_fragment>",
          "{ float tdRim = 1. - abs(dot(normal, normalize(vViewPosition)));\n" +
            "  outgoingLight *= 1. - .55 * pow(tdRim, 2.5); }\n#include <opaque_fragment>",
        );
    };
    m.customProgramCacheKey = () => "td-paint";
    o.material = m;
  });
  const frac = ([x, y, z]) => new THREE.Vector3(box.min.x + x * size.x, box.min.y + y * size.y, box.min.z + z * size.z);
  const port = onBody(car, box, frac(SPOTS.port));
  const spots = { ...SPOTS, port: [SPOTS.port[0], SPOTS.port[1], (port.z - box.min.z) / size.z] };
  const post = charger(box, size, port);
  // The shadow and the post sit beside the car, not in it: the origin of a model can be
  // far from the middle of its body.
  const root = new THREE.Group();
  const contact = shadow(size);
  const ground = floor(size, [contact]);
  root.add(car, contact, post.group, ground.plane);
  return { car: root, size, open, frac, spots, post, ground };
}

/** Camera of a view: "side" (three quarters from the front, car facing left) or "top" (nose to the left). */
function camera(view, size, aspect, zoom = 1) {
  const L = Math.max(size.x, size.z);
  if (view === "top") {
    const cam = new THREE.PerspectiveCamera(30, aspect, L * 0.05, L * 10);
    cam.position.set(0, L * 1.54 / zoom, 0);
    cam.up.set(0, 0, 1);
    cam.lookAt(0, 0, 0);
    return { cam, target: new THREE.Vector3() };
  }
  const cam = new THREE.PerspectiveCamera(24, aspect, L * 0.05, L * 10);
  const target = new THREE.Vector3(0, size.y * 0.32, 0);
  // Three quarters from the front: 45 degrees off the nose, seen from 22 degrees above.
  const r = (L * 1.7) / zoom;
  const a = (45 * Math.PI) / 180;
  const e = (22 * Math.PI) / 180;
  cam.position.set(r * Math.cos(e) * Math.cos(a), target.y + r * Math.sin(e), -r * Math.cos(e) * Math.sin(a));
  cam.lookAt(target);
  return { cam, target };
}

function scene(car) {
  const s = new THREE.Scene();
  s.environment = setup().env;
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.copy(SUN);
  s.add(sun, car);
  return s;
}

function project(cam, { frac, spots }) {
  cam.updateMatrixWorld();
  return Object.fromEntries(
    Object.entries(spots).map(([k, p]) => {
      const v = frac(p).project(cam);
      return [k, [+((v.x + 1) * 50).toFixed(1), +((1 - v.y) * 50).toFixed(1)]];
    }),
  );
}

/** Whether this browser can draw in 3D at all. */
export function supported() {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (err) {
    return false;
  }
}

/**
 * A still picture of a car.
 * opts: { base (URL of the models folder), version, model, color, interior ("black" | "white"), view: "side" | "top", frunk, trunk, plugged, charging, width, height }
 * Returns { url (a blob: URL), spots } (spots in percent of the picture).
 */
export async function render({ base, version, model, color, interior, view = "side", frunk = false, trunk = false, plugged = false, charging = false, width = 1000, height = 500 }) {
  const { renderer } = setup();
  const built = await buildCar(base, model, color, version, interior);
  built.open.frunk.value = frunk ? 1 : 0;
  built.open.trunk.value = trunk ? 1 : 0;
  // The post is only seen from the side: from above it would hide the car's flank.
  built.post.set(view !== "top" && plugged, view !== "top" && charging);
  const { cam, target } = camera(view, built.size, width / height);
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  if (view === "top") renderer.render(scene(built.car), cam);
  else built.ground.draw(renderer, scene(built.car), cam, target);
  const blob = await new Promise((done) => renderer.domElement.toBlob(done, "image/png"));
  built.ground.dispose();
  if (!blob) throw new Error("No picture");
  return { url: URL.createObjectURL(blob), spots: project(cam, built) };
}

/**
 * A live car in an element (three quarters, like the still picture under it): drag
 * sideways to walk around it, up and down to see it from higher or lower;
 * after a few seconds it turns back. It draws only while it moves.
 * onMove(spots | null) says where the marks are (null while the car is turned away).
 * Returns { update({ frunk, trunk, plugged, charging }), dispose() }.
 */
export async function mount(el, { base, version, model, color, interior, frunk = false, trunk = false, plugged = false, charging = false, onMove = () => {} }) {
  const built = await buildCar(base, model, color, version, interior);
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab";
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const s = scene(built.car);
  s.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const { cam, target } = camera("side", built.size, 2);
  const home = cam.position.clone().sub(target);
  const sph = new THREE.Spherical().setFromVector3(home);
  const homeTheta = sph.theta;
  const homePhi = sph.phi;
  let theta = homeTheta;
  let phi = homePhi;
  let frame = 0;
  let back = 0;
  let drag = null;
  el.appendChild(canvas);

  const draw = () => {
    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    // Seen from higher up the car fills more of the picture: step back a little.
    const up = Math.max(0, (homePhi - phi) / (homePhi - 0.3));
    const p = new THREE.Spherical(sph.radius * (1 + 1.5 * up), phi, theta);
    cam.position.copy(target).add(new THREE.Vector3().setFromSpherical(p));
    cam.lookAt(target);
    built.ground.draw(renderer, s, cam, target);
    onMove(Math.abs(theta - homeTheta) < 0.01 && Math.abs(phi - homePhi) < 0.01 ? project(cam, built) : null);
  };
  const request = () => {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };
  const goHome = () => {
    clearTimeout(back);
    back = setTimeout(() => {
      const from = theta;
      const fromPhi = phi;
      // The shortest way back.
      const delta = Math.atan2(Math.sin(homeTheta - from), Math.cos(homeTheta - from));
      const t0 = performance.now();
      const step = (t) => {
        if (drag) return;
        const k = Math.min(1, (t - t0) / 900);
        const e = 1 - Math.pow(1 - k, 3);
        theta = from + delta * e;
        phi = fromPhi + (homePhi - fromPhi) * e;
        if (k >= 1) {
          theta = homeTheta;
          phi = homePhi;
        }
        draw();
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, 4000);
  };
  const down = (e) => {
    drag = { x: e.clientX, y: e.clientY, theta, phi };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
    clearTimeout(back);
  };
  const move = (e) => {
    if (!drag) return;
    // A full drag across the card walks once around the car.
    theta = drag.theta - ((e.clientX - drag.x) / (el.clientWidth || 300)) * Math.PI * 2;
    // Up and down: from just above the floor to almost straight above the car (the car
    // takes the finger, so the page does not scroll from it).
    phi = Math.min(1.54, Math.max(0.3, drag.phi - ((e.clientY - drag.y) / (el.clientHeight || 200)) * 2));
    request();
  };
  const up = () => {
    if (!drag) return;
    drag = null;
    canvas.style.cursor = "grab";
    goHome();
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  const resize = new ResizeObserver(request);
  resize.observe(el);
  built.open.frunk.value = frunk ? 1 : 0;
  built.open.trunk.value = trunk ? 1 : 0;
  built.post.set(plugged, charging);
  draw();
  return {
    update({ frunk: f = false, trunk: t = false, plugged: p = false, charging: c = false } = {}) {
      built.open.frunk.value = f ? 1 : 0;
      built.open.trunk.value = t ? 1 : 0;
      built.post.set(p, c);
      built.ground.changed();
      request();
    },
    dispose() {
      clearTimeout(back);
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      canvas.remove();
      built.ground.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
