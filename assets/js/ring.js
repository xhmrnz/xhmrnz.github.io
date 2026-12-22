/* The projects button, circled by the glowing blocks that form the black hole on
 * projects.xhmrnz.me: inner lanes run faster and hotter, the outer edge frays.
 * The lanes follow the outline of the button. On the way to the projects every
 * block leaves its lane and falls into the hole.
 */
window.HamRing = ({THREE, button, still}) => {
  const BLOCKS = 430, LANES = 5, MARGIN = 84;
  const values = {
    box: {value: new THREE.Vector4()},     // centre and half size of the button
    frame: {value: new THREE.Vector4()},   // the canvas in the window
    hole: {value: new THREE.Vector3()},    // centre and shadow of the black hole
    pointer: {value: new THREE.Vector2(-1e4, -1e4)},
    clock: {value: 0}, heat: {value: 0}, push: {value: 0}, trip: {value: 0}, born: {value: 0}
  };
  const material = new THREE.ShaderMaterial({
    uniforms: values,
    vertexShader: `
      attribute vec4 seed, more;
      uniform vec4 box, frame;
      uniform vec3 hole;
      uniform vec2 pointer;
      uniform float clock, heat, push, trip, born;
      varying vec3 vAt, vFace, vSize, vColor, vKey, vEye;
      varying float vGlow;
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
        const float round_ = 7.0;
        vec2 flat_ = box.zw - round_;
        float r = round_ + off, bend = 1.570796 * r;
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
      void main() {
        float lane = floor(pow(seed.x, 1.05) * ${LANES}.0) / ${LANES - 1}.0;   // 0 at the button, 1 at the rim
        float stray = step(0.84, seed.z);
        float off = 4.6 + lane * mix(16.5, 22.0, heat) + (seed.z - 0.5) * 1.2 * (1.0 + lane * 3.0) + stray * (3.0 + 13.0 * more.w * more.w);
        vec2 along;
        float part = seed.y + clock * mix(0.052, 0.02, sqrt(lane)) + hash(lane * 7.0) ;
        vec2 at = outline(part, off, along);
        vec2 outward = vec2(along.y, -along.x);
        float loose = lane * lane;

        // Tumbles where the rim frays, rests flat near the button.
        float wild = clock * (0.5 + seed.w) + seed.x * 40.0;
        float tumble = loose * (0.35 + 0.75 * stray) * sin(wild) * (0.6 + heat) + stray * clock * (seed.w - 0.3) * 2.0;
        at += outward * loose * sin(wild * 0.8 + seed.y * 9.0) * mix(1.2, 3.2, heat);

        // Lifts off around the pointer.
        vec2 away = at - pointer;
        float close = exp(-dot(away, away) / 1100.0) * push;
        at += (outward * 15.0 + along * 7.0 * (seed.w - 0.5)) * close * (0.2 + 1.2 * seed.z * seed.z);
        tumble += close * 3.0 * (seed.w - 0.3);

        vec3 size = vec3(mix(3.4, 9.0, seed.w * seed.w * seed.w) * mix(1.0, 0.8, loose), mix(2.7, 3.7, more.x), mix(2.4, 3.8, more.y));
        size *= mix(1.0, 0.78, stray) * (1.0 + 0.5 * close);
        size *= smoothstep(0.0, 1.0, born * 2.2 - fract(part) * 1.2);   // sweeps in once

        // Falls into the hole.
        float t = clamp(trip * 1.5 - 0.5 * more.z, 0.0, 1.0);
        t = t * t;
        vec2 gap = at - hole.xy;
        float turned = t * (0.55 + 0.5 * more.w), c = cos(turned), s = sin(turned);
        at = hole.xy + mat2(c, s, -s, c) * gap * (1.0 - t) + normalize(gap) * hole.z * 0.9 * t;
        along = normalize(mix(along, normalize(hole.xy - at + 0.01), smoothstep(0.0, 0.3, t)));
        size *= vec3(1.0 + 2.2 * t * (1.0 - t), 1.0, 1.0) * (1.0 - smoothstep(0.82, 1.0, t));

        // Lying on a disk that leans toward the viewer, so tops and sides both show.
        mat3 lie = mat3(vec3(along, 0.0), vec3(-along.y, along.x, 0.0), vec3(0.0, 0.0, 1.0));
        mat3 lean = turn(vec3(1.0, 0.0, 0.0), 0.62) * turn(vec3(0.0, 1.0, 0.0), -0.3);
        mat3 spin = lean * lie * turn(normalize(more.xyz - 0.499), tumble);
        vec3 corner = spin * (position * size);

        float hot = pow(1.0 - lane * 0.86, 2.0);
        float beam = pow(1.0 + 0.26 * dot(along, vec2(0.45, 0.9)), 2.6);   // brighter where it comes toward the viewer
        vec3 ember = mix(vec3(1.0, 0.17, 0.02), vec3(1.0, 0.33, 0.05), smoothstep(0.02, 0.4, hot));
        ember = mix(ember, vec3(1.0, 0.56, 0.2), smoothstep(0.4, 1.0, hot) * 0.85);
        float streak = 0.55 + 0.75 * hash(lane * 7.0 + 3.0);
        vColor = ember;
        vGlow = (hot * mix(0.95, 1.5, heat) + 0.3 + 0.16 * heat) * beam * streak * (0.45 + 0.9 * seed.w) + close * 0.5 + t * 0.6;
        vAt = position; vFace = normal; vSize = size;
        vKey = normalize(vec3(-0.45, -0.7, 0.62)) * spin;
        vEye = vec3(0.0, 0.0, 1.0) * spin;
        vec2 place = (at + corner.xy - frame.xy) / frame.zw * 2.0 - 1.0;
        gl_Position = vec4(place.x, -place.y, 0.3 * (more.w - 0.5) - corner.z * 0.01, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vAt, vFace, vSize, vColor, vKey, vEye;
      varying float vGlow;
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
        gl_FragColor = vec4(pow(color, vec3(0.78)), 1.0);
      }
    `
  });
  const stage = window.HamBlocks({THREE, button, material, frame: values.frame, margin: MARGIN});
  let state = 90210;
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  const numbers = () => new Float32Array(BLOCKS * 4).map(random);
  stage.fill({seed: numbers(), more: numbers()});

  let over = false;
  const follow = event => { over = event.pointerType === "mouse"; values.pointer.value.set(event.clientX, event.clientY); };
  button.addEventListener("pointerenter", follow);
  button.addEventListener("pointermove", follow, {passive: true});
  button.addEventListener("pointerleave", () => { over = false; });

  const ring = {
    busy: false,
    update({delta, ease, width, height, lit, leaving, center, shadow}) {
      ring.busy = false;
      if (stage.broken || !(stage.near(height) || leaving) || !stage.start()) return;
      const {heat, push, clock, born} = values, goal = lit ? 1 : 0;
      heat.value += (goal - heat.value) * ease(goal ? 4 : 2.4);
      if (Math.abs(goal - heat.value) < 0.004) heat.value = goal;
      push.value += ((over && !still() && !leaving ? 1 : 0) - push.value) * ease(6);
      born.value = still() ? 1 : Math.min(1, born.value + delta * 0.8);
      clock.value += delta * (1 + 1.9 * heat.value);
      values.trip.value = leaving;
      values.hole.value.set(center.x, center.y, shadow);
      const box = button.getBoundingClientRect();
      values.box.value.set(box.left + box.width / 2, box.top + box.height / 2, box.width / 2, box.height / 2);
      if (stage.render(box, width, height, leaving > 0)) ring.busy = heat.value !== goal || goal === 1 || born.value < 1;
    }
  };
  return ring;
};
