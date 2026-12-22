/* The projects button, built from blocks like the black hole on projects.xhmrnz.me.
 * At rest they hold together like magnets, white inside and ember at the edge.
 * Under the pointer they let go and slowly circle the label: the label becomes
 * the hole, the button its disk. On the way to the projects every block falls
 * into the big hole.
 */
window.HamRing = ({THREE, button, still}) => {
  const LANES = 9, ROWS = 9, MARGIN = 84;
  const values = {
    box: {value: new THREE.Vector4()},     // centre and half size of the button
    frame: {value: new THREE.Vector4()},   // the canvas in the window
    hole: {value: new THREE.Vector3()},    // centre and shadow of the black hole
    pointer: {value: new THREE.Vector2(-1e4, -1e4)},
    words: {value: new THREE.Vector4()},   // centre and half size of the label
    entry: {value: new THREE.Vector2()},   // where the pointer came in
    cell: {value: new THREE.Vector2()}, whirl: {value: 0}, burst: {value: 0},
    push: {value: 0}, trip: {value: 0}, born: {value: 0}
  };
  const material = new THREE.ShaderMaterial({
    uniforms: values, side: THREE.BackSide,   // page coordinates run downward, which turns the faces around
    vertexShader: `
      attribute vec4 seed, more;
      attribute vec4 home;   // place on the button (0 to 1), 0 front / 1 behind the joints, place on the outline
      uniform vec4 box, frame, words;
      uniform vec2 cell, entry;
      uniform float whirl, burst;
      uniform vec3 hole;
      uniform vec2 pointer;
      uniform float push, trip, born;
      varying vec3 vAt, vFace, vSize, vColor, vKey, vEye;
      varying float vGlow, vDim;
      float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      mat3 turn(vec3 axis, float a) {
        float s = sin(a), c = cos(a), k = 1.0 - c;
        return mat3(
          c + axis.x * axis.x * k, axis.x * axis.y * k + axis.z * s, axis.x * axis.z * k - axis.y * s,
          axis.x * axis.y * k - axis.z * s, c + axis.y * axis.y * k, axis.y * axis.z * k + axis.x * s,
          axis.x * axis.z * k + axis.y * s, axis.y * axis.z * k - axis.x * s, c + axis.z * axis.z * k);
      }
      // A point on the button's outline, moved outward by "off"; part runs from 0 to 1.
      vec2 outline(float part, float off, out vec2 along) {
        float r = max(0.8 * (box.w + off), 2.5);
        vec2 flat_ = box.zw + off - r;
        float bend = 1.570796 * r;
        float half_ = 2.0 * flat_.x + 2.0 * flat_.y + 2.0 * bend;
        float s = fract(part) * 2.0 * half_, side = 1.0;
        if (s > half_) { s -= half_; side = -1.0; }
        vec2 p;
        if (s < 2.0 * flat_.x) { p = vec2(s - flat_.x, -flat_.y - r); along = vec2(1.0, 0.0); }
        else if ((s -= 2.0 * flat_.x) < bend) { float a = s / r; p = vec2(flat_.x, -flat_.y) + r * vec2(sin(a), -cos(a)); along = vec2(cos(a), sin(a)); }
        else if ((s -= bend) < 2.0 * flat_.y) { p = vec2(flat_.x + r, s - flat_.y); along = vec2(0.0, 1.0); }
        else { float a = (s - 2.0 * flat_.y) / r; p = flat_ + r * vec2(cos(a), sin(a)); along = vec2(-sin(a), cos(a)); }
        along *= side;
        return box.xy + p * side;
      }
      // White inside, ember outside: "out_" counts pixels outward from the button's edge.
      vec3 ember(float out_) {
        vec3 c = mix(vec3(0.97, 0.955, 0.925), vec3(1.0, 0.76, 0.5), smoothstep(-13.0, -5.5, out_));
        c = mix(c, vec3(1.0, 0.5, 0.16), smoothstep(-6.0, 4.0, out_));
        c = mix(c, vec3(1.0, 0.31, 0.045), smoothstep(5.0, 13.0, out_));
        return mix(c, vec3(1.0, 0.17, 0.02), smoothstep(14.0, 27.0, out_));
      }
      void main() {
        float behind = home.z;
        vec2 rest = box.xy + (home.xy * 2.0 - 1.0) * box.zw;
        // The blocks let go from where the pointer came in.
        float k = clamp(burst * 1.6 - 0.6 * length(rest - entry) / (2.0 * box.z), 0.0, 1.0);
        k = k * k * (3.0 - 2.0 * k);

        // Front blocks take the lanes beside the label, the ones behind them the outer lanes.
        float lane = floor(mix(0.5 * seed.x, 0.42 + 0.58 * pow(seed.x, 1.25), behind) * ${LANES - 0.01}) / ${LANES - 1}.0;
        float loose = lane * lane, stray = step(0.88, seed.z) * behind;
        float off = mix(-12.0, 22.0, lane) + (seed.z - 0.5) * mix(1.6, 4.5, lane) + stray * 8.0 * more.w;
        // Inner lanes run ahead, as gas does near a black hole.
        float part = home.w + whirl * mix(0.085, 0.03, sqrt(lane)) + (seed.y - 0.5) * 0.09;
        vec2 along;
        vec2 at = outline(part, off, along);
        vec2 outward = vec2(along.y, -along.x);
        float wild = whirl * (0.4 + seed.w) + seed.x * 40.0;
        float tumble = loose * (0.4 + stray) * sin(wild);   // the rim frays
        at += outward * loose * sin(wild * 0.8 + seed.y * 9.0) * 2.4;

        // Lifts off around the pointer.
        vec2 away = at - pointer;
        float close = exp(-dot(away, away) / 900.0) * push;
        at += outward * 9.0 * close * seed.z * seed.z;
        tumble += close * 2.0 * (seed.w - 0.3);

        vec3 stuck = vec3(cell, cell.y) * mix(0.9, 1.02, behind);
        vec3 free = vec3(mix(3.6, 8.4, seed.w * seed.w), mix(2.8, 4.0, more.x), mix(2.6, 4.0, more.y)) * mix(1.0, 0.8, loose);
        vec3 size = mix(stuck, free, k) * smoothstep(0.0, 1.0, born * 2.2 - seed.y * 1.2);
        tumble = tumble * k + 6.2832 * k * step(0.5, seed.w) * step(k, 0.999);
        at = mix(rest, at, k);

        // Falls into the hole.
        float t = clamp(trip * 1.5 - 0.5 * more.z, 0.0, 1.0);
        t = t * t;
        vec2 gap = at - hole.xy;
        float turned = t * (0.55 + 0.5 * more.w), c = cos(turned), s = sin(turned);
        at = hole.xy + mat2(c, s, -s, c) * gap * (1.0 - t) + normalize(gap) * hole.z * 0.9 * t;
        along = normalize(mix(along, normalize(hole.xy - at + 0.01), smoothstep(0.0, 0.3, t)));
        size *= vec3(1.0 + 2.2 * t * (1.0 - t), 1.0, 1.0) * (1.0 - smoothstep(0.82, 1.0, t));

        // Lying on a disk that leans toward the viewer, so tops and sides both show.
        along *= along.x < -0.001 ? -1.0 : 1.0;   // a block looks the same turned around
        along = normalize(mix(vec2(1.0, 0.0), along, k) + 0.0001);
        mat3 lie = mat3(vec3(along, 0.0), vec3(-along.y, along.x, 0.0), vec3(0.0, 0.0, 1.0));
        mat3 lean = turn(vec3(1.0, 0.0, 0.0), 0.62 * k) * turn(vec3(0.0, 1.0, 0.0), -0.3 * k);
        mat3 spin = lean * lie * turn(normalize(more.xyz - 0.499), tumble);
        vec3 corner = spin * (position * size);

        vec2 inside = box.zw - abs(rest - box.xy);
        float edge = -min(inside.x * 0.55, inside.y) + (seed.z - 0.5) * 6.0;
        vColor = ember(mix(edge, off, k));
        float beam = pow(1.0 + 0.28 * dot(along, vec2(0.45, 0.9)), 2.4);   // brighter where it comes toward the viewer
        float streak = 0.7 + 0.5 * hash(lane * 8.0 + 3.0);
        float held = mix(1.05 + 0.2 * seed.y, 0.42, behind);
        vGlow = mix(held, mix(1.0, 0.3, sqrt(lane)) * beam * streak * (0.55 + 0.7 * seed.w) + 0.3 * close, k) + t * 0.5;
        // Blocks that cross the label on their way out stay dark.
        float clear = smoothstep(0.0, 9.0, length(max(abs(at - words.xy) - words.zw, 0.0)));
        vDim = mix(1.0, mix(0.14, 1.0, clear), k * (1.0 - t));
        vAt = position; vFace = normal; vSize = size;
        vKey = normalize(vec3(-0.45, -0.7, 0.62)) * spin;
        vEye = vec3(0.0, 0.0, 1.0) * spin;
        vec2 place = (at + corner.xy - frame.xy) / frame.zw * 2.0 - 1.0;
        gl_Position = vec4(place.x, -place.y, mix(mix(-0.1, 0.1, behind), 0.3 * (more.w - 0.5), k) - corner.z * 0.01, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vAt, vFace, vSize, vColor, vKey, vEye;
      varying float vGlow, vDim;
      void main() {
        // Rounded edges from the normal alone, as on the projects page.
        vec3 at = clamp(vAt, -0.5, 0.5);
        float w = 0.26 * min(vSize.x, min(vSize.y, vSize.z)) + 1e-4;
        vec3 rim = 1.0 - clamp((0.5 - abs(at)) * vSize / w, 0.0, 1.0);
        vec3 n = normalize(vFace + sign(at) * rim * rim * 0.9 * (1.0 - abs(vFace)));
        float lit = max(dot(n, vKey), 0.0);
        float shine = pow(max(dot(n, normalize(vKey + vEye)), 0.0), 26.0);
        vec3 color = vColor * (0.03 + lit * 0.75) + shine * 0.3 * mix(vec3(1.0), vColor, 0.4);
        color += vColor * vGlow * (0.42 + 0.7 * lit);
        // Only the brightest channel is held back, which keeps the ember saturated.
        float top = max(color.r, max(color.g, color.b));
        color *= (1.0 - exp(-top * 1.7)) / max(top, 0.001);
        gl_FragColor = vec4(pow(color, vec3(0.78)) * vDim, 1.0);
      }
    `
  });
  const stage = window.HamBlocks({THREE, button, material, frame: values.frame, margin: MARGIN,
    lost: () => button.classList.remove("is-cubes", "is-apart")});
  let state = 90210;
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  // Where the outline, followed clockwise from its top left corner, passes closest to a place on the button.
  function onOutline(x, y, w, h) {
    const grow = Math.min(w / Math.max(Math.abs(x), 0.01), h / Math.max(Math.abs(y), 0.01)), px = x * grow, py = y * grow;
    const way = Math.abs(Math.abs(py) - h) < 0.01 ? (py < 0 ? px + w : 3 * w + 2 * h - px) : (px > 0 ? 2 * w + py + h : 4 * w + 3 * h - py);
    return way / (4 * (w + h));
  }
  let columns = 0;
  function build(across, w, h) {
    columns = across;
    state = 90210;
    const front = across * ROWS, total = front * 2, home = new Float32Array(total * 4);
    const cells = Array.from({length: front}, (_, n) => {
      const x = (n % across + 0.5) / across, y = (Math.floor(n / across) + 0.5) / ROWS;
      return {x, y, way: onOutline((x * 2 - 1) * w, (y * 2 - 1) * h, w, h)};
    }).sort((a, b) => a.way - b.way);
    // Spread around the ring, though most of the button lies above and below the label.
    cells.forEach(({x, y, way}, n) => {
      const spread = way * 0.2 + (n + 0.5) / front * 0.8;
      home.set([x, y, 0, spread], n * 4);
      home.set([x, y, 1, spread], (front + n) * 4);
    });
    const numbers = () => new Float32Array(total * 4).map(random);
    stage.fill({seed: numbers(), more: numbers(), home});
  }
  const label = document.createRange();
  label.selectNodeContents(button.firstChild);

  let over = false;
  const follow = event => {
    over = event.pointerType === "mouse";
    values.pointer.value.set(event.clientX, event.clientY);
    if (values.burst.value === 0) values.entry.value.copy(values.pointer.value);
  };
  button.addEventListener("pointerenter", follow);
  button.addEventListener("pointermove", follow, {passive: true});
  button.addEventListener("pointerleave", () => { over = false; });

  const ring = {
    busy: false,
    update({delta, ease, width, height, lit, leaving, center, shadow}) {
      ring.busy = false;
      if (stage.broken || !(stage.near(height) || leaving) || !stage.start()) return;
      const box = button.getBoundingClientRect(), text = label.getBoundingClientRect();
      const across = Math.max(8, Math.round(box.width / (box.height / ROWS)));
      if (across !== columns) build(across, box.width / 2, box.height / 2);
      values.cell.value.set(box.width / across, box.height / ROWS);
      values.words.value.set(text.left + text.width / 2, text.top + text.height / 2, text.width / 2, text.height / 2 - 3);
      const {push, born, burst, whirl} = values, opening = born.value < 0.75;
      // The blocks gather from the lanes when the page opens.
      const apart = (lit || opening) && !still() ? 1 : 0;
      if (opening) burst.value = apart;
      push.value += ((over && !still() && !leaving ? 1 : 0) - push.value) * ease(6);
      born.value = still() ? 1 : Math.min(1, born.value + delta * 0.8);
      values.trip.value = leaving;
      if (!over && (opening || burst.value === 0)) values.entry.value.set(box.left, box.top + box.height / 2);
      // Lets go gently, snaps back faster.
      const step = ease(2.6) * 0.55;
      burst.value = apart ? Math.min(1, burst.value + step) : Math.max(0, burst.value - step * 1.35);
      whirl.value = burst.value ? whirl.value + delta : 0;
      values.hole.value.set(center.x, center.y, shadow);
      values.box.value.set(box.left + box.width / 2, box.top + box.height / 2, box.width / 2, box.height / 2);
      if (!stage.render(box, width, height, leaving > 0)) return;
      button.classList.add("is-cubes");
      button.classList.toggle("is-apart", burst.value > 0.52);
      ring.busy = apart === 1 || born.value < 1 || burst.value !== apart;
    }
  };
  return ring;
};
