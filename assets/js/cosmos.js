/* One fixed 3D scene behind the whole page: a black hole that follows the
 * reader from the hero to the closing line, and a star field bent around it.
 * Light paths come from lens.js, particle motion from gravity.js.
 */
(() => {
  "use strict";
  const canvas = document.getElementById("cosmos");
  const pad = document.getElementById("orbit-pad");
  const container = pad?.parentElement;
  const button = document.querySelector(".motion-control");
  const resetButton = document.querySelector(".orbit-reset");
  const notice = document.querySelector(".space-notice");
  const simulationPanel = document.querySelector(".simulation-panel");
  const simulationStatus = document.querySelector(".simulation-status");
  const gravity = window.BlackHoleGravity;
  const lens = window.BlackHoleLens;
  if (!canvas || !container || !button) return;

  let body = null, bodyState = "";
  const fail = () => {
    document.documentElement.classList.remove("cosmos-ready");
    button.hidden = true;
    if (resetButton) resetButton.hidden = true;
    pad.tabIndex = -1;
    if (simulationPanel) simulationPanel.hidden = true;
    if (notice) notice.hidden = false;
  };
  if (!window.THREE || !lens) { fail(); return; }

  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused = preference.matches;
  let lost = false, ready = false;
  let frame = 0, previous = 0, lastDraw = 0, elapsed = 0;
  let slowFrames = 0, quality = 1;
  let width = 1, height = 1;
  const homeView = new THREE.Vector2(0, Math.atan2(2.5, 19));
  const target = homeView.clone();
  const orbit = homeView.clone();
  const pointer = {x: 0, y: 0, targetX: 0, targetY: 0};
  let drag = null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, antialias: false, alpha: false, powerPreference: "high-performance"});
    if (!renderer.capabilities.isWebGL2 && !renderer.extensions.get("OES_texture_float")) throw new Error("Float textures unavailable");
  } catch { fail(); return; }
  renderer.setClearColor(0x0a0a0a, 1);
  const scene = new THREE.Scene();
  // CSS pixels, origin at the top left, y pointing down like the page.
  const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);

  /* ---------- black hole ---------- */
  const FIELD = 0.53;      // tangent of the view angle covered by one unit
  const EXTENT = 1.3;      // half size of the drawn square, in units
  const SHADOW = Math.tan(lens.CRITICAL) / FIELD; // shadow radius, in units

  const table = lens.table();
  const paths = new THREE.DataTexture(table.data, table.width, table.height, THREE.RGBAFormat, THREE.FloatType);
  paths.minFilter = paths.magFilter = THREE.NearestFilter;
  paths.needsUpdate = true;

  const hole = new THREE.ShaderMaterial({
    uniforms: {
      paths: {value: paths},
      time: {value: 0}, opacity: {value: 1}, rim: {value: 9.5}, orbit: {value: new THREE.Vector2()},
      center: {value: new THREE.Vector2()}, unit: {value: 1},
      bodyPosition: {value: new THREE.Vector3()}, bodyVelocity: {value: new THREE.Vector3()},
      bodyEnergy: {value: 1}, bodyActive: {value: 0}
    },
    extensions: {derivatives: true},
    vertexShader: `
      uniform vec2 center;
      uniform float unit;
      varying vec2 vScreen;
      void main() {
        vScreen = position.xy * ${EXTENT.toFixed(2)};
        vec2 page = center + vec2(vScreen.x, -vScreen.y) * unit;
        gl_Position = projectionMatrix * vec4(page, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D paths;
      uniform float time, opacity;
      uniform float rim;    // where the glow of the disk has faded out, in R_s
      uniform vec2 orbit;
      uniform vec3 bodyPosition, bodyVelocity;
      uniform float bodyEnergy, bodyActive;
      varying vec2 vScreen;
      const float PI = 3.14159265;
      const vec2 SIZE = vec2(${lens.WIDTH}.0, ${lens.HEIGHT}.0);
      const float CRITICAL = ${lens.CRITICAL.toFixed(8)};
      const float LAST = ${lens.MAX_ANGLE.toFixed(4)};
      const float MAX_PHI = ${lens.MAX_PHI.toFixed(6)};
      const float OBSERVER = ${lens.OBSERVER.toFixed(5)};
      const float LAPSE = ${lens.LAPSE.toFixed(8)};

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }

      // Column of the light-path table for a viewing angle (see angleOf in lens.js).
      float columnOf(float alpha) {
        float halfSize = SIZE.x * 0.5;
        if (alpha < CRITICAL)
          return clamp(halfSize * (1.0 - pow(1.0 - alpha / CRITICAL, 1.0 / 3.0)) - 0.5, 0.0, halfSize - 1.0);
        return clamp(halfSize * (1.0 + pow((alpha - CRITICAL) / (LAST - CRITICAL), 1.0 / 3.0)) - 0.5, halfSize, SIZE.x - 1.0);
      }
      vec2 texel(float x, float y) { return texture2D(paths, (vec2(x, y) + 0.5) / SIZE).xy; }
      // u = 1/r and du/dphi on this light path after sweeping phi around the hole.
      vec2 pathAt(float column, float phi) {
        float row = clamp(phi / MAX_PHI, 0.0, 1.0) * (SIZE.y - 1.0);
        float x = floor(column), y = min(floor(row), SIZE.y - 2.0);
        float x1 = min(x + 1.0, x < SIZE.x * 0.5 ? SIZE.x * 0.5 - 1.0 : SIZE.x - 1.0);
        vec2 f = vec2(column - x, row - y);
        return mix(mix(texel(x, y), texel(x1, y), f.x), mix(texel(x, y + 1.0), texel(x1, y + 1.0), f.x), f.y);
      }

      // blur: how many R_s one pixel spans here. Detail finer than a pixel is
      // averaged out instead of flickering.
      vec4 diskLight(vec3 hit, vec3 ray, float blur) {
        float r = length(hit.xz);
        // Schwarzschild thin-disk inner edge: ISCO = 3 R_s.
        float edge = smoothstep(3.0, 3.3 + blur, r) * (1.0 - smoothstep(mix(3.0, rim, 0.65 * smoothstep(5.0, 9.0, rim) + 0.05), rim, r));
        // Inner filaments orbit faster: differential rotation shears the gas.
        float phase = atan(hit.z, hit.x) - time * sqrt(0.5 / (r*r*r));
        vec3 flow = vec3(cos(phase) * 6.0, sin(phase) * 6.0, r * 2.8);
        float clouds = noise(flow) * 0.57 + noise(flow * 2.07) * 0.28
                     + mix(noise(flow * 4.13), 0.5, smoothstep(0.03, 0.12, blur)) * 0.15;
        float filaments = pow(noise(flow * vec3(1.7, 1.7, 5.0)), 4.0);
        filaments = mix(filaments, 0.12, smoothstep(0.05, 0.16, blur));
        float bands = 0.5 + 0.5 * sin(r * 49.0 + clouds * 8.0) * (1.0 - smoothstep(0.03, 0.09, blur));
        float density = (0.28 + clouds * 1.4) * (0.48 + bands * 0.52) + filaments * 1.6;
        // Zero-torque thin-disk-inspired emissivity; not a GRMHD temperature solution.
        float flux = max(0.0, pow(3.0 / r, 3.0) * (1.0 - sqrt(3.0 / max(r, 3.0)))) / 0.05665;
        float heat = pow(clamp(flux, 0.0, 1.0), 0.25);
        vec3 ember = mix(vec3(1.0, 0.09, 0.006), vec3(1.0, 0.32, 0.028), heat);
        ember = mix(ember, vec3(1.0, 0.65, 0.19), pow(heat, 3.0) * 0.20);
        vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
        float f = 1.0 - 1.0 / r;
        vec3 radial = normalize(hit);
        vec3 localRay = ray + radial * dot(ray, radial) * (inversesqrt(f) - 1.0);
        float speed = sqrt(0.5 / (r - 1.0));
        float gamma = inversesqrt(1.0 - speed*speed);
        float g = sqrt(f) / LAPSE / (gamma * (1.0 - dot(tangent * speed, -normalize(localRay))));
        float energy = density * flux * pow(g, 4.0) * 3.6;
        // Reference palette: copper shadows, golden orange filaments, and
        // warm cream confined to the brightest gas (illustrative color).
        ember = mix(ember, vec3(1.0, 0.96, 0.67), smoothstep(2.0, 9.0, energy) * 0.96);
        return vec4(ember * energy, edge * 0.94);
      }

      vec3 toward, across;   // the plane of this light path
      float momentum;
      vec3 rayAt(float phi, vec2 path) {
        vec3 outward = cos(phi) * toward + sin(phi) * across;
        vec3 around = cos(phi) * across - sin(phi) * toward;
        return momentum * (around * path.x - outward * path.y);
      }

      vec4 bodyLight(float column, vec3 normal, float pixel) {
        float inPlaneX = dot(bodyPosition, toward), inPlaneY = dot(bodyPosition, across);
        float phi = atan(inPlaneY, inPlaneX);
        if (phi < 0.0) phi += 2.0 * PI;
        vec2 path = pathAt(column, phi);
        if (path.x < 0.045 || path.x > 0.99999) return vec4(0.0, 0.0, 0.0, phi);
        float slope = path.y / path.x;
        float gap = (1.0 / path.x - length(vec2(inPlaneX, inPlaneY))) / sqrt(1.0 + slope * slope);
        float reach = length(vec2(gap, dot(bodyPosition, normal)));
        float size = max(0.26, pixel * 2.2);
        if (reach > size) return vec4(0.0, 0.0, 0.0, phi);
        vec3 ray = rayAt(phi, path);
        float f = max(0.000001, 1.0 - 1.0 / length(bodyPosition));
        vec3 up = normalize(bodyPosition);
        vec3 localRay = ray + up * dot(ray, up) * (inversesqrt(f) - 1.0);
        float g = f / (bodyEnergy * LAPSE * max(0.0001, 1.0 - dot(bodyVelocity, -normalize(localRay))));
        // Bolometric intensity follows g^4. Tint is illustrative, not spectroscopy.
        vec3 tint = mix(vec3(1.0, 0.1, 0.015), vec3(1.0), smoothstep(0.15, 1.0, g));
        float glow = 1.0 - smoothstep(size * 0.15, size, reach);
        return vec4(tint * pow(g, 4.0) * glow * glow * 4.0, phi);
      }

      void main() {
        // Gentle roll gives the orbit a more natural composition.
        float roll = -0.07;
        vec2 screen = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * vScreen;
        // A viewer exactly inside the infinitely thin disk plane would see nothing.
        float elevation = abs(orbit.y) < 0.003 ? (orbit.y < 0.0 ? -0.003 : 0.003) : orbit.y;
        toward = vec3(sin(orbit.x) * cos(elevation), sin(elevation), cos(orbit.x) * cos(elevation));
        vec3 right = normalize(cross(-toward, vec3(0,1,0)));
        vec3 up = cross(right, -toward);
        float offset = max(length(screen), 0.0001);
        across = (right * screen.x + up * screen.y) / offset;
        float alpha = atan(offset * ${FIELD});
        // Viewing angle covered by one pixel.
        float pixel = ${FIELD} * fwidth(vScreen.x) / (1.0 + offset * offset * 0.28);
        momentum = OBSERVER * sin(alpha) / LAPSE;
        float column = columnOf(alpha);

        // The path meets the disk plane (y = 0) every half turn.
        float first = atan(-toward.y, across.y);
        if (first < 0.0) first += PI;
        vec2 p0 = pathAt(column, first), p1 = pathAt(column, first + PI);
        float r0 = 1.0 / max(p0.x, 0.02), r1 = 1.0 / max(p1.x, 0.02);
        float blur0 = min(fwidth(r0), 2.0), blur1 = min(fwidth(r1), 2.0);

        vec4 marker = vec4(0.0);
        if (bodyActive > 0.5) marker = bodyLight(column, cross(toward, across), pixel * OBSERVER);

        vec3 radiance = vec3(0.0);
        float transmission = 1.0;
        for (int k = 0; k < 2; k++) {
          float phi = k == 0 ? first : first + PI;
          vec2 path = k == 0 ? p0 : p1;
          float r = k == 0 ? r0 : r1;
          float blur = k == 0 ? blur0 : blur1;
          if (marker.w < phi && marker.w >= phi - PI) radiance += transmission * marker.rgb;
          if (r < 2.9 || r > 9.6) continue;
          vec3 ray = rayAt(phi, path);
          vec3 hit = (cos(phi) * toward + sin(phi) * across) * r;
          // Low-density hot atmosphere on both faces of the disk, a soft glow.
          float haze = 0.03 / max(abs(ray.y) / length(ray), 0.14)
                     * smoothstep(3.0, 3.4, r) * (1.0 - smoothstep(min(5.0, rim * 0.7), rim, r));
          vec4 emission = diskLight(hit, ray, blur);
          radiance += transmission * vec3(1.0, 0.18, 0.018) * haze * 0.5;
          radiance += transmission * emission.rgb * emission.a;
          transmission *= 1.0 - emission.a;
          radiance += transmission * vec3(1.0, 0.18, 0.018) * haze * 0.5;
        }
        if (marker.w >= first + PI) radiance += transmission * marker.rgb;

        // Light that circled the hole once more piles up in a ring thinner than
        // a pixel. Draw it as an even hairline instead of broken dashes.
        float ringWidth = max(pixel * 0.85, 0.00025);
        float ringOffset = (alpha - CRITICAL * 1.0022) / ringWidth;
        float ring = exp(-ringOffset * ringOffset);
        if (ring > 0.01) {
          float phi = first + 2.0 * PI;
          vec3 outward = cos(phi) * toward + sin(phi) * across;
          vec3 around = cos(phi) * across - sin(phi) * toward;
          vec4 emission = diskLight(outward * 4.2, momentum * around * 0.24, 1.0);
          radiance += transmission * emission.rgb * ring * min(0.9, 0.0006 / ringWidth + 0.25);
        }

        // Hue-preserving exposure: compress brightness together so the orange
        // plasma does not wash out to white when relativistic beaming increases.
        float peak = max(radiance.r, max(radiance.g, radiance.b));
        vec3 color = radiance * ((1.0 - exp(-peak * 1.55)) / max(peak, 0.00001));
        color = pow(color, vec3(0.85));
        float border = 1.0 - smoothstep(${(EXTENT * 0.86).toFixed(3)}, ${EXTENT.toFixed(3)}, max(abs(vScreen.x), abs(vScreen.y)));
        gl_FragColor = vec4(color * opacity * border, 1.0);
      }
    `,
    // Screen blending: light only ever adds to what is behind it.
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide
  });
  const holeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), hole);
  holeMesh.frustumCulled = false;
  holeMesh.renderOrder = 2;
  scene.add(holeMesh);

  /* ---------- stars, in three depths ---------- */
  const LAYERS = [
    {share: 0.58, speed: 0.05, pointer: 5, size: [0.9, 1.3], light: [0.12, 0.34]},
    {share: 0.30, speed: 0.13, pointer: 13, size: [1.1, 1.8], light: [0.2, 0.5]},
    {share: 0.12, speed: 0.27, pointer: 28, size: [1.6, 2.5], light: [0.34, 0.8]}
  ];
  const STARS = 420;
  const seeds = new Float32Array(STARS * 3), looks = new Float32Array(STARS * 4), motions = new Float32Array(STARS * 2);
  let state = 20160;
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  for (let n = 0; n < STARS; n++) {
    // Depths are shuffled together, so drawing fewer stars keeps the mix.
    const pick = random();
    const layer = LAYERS[pick < LAYERS[0].share ? 0 : pick < LAYERS[0].share + LAYERS[1].share ? 1 : 2];
    seeds.set([random(), random(), 0], n * 3);
    looks.set([
      layer.size[0] + (layer.size[1] - layer.size[0]) * random(),
      layer.light[0] + (layer.light[1] - layer.light[0]) * random() ** 2,
      random() * 6.283, random()
    ], n * 4);
    motions.set([layer.speed, layer.pointer], n * 2);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
  starGeometry.setAttribute("look", new THREE.BufferAttribute(looks, 4));
  starGeometry.setAttribute("motion", new THREE.BufferAttribute(motions, 2));
  const stars = new THREE.ShaderMaterial({
    uniforms: {
      view: {value: new THREE.Vector2(1, 1)}, center: hole.uniforms.center, reach: {value: 1},
      veil: {value: 0}, travel: {value: 0}, pointer: {value: new THREE.Vector2()}, clock: {value: 0}, ratio: {value: 1}
    },
    vertexShader: `
      attribute vec4 look;
      attribute vec2 motion;
      uniform vec2 view, center, pointer;
      uniform float reach, travel, clock, ratio, veil;
      varying vec4 vLight;
      void main() {
        vec2 area = view + 160.0;
        vec2 place = position.xy * area - pointer * motion.y;
        place.y -= travel * motion.x;
        place = mod(place, area) - 80.0;
        // Thin-lens image of a distant star: pushed outward around the hole.
        vec2 away = place - center;
        float gap = max(length(away), 0.5);
        float seen = 0.5 * (gap + sqrt(gap * gap + 4.0 * reach * reach));
        float squeeze = reach / seen;
        float gain = min(1.0 / max(1.0 - pow(squeeze, 4.0), 0.25), 2.4);
        vec2 page = center + away / gap * seen;
        float twinkle = 0.86 + 0.14 * sin(clock * (0.5 + look.w) + look.z);
        // Mostly warm white, a few embers and a few cold ones.
        vec3 tint = look.w > 0.93 ? vec3(1.0, 0.62, 0.36) : look.w < 0.10 ? vec3(0.72, 0.83, 1.0) : vec3(1.0, 0.98, 0.94);
        float cover = smoothstep(veil * 0.55, veil * 0.9 + 1.0, seen);
        vLight = vec4(tint, look.y * twinkle * gain * cover);
        gl_Position = projectionMatrix * vec4(page, 0.0, 1.0);
        gl_PointSize = max(look.x * ratio * 1.7, 1.6);
      }
    `,
    fragmentShader: `
      precision mediump float;
      varying vec4 vLight;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vLight.rgb * vLight.a * (1.0 - smoothstep(0.35, 1.0, d)), 1.0);
      }
    `,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    depthTest: false, depthWrite: false, transparent: true
  });
  const field = new THREE.Points(starGeometry, stars);
  field.frustumCulled = false;
  field.renderOrder = 1;
  scene.add(field);

  /* ---------- the journey: where the hole sits at each part of the page ---------- */
  let stops = [], homeEnds = 0, orbits = null;
  let scrollNow = window.scrollY, scrollSmooth = scrollNow;
  const box = element => {
    const r = element.getBoundingClientRect();
    return {x: r.left + r.width / 2, y: r.top + r.height / 2 + window.scrollY, top: r.top + window.scrollY, width: r.width, height: r.height};
  };
  function plan() {
    const vh = window.innerHeight, vw = width, small = vw <= 800;
    const start = box(pad), unit = Math.min(start.width, start.height) / 2;
    const about = document.getElementById("about"), explore = document.getElementById("explore");
    const thought = document.querySelector(".thought"), stage = document.querySelector(".connect-stage");
    // "page" stops stay glued to the page; the others float in the window.
    const home = {page: true, x: start.x, y: start.y, unit, free: 1, tilt: homeView.y, light: 1, rim: 9.5};
    stops = [{at: 0, ...home}];
    const leave = Math.max(0, start.y - vh * 0.52);
    if (leave > 0) stops.push({at: leave, ...home});
    homeEnds = leave;
    orbits?.measure();
    if (preference.matches) {
      // No travelling for readers who asked for less motion.
      stops = [{at: 0, ...home}];
    } else {
      if (about) stops.push({at: box(about).top - vh * 0.12, x: vw * (small ? 0.92 : 0.93), y: vh * (small ? 0.2 : 0.3), unit: unit * (small ? 0.8 : 0.66), free: 0.4, tilt: 0.2, light: small ? 0.16 : 0.34, rim: 9.5});
      if (explore) stops.push({at: box(explore).top - vh * 0.1, x: vw * (small ? 0.8 : 0.56), y: vh * (small ? 0.13 : 0.24), unit: unit * (small ? 0.3 : 0.27), free: 0, tilt: 0.3, light: small ? 0.5 : 0.8, rim: 9.5});
      if (thought) stops.push({at: box(thought).top - vh * 0.35, x: vw * (small ? 0.7 : 0.72), y: vh * 0.34, unit: unit * 0.4, free: 0, tilt: 0.55, light: 0.3, rim: 8});
    }
    if (stage) {
      const end = box(stage);
      const words = stage.querySelector(".connect-words");
      const need = words ? words.getBoundingClientRect() : {width: 400, height: 260};
      // Large enough for the closing words to sit inside the shadow.
      const radius = Math.max(Math.hypot(need.width, need.height * 0.72) / 2 * 1.13, 150);
      const finale = {page: true, x: end.x, y: end.y, unit: radius / SHADOW, free: 0, tilt: 1.2, light: small ? 0.7 : 0.8, rim: small ? 5.0 : 5.1};
      stops.push({at: end.y - vh * 0.5, ...finale});
      if (preference.matches) stops = [stops[0], {at: end.y - vh, ...finale, cut: true}];
    }
    stops = stops.filter((stop, i) => i === 0 || stop.at > stops[i - 1].at + 1 || stop.cut);
  }
  const ease = t => t * t * t * (t * (6 * t - 15) + 10);
  const pose = {x: 0, y: 0, unit: 1, free: 1, tilt: homeView.y, light: 1, rim: 9.5};
  function place(scroll) {
    let i = 0;
    while (i < stops.length - 1 && scroll >= stops[i + 1].at) i++;
    const a = stops[i], b = stops[i + 1];
    const t = b && !b.cut ? ease(Math.min(1, Math.max(0, (scroll - a.at) / (b.at - a.at)))) : 0;
    const y = stop => stop.page ? stop.y - scroll : stop.y;
    const next = b && !b.cut ? b : a;
    pose.x = a.x + (next.x - a.x) * t;
    pose.y = y(a) + (y(next) - y(a)) * t;
    // Sizes interpolate by ratio, which reads as steady travel toward the viewer.
    pose.unit = a.unit * (next.unit / a.unit) ** t;
    pose.free = a.free + (next.free - a.free) * t;
    pose.tilt = a.tilt + (next.tilt - a.tilt) * t;
    pose.light = a.light + (next.light - a.light) * t;
    pose.rim = a.rim + (next.rim - a.rim) * t;
  }

  /* ---------- drawing ---------- */
  function resize() {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const cap = width <= 800 ? 1100000 : 2600000;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(cap / (width * height))) * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.right = width;
    camera.bottom = height;
    camera.updateProjectionMatrix();
    stars.uniforms.view.value.set(width, height);
    stars.uniforms.ratio.value = ratio;
    // Fewer stars on a small window: keep the density steady.
    starGeometry.setDrawRange(0, Math.min(STARS, Math.round(width * height / 5200)));
    plan();
    wake();
  }
  function apply(delta = 0) {
    const u = hole.uniforms;
    place(scrollSmooth);
    const trip = orbits?.travel(width, height);
    if (trip) {
      for (const key of ["x", "y", "tilt", "light"]) pose[key] += (trip[key] - pose[key]) * trip.t;
      pose.unit *= (trip.unit / pose.unit) ** trip.t;
    }
    const near = Math.min(1, pose.unit / 300);
    u.center.value.set(pose.x - pointer.x * 9 * near, pose.y - pointer.y * 7 * near);
    u.unit.value = pose.unit;
    u.opacity.value = pose.light;
    u.rim.value = pose.rim;
    // Seen from above, the disk covers the stars behind it.
    stars.uniforms.veil.value = pose.unit * Math.min(1, Math.max(0, (Math.abs(u.orbit.value.y) - 0.6) / 0.5));
    u.orbit.value.set(orbit.x, pose.tilt + (orbit.y - homeView.y) * pose.free + pointer.y * 0.018 * pose.free);
    u.time.value = elapsed * (gravity?.PLAYBACK_RATE || 12);
    stars.uniforms.reach.value = pose.unit * SHADOW * 1.35;
    stars.uniforms.travel.value = scrollSmooth;
    stars.uniforms.pointer.value.set(pointer.x, pointer.y);
    stars.uniforms.clock.value = elapsed;
    const edge = pose.unit * EXTENT;
    orbits?.update({
      delta, width, height, center: u.center.value, unit: pose.unit, yaw: u.orbit.value.x, elevation: u.orbit.value.y,
      scroll: scrollSmooth, ends: homeEnds, ratio: renderer.getPixelRatio(), isPaused: paused
    });
    holeMesh.visible = pose.light > 0.004 && pose.y > -edge && pose.y < height + edge;
  }
  function draw(now) {
    frame = 0;
    if (!ready || lost || document.hidden) return;
    const moving = Math.abs(scrollNow - scrollSmooth) > 0.3
      || Math.abs(pointer.targetX - pointer.x) + Math.abs(pointer.targetY - pointer.y) > 0.004
      || orbit.distanceToSquared(target) > 1e-8 || Boolean(drag) || Boolean(orbits?.busy);
    // Gas alone needs 30 frames a second; travel uses every frame available.
    if (!moving && !paused && lastDraw && now - lastDraw < 30) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const delta = previous ? Math.min((now - previous) / 1000, 0.15) : 1 / 60;
    previous = now; lastDraw = now;
    if (!paused) {
      elapsed += delta;
      if (body && !body.outcome) {
        gravity.advance(body, delta * gravity.PLAYBACK_RATE);
        hole.uniforms.bodyPosition.value.set(...body.p);
        hole.uniforms.bodyVelocity.value.set(...body.v);
        hole.uniforms.bodyEnergy.value = body.E;
        if (body.outcome) {
          hole.uniforms.bodyActive.value = 0;
          setBodyStatus(body.outcome);
        } else if (body.r < 1.6 && body.u < 0) setBodyStatus("redshifting");
        else if (body.mode === "orbit" && body.age > 4) setBodyStatus("orbiting");
        updateReadout(Boolean(body.outcome));
      }
    }
    const follow = rate => preference.matches ? 1 : 1 - Math.exp(-delta * rate);
    // Camera interaction remains available while the gas animation is paused.
    orbit.lerp(target, follow(12));
    if (orbit.distanceToSquared(target) <= 1e-8) orbit.copy(target);
    scrollSmooth += (scrollNow - scrollSmooth) * follow(11);
    if (Math.abs(scrollNow - scrollSmooth) <= 0.3) scrollSmooth = scrollNow;
    pointer.x += (pointer.targetX - pointer.x) * follow(4);
    pointer.y += (pointer.targetY - pointer.y) * follow(4);
    apply(delta);
    renderer.render(scene, camera);
    // Step the resolution down on machines that cannot keep up.
    if (delta > 0.055 && delta < 0.15) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 0.5);
    if (slowFrames > 20 && quality > 0.55) {
      quality = Math.max(0.55, quality - 0.15);
      slowFrames = 0;
      resize();
    }
    if (!paused || moving) wake();
    else previous = 0;
  }
  function wake() {
    if (!frame && ready && !lost && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function sync() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0; previous = 0; lastDraw = 0;
    button.hidden = !ready || lost;
    if (resetButton) resetButton.hidden = !ready || lost;
    if (simulationPanel) simulationPanel.hidden = !ready || lost || !gravity;
    pad.tabIndex = ready && !lost ? 0 : -1;
    document.documentElement.classList.toggle("motion-paused", paused);
    button.setAttribute("aria-pressed", String(paused));
    button.setAttribute("aria-label", paused ? "Play black hole animation" : "Pause black hole animation");
    button.querySelector(".motion-label").textContent = paused ? "Play animation" : "Pause animation";
    button.querySelector(".motion-icon").textContent = paused ? "▷" : "Ⅱ";
    wake();
  }

  /* ---------- input ---------- */
  window.addEventListener("scroll", () => { scrollNow = window.scrollY; wake(); }, {passive: true});
  window.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || preference.matches || paused) return;
    pointer.targetX = event.clientX / width * 2 - 1;
    pointer.targetY = event.clientY / Math.max(1, window.innerHeight) * 2 - 1;
    wake();
  }, {passive: true});
  document.documentElement.addEventListener("pointerleave", () => { pointer.targetX = pointer.targetY = 0; wake(); });
  button.addEventListener("click", () => {
    paused = !paused;
    if (paused) pointer.targetX = pointer.targetY = 0;
    sync();
  });
  preference.addEventListener("change", event => {
    paused = event.matches; pointer.targetX = pointer.targetY = 0; orbit.copy(target); plan(); sync();
  });
  function requestView() {
    target.y = THREE.MathUtils.clamp(target.y, -1.4, 1.4);
    wake();
  }
  function resetView() {
    // Return along the shortest horizontal arc, even after several revolutions.
    const turn = Math.PI * 2;
    target.set(Math.round(orbit.x / turn) * turn, homeView.y);
    requestView();
  }
  function endDrag(event) {
    if (!drag || (event && event.pointerId !== undefined && event.pointerId !== drag.id)) return;
    const id = drag.id;
    drag = null;
    pad.classList.remove("is-dragging");
    if (pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
  }
  pad.addEventListener("pointerdown", event => {
    if (!ready || lost || drag || !event.isPrimary || event.button !== 0) return;
    if (event.pointerType === "mouse") event.preventDefault();
    pad.classList.add("by-pointer");
    pad.focus({preventScroll: true});
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    pad.setPointerCapture(event.pointerId);
    pad.classList.add("is-dragging");
  });
  pad.addEventListener("pointermove", event => {
    if (!drag || event.pointerId !== drag.id) return;
    const bounds = pad.getBoundingClientRect();
    target.x -= (event.clientX - drag.x) / Math.max(bounds.width, 1) * Math.PI * 2;
    target.y += (event.clientY - drag.y) / Math.max(bounds.height, 1) * Math.PI * -1;
    drag.x = event.clientX;
    drag.y = event.clientY;
    requestView();
  });
  pad.addEventListener("pointerup", endDrag);
  pad.addEventListener("pointercancel", endDrag);
  pad.addEventListener("lostpointercapture", endDrag);
  window.addEventListener("blur", () => endDrag());
  pad.addEventListener("blur", () => pad.classList.remove("by-pointer"));
  pad.addEventListener("keydown", event => {
    pad.classList.remove("by-pointer");
    const step = event.shiftKey ? 0.3 : 0.12;
    switch (event.key) {
      case "ArrowLeft": target.x += step; break;
      case "ArrowRight": target.x -= step; break;
      case "ArrowUp": target.y += step; break;
      case "ArrowDown": target.y -= step; break;
      case "Home": event.preventDefault(); resetView(); return;
      default: return;
    }
    event.preventDefault();
    requestView();
  });
  if (resetButton) resetButton.addEventListener("click", resetView);

  /* ---------- test particle ---------- */
  function setBodyStatus(next) {
    if (!simulationStatus || next === bodyState) return;
    bodyState = next;
    const messages = {
      flyby: "Unbound approach — energy and angular momentum determine whether the particle turns back.",
      orbit: "Circular orbit at 6 horizon radii — safely outside the innermost stable circular orbit.",
      plunge: "Infall — following the particle in the distant observer's time coordinate.",
      redshifting: "Approaching the horizon — the marker slows and fades from gravitational and Doppler redshift.",
      faded: "Faded near the horizon. A distant observer does not see a finite-time crossing; the particle crosses in finite proper time.",
      escaped: "Scattered back outward on an unbound orbit — it did not cross the event horizon.",
      orbiting: "Stable relativistic orbit at 6 horizon radii. Drag to inspect it from another angle.",
      clear: "Choose a trajectory, then launch. You can drag the view while it moves."
    };
    simulationStatus.textContent = messages[next] || messages.clear;
  }
  let readoutAt = 0;
  function updateReadout(force = false) {
    const readout = document.querySelector(".simulation-readout");
    if (!readout) return;
    if (!body) { readout.textContent = ""; return; }
    if (!force && body.t - readoutAt < 1) return;
    readoutAt = body.t;
    const radius = body.r < 1.001 ? "1 + " + (body.r - 1).toExponential(1) : body.r.toFixed(3);
    const speed = body.localSpeed > 0.999 ? ">0.999" : body.localSpeed.toFixed(3);
    const clock = body.clockRate < 0.001 ? "<0.001" : body.clockRate.toFixed(3);
    readout.textContent = "Radius " + radius + " Rₛ · Local speed " +
      speed + " c · Particle clock " + clock + " × distant clock";
  }
  document.querySelector(".launch-object")?.addEventListener("click", () => {
    if (!ready || lost || !gravity) return;
    body = gravity.create(document.getElementById("trajectory").value);
    hole.uniforms.bodyPosition.value.set(...body.p);
    hole.uniforms.bodyVelocity.value.set(...body.v);
    hole.uniforms.bodyEnergy.value = body.E;
    hole.uniforms.bodyActive.value = 1;
    bodyState = "";
    setBodyStatus(body.mode);
    readoutAt = 0;
    updateReadout(true);
    paused = false; // Launch is an explicit request to play the simulation.
    sync();
  });
  document.querySelector(".clear-object")?.addEventListener("click", () => {
    body = null;
    hole.uniforms.bodyActive.value = 0;
    setBodyStatus("clear");
    updateReadout(true);
    wake();
  });

  /* ---------- start ---------- */
  document.addEventListener("visibilitychange", sync);
  if ("ResizeObserver" in window) {
    new ResizeObserver(resize).observe(canvas);
    // Opening a panel or loading a font moves the sections below it.
    new ResizeObserver(() => { plan(); wake(); }).observe(document.querySelector(".page-shell"));
  } else window.addEventListener("resize", resize);
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault(); endDrag(); lost = true; sync(); fail();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false; ready = true;
    if (notice) notice.hidden = true;
    document.documentElement.classList.add("cosmos-ready");
    resize(); sync();
  });
  resize();
  renderer.compile(scene, camera);
  if (renderer.info.programs.some(program => program.diagnostics?.runnable === false)) { fail(); renderer.dispose(); return; }
  ready = true;
  document.documentElement.classList.add("cosmos-ready");
  // The repositories behind the hole. If they cannot be drawn, the hole goes on alone.
  orbits = window.HamOrbits?.({THREE, scene, shadow: SHADOW, wake, still: () => preference.matches}) || null;
  if (orbits) {
    renderer.compile(scene, camera);
    if (renderer.info.programs.some(program => program.diagnostics?.runnable === false)) {
      scene.remove(...orbits.parts);
      orbits = null;
    } else orbits.measure();
  }
  sync();
})();
