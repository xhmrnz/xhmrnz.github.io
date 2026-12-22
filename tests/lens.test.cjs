const {test} = require('node:test');
const assert = require('node:assert/strict');
const lens = require('../assets/js/lens.js');

test('light inside the shadow is captured, light outside escapes', () => {
  assert.equal(lens.trace(lens.CRITICAL * 0.99, 64, () => {}).captured, true);
  const outside = lens.trace(lens.CRITICAL * 1.01, 64, () => {});
  assert.equal(outside.captured, false);
  assert.ok(outside.escape > Math.PI);
});
test('the first integral (du/dphi)^2 + u^2 - u^3 = 1/b^2 is conserved', () => {
  for (const alpha of [0.05, 0.1, 0.14, 0.2, 0.4, 0.9]) {
    const h = lens.OBSERVER * Math.sin(alpha) / lens.LAPSE;
    const start = (Math.cos(alpha) / h) ** 2 + lens.OBSERVER ** -2 - lens.OBSERVER ** -3;
    lens.trace(alpha, 200, (row, phi, u, w) => {
      if (u > 0 && u < 1) assert.ok(Math.abs(w * w + u * u - u ** 3 - start) < 1e-7 * Math.max(1, start), 'alpha ' + alpha + ' row ' + row);
    });
  }
});
test('agrees with step-by-step integration in space', () => {
  // The method the page used before: x'' = -(3/2) h^2 x / r^5.
  for (const alpha of [0.09, 0.15, 0.2, 0.3, 0.45]) {
    const h = lens.OBSERVER * Math.sin(alpha) / lens.LAPSE;
    let x = lens.OBSERVER, y = 0, vx = -Math.cos(alpha), vy = Math.sin(alpha) / lens.LAPSE;
    const samples = [];
    lens.trace(alpha, 400, (row, phi, u) => samples.push([phi, u]));
    const force = (px, py) => { const r = Math.hypot(px, py); const k = -1.5 * h * h / r ** 5; return [k * px, k * py]; };
    let turned = 0, last = 0, checked = 0;
    for (let i = 0; i < 400000; i++) {
      const d = 0.0005 * Math.max(1, Math.hypot(x, y));
      const [ax, ay] = force(x, y);
      x += vx * d + ax * d * d / 2; y += vy * d + ay * d * d / 2;
      const [bx, by] = force(x, y);
      vx += (ax + bx) * d / 2; vy += (ay + by) * d / 2;
      const r = Math.hypot(x, y);
      if (r < 1.05 || r > lens.OBSERVER + 0.2) break;
      let angle = Math.atan2(y, x); while (angle < last - 1) angle += 2 * Math.PI;
      last = angle; turned = angle;
      const index = turned / lens.MAX_PHI * 399, base = Math.floor(index);
      if (i % 200 || base >= 399) continue;
      const u = samples[base][1] + (samples[base + 1][1] - samples[base][1]) * (index - base);
      if (samples[base + 1][1] <= 0 || samples[base + 1][1] >= 1) continue;
      assert.ok(Math.abs(u - 1 / r) < 2e-3, 'alpha ' + alpha + ' phi ' + turned + ': ' + u + ' vs ' + 1 / r);
      checked++;
    }
    assert.ok(checked > 5);
  }
});
test('weak bending approaches 2 R_s / b', () => {
  const far = 200, b = far;
  // Integrate from infinity: total turn = pi + 2/b.
  let u = 1e-9, w = 1 / b, phi = 0; const d = 0.0005;
  while (u > 0) { const k = 1.5 * u * u - u; u += w * d + k * d * d / 2; const n = 1.5 * u * u - u; w += (k + n) * d / 2; phi += d; }
  assert.ok(Math.abs(phi - Math.PI - 2 / b) < 1e-3);
});
test('table columns are ordered and split at the shadow edge', () => {
  for (let x = 1; x < lens.WIDTH; x++) assert.ok(lens.angleOf(x) > lens.angleOf(x - 1));
  assert.ok(lens.angleOf(lens.WIDTH / 2 - 1) < lens.CRITICAL && lens.angleOf(lens.WIDTH / 2) > lens.CRITICAL);
  const {data, width, height} = lens.table(32, 64);
  assert.equal(data.length, width * height * 4);
  assert.ok(data.every(Number.isFinite));
  assert.ok(data[2] < 0 && data[(width - 1) * 4 + 2] > 0);
});
