/* Bent light paths around a non-rotating black hole, solved once and tabulated.
 * Units: Schwarzschild radius R_s = 1. Spherical symmetry makes every light
 * path planar, so a path depends only on the angle alpha between the viewing
 * direction and the black hole. With u = 1/r and phi the angle swept around
 * the hole:  u'' + u = (3/2) u^2.
 * The shader looks the answer up instead of integrating it for every pixel.
 * Method and limits: docs/black-hole-physics.md.
 */
((root) => {
  "use strict";
  const OBSERVER = 19.16377;
  const LAPSE = Math.sqrt(1 - 1 / OBSERVER);
  const CRITICAL_B = Math.sqrt(27) / 2;
  // Viewing angle of the shadow's edge, where light circles at 1.5 R_s.
  const CRITICAL = Math.asin(CRITICAL_B * LAPSE / OBSERVER);
  const MAX_ANGLE = 1.35;
  const MAX_PHI = 3 * Math.PI;
  const WIDTH = 512;
  const HEIGHT = 384;
  const POWER = 3;

  // Columns crowd around the shadow's edge, where paths change fastest.
  // The two halves never blend: left columns are captured, right ones escape.
  function angleOf(column, width = WIDTH) {
    const half = width / 2;
    if (column < half) {
      const t = 1 - (column + 0.5) / half;
      return CRITICAL * (1 - t ** POWER);
    }
    const t = (column - half + 0.5) / half;
    return CRITICAL + (MAX_ANGLE - CRITICAL) * t ** POWER;
  }

  // Follow one path. visit(phi, u, du/dphi) runs at evenly spaced phi.
  function trace(alpha, rows, visit) {
    const h = OBSERVER * Math.sin(alpha) / LAPSE;
    let u = 1 / OBSERVER;
    let w = Math.cos(alpha) / h;
    const step = MAX_PHI / (rows - 1);
    const inner = Math.max(4, Math.ceil(step / 0.004));
    const d = step / inner;
    let phi = 0, ended = 0, escape = -1;
    for (let row = 0; row < rows; row++) {
      visit(row, phi, u, w);
      for (let i = 0; i < inner; i++) {
        if (!ended) {
          const a = x => 1.5 * x * x - x;
          const k1u = w, k1w = a(u);
          const k2u = w + d * k1w / 2, k2w = a(u + d * k1u / 2);
          const k3u = w + d * k2w / 2, k3w = a(u + d * k2u / 2);
          const k4u = w + d * k3w, k4w = a(u + d * k3u);
          const next = u + d * (k1u + 2 * k2u + 2 * k3u + k4u) / 6;
          w += d * (k1w + 2 * k2w + 2 * k3w + k4w) / 6;
          if (next <= 0) { ended = 1; escape = phi + d * u / (u - next); u = 0; w = 0; }
          else if (next >= 1) { ended = 2; u = 1; w = 0; }
          else u = next;
        }
        phi += d;
      }
    }
    return {escape, captured: ended === 2};
  }

  // RGBA float texture: u, du/dphi, escape angle (negative if captured), unused.
  function table(width = WIDTH, height = HEIGHT) {
    const data = new Float32Array(width * height * 4);
    for (let x = 0; x < width; x++) {
      const result = trace(angleOf(x, width), height, (row, phi, u, w) => {
        const i = (row * width + x) * 4;
        data[i] = u;
        data[i + 1] = w;
      });
      for (let row = 0; row < height; row++) data[(row * width + x) * 4 + 2] = result.escape;
    }
    return {data, width, height};
  }

  const api = {table, trace, angleOf, OBSERVER, LAPSE, CRITICAL, CRITICAL_B, MAX_ANGLE, MAX_PHI, POWER, WIDTH, HEIGHT};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BlackHoleLens = api;
})(typeof globalThis === "undefined" ? this : globalThis);
