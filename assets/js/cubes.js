/* The repositories button, built from cubes. At rest they form the button and a
 * few break loose at its edge; under the pointer the whole button comes apart.
 * On the way to the repositories page every cube flies to an orbit of the map.
 * It has its own small canvas that scrolls with the page, just behind the label.
 */
window.HamCubes = ({THREE, button, common, chart, still, wake}) => {
  const ROWS = 9, MARGIN = 170;
  const values = {
    ...chart,
    box: {value: new THREE.Vector4()},       // the button in the window: left, top, width, height
    frame: {value: new THREE.Vector4()},     // the canvas in the window
    words: {value: new THREE.Vector4()}, note: {value: new THREE.Vector4()},   // centre and half size of the texts
    cell: {value: 6}, clock: {value: 0}, burst: {value: 0}, trip: {value: 0}, calm: {value: 0},
    pointer: {value: new THREE.Vector2()}, entry: {value: new THREE.Vector2()}, push: {value: 0}
  };
  const material = new THREE.ShaderMaterial({
    uniforms: values, side: THREE.DoubleSide,
    vertexShader: common + `
      attribute vec4 home;   // place on the button (0 to 1), layer, repository
      attribute vec4 seed;
      uniform vec4 box, frame, words, note;
      uniform vec2 pointer, entry;
      uniform float cell, clock, burst, trip, calm, push;
      varying vec3 vColor;
      mat3 turn(vec3 axis, float a) {
        float s = sin(a), c = cos(a), k = 1.0 - c;
        return mat3(
          c + axis.x * axis.x * k, axis.x * axis.y * k + axis.z * s, axis.x * axis.z * k - axis.y * s,
          axis.x * axis.y * k - axis.z * s, c + axis.y * axis.y * k, axis.y * axis.z * k + axis.x * s,
          axis.x * axis.z * k + axis.y * s, axis.y * axis.z * k - axis.x * s, c + axis.z * axis.z * k);
      }
      // 0 on a text, 1 clear of it.
      float clear(vec2 p, vec4 text, float soft) {
        return smoothstep(0.0, soft, length(max(abs(p - text.xy) - text.zw, 0.0)));
      }
      void main() {
        vec2 rest = box.xy + home.xy * box.zw, middle = box.xy + box.zw * 0.5;
        vec2 at = rest;
        // The back layer has no gaps, so the joints stay light.
        float size = cell * (home.z > 0.5 ? 1.02 : 0.9), angle = 0.0, depth = 0.0;

        // At rest: cubes keep breaking loose, most of them at the right-hand end.
        float end = smoothstep(0.86, 1.0, home.x), rim = step(0.4, abs(home.y - 0.5));
        float loose = step(1.0 - 0.09 * rim - 0.5 * end, seed.x) * (1.0 - home.z) * (1.0 - calm);
        float life = fract(clock * (0.05 + 0.06 * seed.y) + seed.z);
        float gone = loose * life * life;
        at += gone * (vec2(12.0 + 62.0 * seed.w, 34.0 - 100.0 * seed.y) + 14.0 * vec2(sin(life * 5.0 + seed.y * 6.3), cos(life * 4.0 + seed.w * 6.3)));
        size *= mix(1.0, smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.5, 1.0, life)), loose);
        angle += loose * life * (3.0 + 4.0 * seed.w);

        // Under the pointer: apart, starting where the pointer came in.
        float later = length((rest - entry) / box.z);
        float k = clamp(burst * 1.65 - later * 0.65, 0.0, 1.0);
        k = k * k * (3.0 - 2.0 * k);
        vec2 way = normalize((rest - middle) / box.zw + (seed.xy - 0.5) * 0.85 + 0.0001);
        // Most cubes stay close, so the button keeps its outline; a few go far.
        float reach = mix(5.0, 66.0, pow(seed.z, 3.2));
        vec2 sway = vec2(sin(clock * (0.5 + seed.x) + seed.y * 6.3), cos(clock * (0.45 + seed.z) + seed.x * 6.3)) * (2.5 + 7.0 * seed.z);
        at += ((rest - middle) * vec2(0.1, 0.62) + way * vec2(reach * (way.x > 0.0 ? 0.6 : 1.1), reach) + sway) * k;
        depth = (seed.w * 2.0 - 1.0) * k;
        size *= mix(1.0, 0.62 + 0.6 * seed.w, k);
        angle += k * (1.5 + 4.0 * seed.x + clock * (0.35 + 0.8 * seed.y));

        // The pointer shoves its way through.
        vec2 away = at - pointer;
        float close = exp(-dot(away, away) / 900.0) * push;
        at += away / max(length(away), 1.0) * close * 22.0;

        // To the map: each cube has an orbit of its own.
        float t = clamp(trip * 1.4 - seed.y * 0.4, 0.0, 1.0);
        int i = int(home.w + 0.5);
        vec4 o = path[i];
        vec3 spot = seen(o, o.y - pow(seed.x, 1.7) * 1.5, (seed.zw - 0.5) * 0.05, 0.0);
        at = mix(at, spot.xy, t) + sin(t * 3.14159) * (seed.xz - 0.5) * vec2(150.0, 190.0);
        size = mix(size, (2.6 + 3.4 * (1.0 - seed.x)) * spot.z, t);
        angle += t * (4.0 + 5.0 * seed.w);

        mat3 spin = turn(normalize(seed.xyz - 0.5 + 0.001), angle);
        vec3 corner = spin * (position * size);
        vec3 n = spin * normal;
        // Light from the upper left; a face looking straight ahead is fully lit.
        float lit = 0.34 + 0.66 * min(max(dot(n * sign(n.z + 0.0001), normalize(vec3(-0.5, -0.75, 0.75))) / 0.64, 0.0), 1.25);
        vec3 paper = vec3(0.933, 0.929, 0.914) * (home.z > 0.5 ? 0.74 : 0.93 + 0.07 * seed.y);
        float tinted = max(k * step(0.66, fract(seed.x * 7.0 + seed.y)), t);
        vColor = mix(paper, look[i].rgb, tinted) * lit * mix(1.0, 0.42 + 0.58 * seed.w, max(k * (1.0 - t), 0.0));
        vColor *= mix(1.0, mix(0.16, 1.0, clear(at, words, 16.0)), k * (1.0 - t));
        vColor *= mix(1.0, mix(0.2, 1.0, clear(at, note, 14.0)), 1.0 - t);
        vec2 place = (at + corner.xy * (1.0 + depth * 0.25) - frame.xy) / frame.zw * 2.0 - 1.0;
        gl_Position = vec4(place.x, -place.y, 0.2 * home.z - depth * 0.5 - corner.z * 0.004, 1.0);
      }
    `,
    fragmentShader: `
      precision mediump float;
      varying vec3 vColor;
      void main() { gl_FragColor = vec4(vColor, 1.0); }
    `
  });

  let renderer = null, broken = false, mesh = null, columns = 0, repositories = 0;
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const canvas = document.createElement("canvas");
  canvas.className = "cubes";
  canvas.setAttribute("aria-hidden", "true");

  function start() {
    try {
      renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true});
    } catch { broken = true; return; }
    renderer.setClearColor(0, 0);
    document.getElementById("cosmos").after(canvas);
    canvas.addEventListener("webglcontextlost", () => { broken = true; api.near = false; button.classList.remove("is-cubes", "is-apart"); canvas.remove(); });
  }
  function build(across, count) {
    columns = across; repositories = count;
    let state = 4711;
    const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
    const total = across * ROWS * 2, home = new Float32Array(total * 4), seed = new Float32Array(total * 4);
    for (let n = 0; n < total; n++) {
      const x = n % across, y = Math.floor(n / across) % ROWS, layer = n < total / 2 ? 0 : 1;
      home.set([(x + 0.5) / across, (y + 0.5) / ROWS, layer, Math.floor(random() * count)], n * 4);
      seed.set([random(), random(), random(), random()], n * 4);
    }
    const box = new THREE.BoxGeometry(1, 1, 1), geometry = new THREE.InstancedBufferGeometry();
    geometry.index = box.index;
    geometry.setAttribute("position", box.attributes.position);
    geometry.setAttribute("normal", box.attributes.normal);
    geometry.setAttribute("home", new THREE.InstancedBufferAttribute(home, 4));
    geometry.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4));
    geometry.instanceCount = total;
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
    mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  /* The canvas stays inside the window's width, so the page never grows sideways. */
  let shape = "";
  function fit(box, width, height, whole) {
    const left = whole ? 0 : Math.max(0, Math.floor(box.left - MARGIN)), top = whole ? 0 : Math.floor(box.top - MARGIN);
    const w = whole ? width : Math.min(width, Math.ceil(box.right + MARGIN)) - left, h = whole ? height : Math.ceil(box.height + MARGIN * 2);
    values.frame.value.set(left, top, w, h);
    const pageTop = whole ? 0 : top + Math.round(scrollY), next = [left, pageTop, w, h, whole].join();
    if (next === shape) return;
    shape = next;
    canvas.style.cssText = `position:${whole ? "fixed" : "absolute"};left:${left}px;top:${pageTop}px;width:${w}px;height:${h}px`;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
  }

  const label = button.querySelector("[data-cubes-text]") || button, beside = button.parentElement.querySelector(".note-words");
  const textBox = (element, target) => {
    const b = element.getBoundingClientRect();
    target.value.set(b.left + b.width / 2, b.top + b.height / 2, b.width / 2, b.height / 2 - 3);
  };
  const follow = event => {
    values.pointer.value.set(event.clientX, event.clientY);
    if (event.type === "pointerenter" || values.burst.value < 0.03) values.entry.value.copy(values.pointer.value);
  };
  button.addEventListener("pointerenter", follow);
  button.addEventListener("pointermove", follow, {passive: true});

  let over = false;
  button.addEventListener("pointerenter", event => { over = event.pointerType === "mouse"; });
  button.addEventListener("pointerleave", () => { over = false; });
  const api = {
    near: false,
    busy: false,
    update({delta, ease, width, height, lit, leaving, count, isPaused}) {
      if (broken || !count) return;
      const box = button.getBoundingClientRect();
      api.near = box.bottom > -MARGIN && box.top < height + MARGIN;
      if (!api.near && !leaving) { api.busy = false; return; }
      if (!renderer) start();
      if (broken) { api.near = false; return; }
      const across = Math.max(8, Math.round(box.width / (box.height / ROWS)));
      if (across !== columns || count !== repositories) build(across, count);
      const goal = lit && !still() ? 1 : 0, burst = values.burst;
      if (!over && burst.value < 0.03) values.entry.value.set(box.right, box.top + box.height / 2);
      burst.value += (goal - burst.value) * ease(goal ? 3.4 : 4.2);
      if (Math.abs(goal - burst.value) < 0.002) burst.value = goal;
      values.push.value += ((over && !still() && !leaving ? 1 : 0) - values.push.value) * ease(6);
      values.calm.value = still() ? 1 : 0;
      values.clock.value += delta;
      values.trip.value = leaving;
      values.cell.value = box.height / ROWS;
      values.box.value.set(box.left, box.top, box.width, box.height);
      textBox(label, values.words);
      if (beside) textBox(beside, values.note);
      fit(box, width, height, leaving > 0);
      renderer.render(scene, camera);
      if (renderer.info.programs.some(program => program.diagnostics?.runnable === false)) { broken = true; api.near = false; canvas.remove(); button.classList.remove("is-cubes", "is-apart"); return; }
      button.classList.add("is-cubes");
      // The label turns light only once the cubes have really left it.
      button.classList.toggle("is-apart", burst.value > 0.3);
      // Full frame rate while the cubes are flying.
      api.busy = burst.value !== goal || (goal === 1 && !isPaused);
    }
  };
  return api;
};
