/* Every public repository, in orbit behind the black hole: the same order,
 * colours and sizes as projects.xhmrnz.me/repositories.html. The hero button
 * lights them up, and sends them into the hole on the way to the projects,
 * together with the blocks it is built from (ring.js).
 * The repositories button is built from cubes (cubes.js). They fly off to form
 * the map that the repositories page opens with.
 * Drawn inside the scene of cosmos.js, underneath the hole itself.
 */
window.HamOrbits = ({THREE, scene, shadow, wake, still}) => {
  const COLORS = {
    Rust: "#ff6b2c", Java: "#f0ad3d", Kotlin: "#a97bff", JavaScript: "#efe04e", TypeScript: "#4f9bff",
    HTML: "#ff4f56", CSS: "#5b7dff", PHP: "#8c93ff", Dart: "#2fc4e6", Python: "#57b87b"
  };
  // Saved copy, latest push first, for when GitHub does not answer: [language, KB].
  const SAVED = [["Rust",2655],["JavaScript",94],["",15],["",0],["Java",108],["CSS",8284],["Dart",1605],["Dart",4230],["Java",108],["Java",625],["Java",126],["Java",717],["Java",143],["Java",270],["Java",14377],["Java",298],["HTML",200],["Java",136],["Java",601],["Java",619],["Java",137],["Dart",109],["Dart",517],["JavaScript",15],["HTML",18014],["JavaScript",480],["JavaScript",300],["PHP",4923],["JavaScript",6776]];
  const HIDDEN = ["xhmrnz", "xhmrnz.github.io", "projects"];
  const MAX = 40, DUST = 9000, INNER = 1.2, OUTER = 3.3, FAR = 7, ROLL = -0.07;
  const link = document.querySelector("[data-orbit-link]");
  const hero = document.getElementById("home");
  if (!link || !hero) return null;

  /* ---------- drawing ---------- */
  const vectors = () => Array.from({length: MAX}, () => new THREE.Vector4());
  const uniforms = () => ({
    path: {value: vectors()},   // orbit radius, angle, tilt, node
    look: {value: vectors()},   // colour, radius in units
    center: {value: new THREE.Vector2()}, unit: {value: 1}, reach: {value: 1},
    view: {value: new THREE.Vector2()}, quiet: {value: new THREE.Vector4()}, bottom: {value: 0},
    glow: {value: 0}, fall: {value: 0}, fade: {value: 0}, count: {value: 1}, ratio: {value: 1}
  });
  const shared = uniforms(), chart = uniforms();
  const common = `
    uniform vec4 path[${MAX}], look[${MAX}];
    uniform vec2 center, view;       // view: yaw, elevation
    uniform float unit, reach, bottom, glow, fall, fade, count, ratio;
    uniform vec4 quiet;              // where the words are: centre, half size
    float fallOf(float i) { return clamp(fall * 1.45 - i / count * 0.45, 0.0, 1.0); }
    // Page position and nearness of a point on orbit i.
    vec3 seen(vec4 o, float angle, vec2 stray, float t) {
      float r = (o.x + stray.x) * (1.0 - t * t);
      angle += t * t * 2.6;
      vec3 p = vec3(cos(angle), sin(angle - o.w) * o.z, sin(angle)) * r;
      p.y += stray.y * (1.0 - t);
      vec3 toward = vec3(sin(view.x) * cos(view.y), sin(view.y), cos(view.x) * cos(view.y));
      vec3 right = vec3(cos(view.x), 0.0, -sin(view.x));
      vec3 up = cross(right, -toward);
      float near = ${FAR.toFixed(1)} / (${FAR.toFixed(1)} - dot(p, toward));
      vec2 s = vec2(dot(p, right), dot(p, up)) * near;
      s = vec2(${Math.cos(ROLL).toFixed(6)} * s.x - (${Math.sin(ROLL).toFixed(6)}) * s.y,
               ${Math.sin(ROLL).toFixed(6)} * s.x + ${Math.cos(ROLL).toFixed(6)} * s.y);
      vec2 away = vec2(s.x, -s.y) * unit;
      // Bent around the hole like the stars, so nothing shows inside the shadow.
      float gap = max(length(away), 0.5), bend = reach * (1.0 - t);
      return vec3(center + away / gap * 0.5 * (gap + sqrt(gap * gap + 4.0 * bend * bend)), near);
    }
    float levelAt(vec2 page, float t) {
      vec2 out_ = max(abs(page - quiet.xy) - quiet.zw, 0.0);
      float words = 1.0 - smoothstep(0.0, 130.0, length(out_));
      return fade * mix(1.0, mix(0.2, 0.42, glow), words)
        * (1.0 - smoothstep(bottom - 110.0, bottom + 10.0, page.y))
        * smoothstep(-20.0, 120.0, page.y) * (1.0 - smoothstep(0.7, 1.0, t));
    }
  `;
  const material = (vertexShader, fragmentShader, destination) => values => new THREE.ShaderMaterial({
    uniforms: values, vertexShader: common + vertexShader, fragmentShader,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: destination,
    depthTest: false, depthWrite: false, transparent: true
  });

  let state = 7919;
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  const dustPlace = new Float32Array(DUST * 3), dustStray = new Float32Array(DUST * 2);
  function scatter(count) {
    for (let n = 0; n < DUST; n++) {
      // Longer orbits get more pieces, and every orbit is densest behind its body.
      const i = Math.min(count - 1, Math.floor(count * (Math.sqrt(0.16 + random() * 1.8) - 0.4)));
      const back = random() < 0.4 ? 1.7 * random() ** 1.6 : random() * Math.PI * 2;
      const loose = 0.006 + 0.016 * Math.min(1, back / 2);
      dustPlace.set([i, back, random()], n * 3);
      dustStray.set([(random() + random() - 1) * loose * 1.6, (random() - 0.5) * loose], n * 2);
    }
  }
  scatter(SAVED.length);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPlace, 3));
  dustGeometry.setAttribute("stray", new THREE.BufferAttribute(dustStray, 2));
  const dustLook = material(`
    attribute vec2 stray;
    varying vec3 vLight;
    void main() {
      int i = int(position.x + 0.5);
      float t = fallOf(position.x + position.y * 0.6);
      vec4 o = path[i];
      vec3 at = seen(o, o.y - position.y, stray, t);
      float trail = exp(-position.y * 1.9);
      vec3 tint = mix(vec3(0.62, 0.58, 0.53), look[i].rgb, clamp(trail * 1.5 + glow * 0.5, 0.0, 1.0));
      float light = mix(0.27, 0.42, glow) + trail * mix(0.62, 1.15, glow);
      vLight = tint * light * (0.35 + 0.9 * position.z) * levelAt(at.xy, t);
      gl_Position = projectionMatrix * vec4(at.xy, 0.0, 1.0);
      gl_PointSize = max((1.1 + position.z * 1.1) * at.z * ratio * 1.35, 1.5);
    }
  `, `
    precision mediump float;
    varying vec3 vLight;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(vLight * (1.0 - smoothstep(0.3, 1.0, d)), 1.0);
    }
  `, THREE.OneFactor);

  const bodyGeometry = new THREE.BufferGeometry();
  bodyGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3).map((_, n) => n % 3 ? 0 : n / 3), 3));
  const bodyLook = material(`
    varying vec4 vLook;
    varying vec3 vLamp;   // direction of the hole, seen from this body; sprite edge
    varying float vGlow;
    void main() {
      int i = int(position.x + 0.5);
      float t = fallOf(position.x);
      vec4 o = path[i];
      vec3 at = seen(o, o.y, vec2(0.0), t);
      float radius = look[i].w * unit * at.z * (1.0 + glow * 0.18) * (1.0 - 0.6 * t);
      vLook = vec4(look[i].rgb, levelAt(at.xy, t));
      vec2 lamp = normalize(center - at.xy + 0.001);
      vLamp = vec3(lamp, 1.2 / max(radius * ratio, 1.0));
      vGlow = glow;
      gl_Position = projectionMatrix * vec4(at.xy, 0.0, 1.0);
      gl_PointSize = radius * 6.0 * ratio;   // the sphere fills a third, the rest is its light
    }
  `, `
    precision highp float;
    varying vec4 vLook;
    varying vec3 vLamp;
    varying float vGlow;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 p = (gl_PointCoord - 0.5) * 6.0;
      float d = length(p);
      float disc = 1.0 - smoothstep(1.0 - vLamp.z, 1.0 + vLamp.z, d);
      vec3 n = vec3(p, sqrt(max(1.0 - d * d, 0.0)));
      float lit = max(dot(n, normalize(vec3(vLamp.xy, 0.55))), 0.0);
      // Built from little blocks, like the bodies on the repositories page.
      float grain = 0.72 + 0.5 * hash(floor(p * 4.5));
      vec3 sphere = vLook.rgb * (0.1 + lit * mix(0.8, 1.15, vGlow)) * grain;
      float halo = pow(max(1.0 - d / 3.0, 0.0), 3.0) * mix(0.1, 0.42, vGlow);
      vec3 color = mix(vLook.rgb * halo, sphere + vLook.rgb * halo * 0.4, disc);
      gl_FragColor = vec4(color, disc) * vLook.a;
    }
  `, THREE.OneMinusSrcAlphaFactor);
  // The map shares the points and draws fewer of them.
  const fewGeometry = new THREE.BufferGeometry();
  ["position", "stray"].forEach(name => fewGeometry.setAttribute(name, dustGeometry.attributes[name]));
  fewGeometry.setDrawRange(0, 5000);
  const layer = (geometry, look, order) => {
    const points = new THREE.Points(geometry, look);
    points.frustumCulled = false;
    points.renderOrder = order;
    scene.add(points);
    return points;
  };
  const dust = layer(dustGeometry, dustLook(shared), 1.1), bodies = layer(bodyGeometry, bodyLook(shared), 1.2);
  const chartDust = layer(fewGeometry, dustLook(chart), 1.3), chartBodies = layer(bodyGeometry, bodyLook(chart), 1.4);

  /* ---------- the repositories ---------- */
  let planets = [], arrived = false;
  function settle(list) {
    planets = list.slice(0, MAX).map(([language, size, name], i) => ({
      name, angle: 0.9 + i * 2.399963, tilt: Math.sin(i * 1.7) * 0.05, node: i * 0.9, radius: 0.007 + 0.0052 * Math.log10(1 + size)
    }));
    planets.forEach((planet, i) => {
      const color = new THREE.Color(COLORS[list[i][0]] || "#b5b0a6");
      shared.look.value[i].set(color.r, color.g, color.b, planet.radius);
      chart.look.value[i].copy(shared.look.value[i]);
    });
    shared.count.value = chart.count.value = planets.length;
    tally(list);
    bodyGeometry.setDrawRange(0, planets.length);
    scatter(planets.length);
    dustGeometry.attributes.position.needsUpdate = dustGeometry.attributes.stray.needsUpdate = true;
    document.querySelectorAll("[data-orbit-count]").forEach(el => { el.textContent = list.length; });
    arrived = true;
    wake();
  }
  // The most used languages, as on the filter chips of the repositories page.
  function tally(list) {
    const box = document.querySelector("[data-orbit-languages]");
    if (!box) return;
    const totals = new Map();
    list.forEach(([language]) => { if (COLORS[language]) totals.set(language, (totals.get(language) || 0) + 1); });
    box.replaceChildren(...[...totals].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([language, total]) => {
      const item = document.createElement("span");
      item.textContent = language + " " + total;
      item.style.setProperty("--dot", COLORS[language]);
      return item;
    }));
  }
  (async () => {
    const saved = SAVED.map((entry, i) => i ? entry : [...entry, "pingcardia"]);
    try {
      const stop = new AbortController();
      setTimeout(() => stop.abort(), 1800);
      const response = await fetch("https://api.github.com/users/xhmrnz/repos?per_page=100&sort=pushed", {signal: stop.signal});
      if (!response.ok) throw new Error(String(response.status));
      const list = (await response.json())
        .filter(r => !r.fork && !r.archived && !HIDDEN.includes(r.name))
        .sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at))
        .map(r => [r.language, r.size || 0, r.name]);
      settle(list.length ? list : saved);
    } catch { settle(saved); }
  })();

  /* ---------- layout ---------- */
  const words = {x: 0, y: 0, w: 0, h: 0};
  let heroBottom = 0;
  function measure() {
    // The space the words really take, not the wider column around them.
    const range = document.createRange();
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    hero.querySelectorAll("h1, .hero-description, .hero-actions").forEach(el => {
      range.selectNodeContents(el);
      for (const r of range.getClientRects()) {
        if (!r.width || r.width > innerWidth * 0.98) continue;
        left = Math.min(left, r.left); right = Math.max(right, r.right);
        top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom);
      }
    });
    if (left < right) Object.assign(words, {x: (left + right) / 2, y: (top + bottom) / 2 + scrollY, w: (right - left) / 2, h: (bottom - top) / 2});
    heroBottom = hero.getBoundingClientRect().bottom + scrollY;
  }

  /* ---------- buttons ---------- */
  const tag = document.querySelector(".orbit-tag");
  let paused = false;
  function gate(element, {stage, wait, state, ready}) {
    const gateway = {element, hover: false, preview: false, leaving: 0, get lit() { return this.hover || this.preview; }};
    if (!element) return gateway;
    const spinner = element.querySelector(".orbit-icon")?.getAnimations?.({subtree: true}) || [];
    const lightUp = on => {
      gateway.hover = on;
      spinner.forEach(animation => animation.updatePlaybackRate(on ? 3.5 : 1));
      stage.classList.toggle("is-calling", on);
      wake();
    };
    element.addEventListener("pointerenter", () => lightUp(true));
    element.addEventListener("pointerleave", () => { if (!gateway.leaving) lightUp(false); });
    element.addEventListener("pointercancel", () => lightUp(false));
    element.addEventListener("focus", () => { if (element.matches(":focus-visible")) lightUp(true); });
    element.addEventListener("blur", () => { if (!gateway.leaving) lightUp(false); });
    element.addEventListener("click", event => {
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (still() || paused || !arrived || !ready()) return;
      event.preventDefault();
      if (gate.busy) return;
      gate.busy = true;
      lightUp(true);
      gateway.leaving = performance.now();
      document.documentElement.classList.add(state);
      // A timer, not the animation, opens the page: a slow machine still gets there.
      setTimeout(() => { location.href = element.href; }, wait);
    });
    // Coming back with the Back button may restore this page as it was left.
    addEventListener("pageshow", event => {
      if (!event.persisted) return;
      gate.busy = false;
      gateway.leaving = 0;
      document.documentElement.classList.remove(state);
      lightUp(false);
    });
    return gateway;
  }
  // Touchscreens have no hover: show once what a button leads to.
  const touch = matchMedia("(hover: none)").matches;
  const show = gateway => {
    const calling = on => { gateway.preview = on; if (gateway === map) mapLink.parentElement.classList.toggle("is-calling", on || gateway.hover); wake(); };
    calling(true);
    setTimeout(calling, 2600, false);
  };

  const main = gate(link, {stage: hero, wait: 620, state: "is-departing", ready: () => shared.fade.value > 0.5});
  if (touch && !still()) setTimeout(show, 2200, main);

  const MAP = 950;   // milliseconds from the button to the full map
  const mapLink = document.querySelector("[data-map-link]");
  const map = gate(mapLink, {stage: mapLink?.parentElement, wait: MAP + 90, state: "is-mapping", ready: () => Boolean(cubes?.near)});
  if (touch && mapLink && "IntersectionObserver" in window && !still()) {
    const once = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      once.disconnect();
      setTimeout(show, 500, map);
    }, {rootMargin: "0px 0px -22% 0px"});
    once.observe(mapLink);
  }

  /* ---------- every frame ---------- */
  let speed = 1, shown = 0;
  // The same projection as in the shader, for the name beside Pingcardia.
  function locate(planet, orbit) {
    const {x: yaw, y: tilt} = shared.view.value, unit = shared.unit.value;
    const px = Math.cos(planet.angle) * orbit, py = Math.sin(planet.angle - planet.node) * planet.tilt * orbit, pz = Math.sin(planet.angle) * orbit;
    const flat = px * Math.sin(yaw) + pz * Math.cos(yaw);
    const near = FAR / (FAR - (flat * Math.cos(tilt) + py * Math.sin(tilt)));
    const sx = (px * Math.cos(yaw) - pz * Math.sin(yaw)) * near, sy = (py * Math.cos(tilt) - flat * Math.sin(tilt)) * near;
    const ax = (Math.cos(ROLL) * sx - Math.sin(ROLL) * sy) * unit, ay = -(Math.sin(ROLL) * sx + Math.cos(ROLL) * sy) * unit;
    const gap = Math.max(Math.hypot(ax, ay), 0.5), bend = shared.reach.value;
    const grow = 0.5 * (gap + Math.sqrt(gap * gap + 4 * bend * bend)) / gap;
    return {x: shared.center.value.x + ax * grow, y: shared.center.value.y + ay * grow, near};
  }
  const orbitOf = (i, end) => INNER + (end - INNER) * i / Math.max(1, planets.length - 1);
  const smooth = t => t * t * t * (t * (6 * t - 15) + 10);
  // How far the page has turned into the map, 0 to 1.
  const progress = () => map.leaving ? smooth(Math.min(1, (performance.now() - map.leaving) / MAP)) : 0;

  /* The map: every orbit in the place the repositories page shows it. */
  function updateChart(width, height, ratio) {
    const t = progress(), tall = width <= 800;
    chartDust.visible = chartBodies.visible = t > 0.02;
    chart.unit.value = width * (tall ? 0.165 : 0.115);
    chart.center.value.set(width * (tall ? 0.5 : 0.7), height * (tall ? 0.3 : 0.495));
    // The angle the repositories page looks from.
    chart.view.value.set(0.35, 0.6);
    chart.glow.value = 1;
    chart.fade.value = Math.max(0, (t - 0.45) / 0.55);
    chart.reach.value = 0;
    chart.quiet.value.set(-1e5, -1e5, 0, 0);
    chart.bottom.value = 1e5;
    chart.ratio.value = ratio;
    if (map.leaving) planets.forEach((planet, i) => {
      chart.path.value[i].set(orbitOf(i, OUTER), planet.angle, planet.tilt, planet.node);
    });
  }
  const cubes = mapLink && window.HamCubes ? window.HamCubes({THREE, button: mapLink, common, chart, still, wake}) : null;
  const ring = window.HamRing ? window.HamRing({THREE, button: link, still}) : null;
  return {
    parts: [dust, bodies, chartDust, chartBodies],
    measure,
    /* Where the black hole flies while the map opens. The hole keeps its look. */
    travel(width, height) {
      const t = progress(), tall = width <= 800;
      return t ? {t, x: width * (tall ? 0.5 : 0.7), y: height * (tall ? 0.3 : 0.495), unit: width * (tall ? 0.13 : 0.08), tilt: 0.6, light: 1} : null;
    },
    get busy() {
      return Boolean(main.leaving || map.leaving) || Math.abs(shared.fade.value - shown) > 0.005
        || (shared.fade.value > 0.004 && Math.abs(shared.glow.value - (main.lit ? 1 : 0)) > 0.01)
        || Boolean(cubes?.busy || ring?.busy);
    },
    update({delta, width, height, center, unit, yaw, elevation, scroll, ends, ratio, isPaused}) {
      paused = isPaused;
      const quick = still();
      const ease = rate => quick ? 1 : 1 - Math.exp(-delta * rate);
      const lit = main.lit ? 1 : 0;
      speed += ((lit || map.leaving ? 4.5 : 1) - speed) * ease(3);
      if (!isPaused && !quick) planets.forEach((planet, i) => { planet.angle += 0.085 * orbitOf(i, OUTER) ** -1.5 * speed * delta; });
      updateChart(width, height, ratio);
      cubes?.update({delta: isPaused ? 0 : delta, ease, width, height, lit: map.lit, leaving: map.leaving ? progress() : 0, count: planets.length, isPaused});
      ring?.update({
        delta: isPaused ? 0 : delta, ease, width, height, lit: main.lit, center, shadow: unit * shadow,
        leaving: main.leaving ? Math.min(1, (performance.now() - main.leaving) / 580) : 0
      });

      const away = Math.min(1, Math.max(0, (scroll - ends) / (innerHeight * 0.4)));
      shown = arrived ? 1 - away : 0;
      shared.fade.value += (shown - shared.fade.value) * ease(shown < shared.fade.value ? 14 : 2.2);
      dust.visible = bodies.visible = shared.fade.value > 0.004;
      if (!dust.visible) { tag?.classList.remove("is-shown"); return; }
      shared.glow.value += (lit - shared.glow.value) * ease(lit ? 6 : 3);
      shared.fall.value = main.leaving ? Math.min(1, (performance.now() - main.leaving) / 600) : 0;
      const reachOut = Math.max(center.x, width - center.x) / unit;
      const outer = Math.min(OUTER, Math.max(2.1, reachOut * 0.95));
      planets.forEach((planet, i) => shared.path.value[i].set(orbitOf(i, outer), planet.angle, planet.tilt, planet.node));
      shared.center.value.copy(center);
      shared.unit.value = unit;
      shared.reach.value = unit * shadow * 1.35;
      // Opened a little wider than the disk, so the orbits read as rings.
      shared.view.value.set(yaw, elevation + 0.3 * Math.cos(elevation));
      shared.quiet.value.set(words.x, words.y - scroll, words.w, words.h);
      shared.bottom.value = heroBottom - scroll;
      shared.ratio.value = ratio;
      dustGeometry.setDrawRange(0, width <= 800 ? DUST * 0.55 : DUST);
      const star = planets.findIndex(planet => planet.name === "pingcardia");
      const named = star >= 0 && lit > 0 && !main.leaving && shared.fade.value > 0.6;
      tag?.classList.toggle("is-shown", named);
      if (tag && named) {
        const at = locate(planets[star], shared.path.value[star].x);
        const gap = planets[star].radius * unit * at.near * 1.3 + 12;
        const flip = at.x > width - 150;
        const frame = tag.offsetParent.getBoundingClientRect();
        tag.style.transform = `translate(${(at.x - frame.left).toFixed(1)}px, ${(at.y - frame.top).toFixed(1)}px) translate(${flip ? `calc(-100% - ${gap}px)` : `${gap}px`}, -50%)`;
      }
    }
  };
};
