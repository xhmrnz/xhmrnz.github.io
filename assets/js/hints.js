/* Points out the parts of the black hole one by one, each with the line of code
 * that makes it: three seconds on, two seconds off, around and around.
 * The outlines are looked up in the same light-path table as the picture, so
 * they fit the hole from every angle.
 */
window.HamHints = ({hero, pad, lens, table, FIELD, ROLL}) => {
  const SHOWN = 3000, HIDDEN = 2000, SIZE = 1.3, STEPS = 300;
  const deg = Math.PI / 180, sin = Math.sin(ROLL), cos = Math.cos(ROLL);

  /* ---------- the same lookup as in the shader of cosmos.js ---------- */
  function columnOf(alpha) {
    const half = table.width / 2;
    return alpha < lens.CRITICAL
      ? Math.min(half - 1, Math.max(0, half * (1 - (1 - alpha / lens.CRITICAL) ** (1 / lens.POWER)) - 0.5))
      : Math.min(table.width - 1, Math.max(half, half * (1 + ((alpha - lens.CRITICAL) / (lens.MAX_ANGLE - lens.CRITICAL)) ** (1 / lens.POWER)) - 0.5));
  }
  // Distance from the hole after sweeping phi around it, in R_s.
  function radiusAt(offset, phi) {
    const column = columnOf(Math.atan(offset * FIELD)), x = Math.floor(column), half = table.width / 2;
    // The captured and the escaping half of the table never blend.
    const beside = Math.min(x + 1, x < half ? half - 1 : table.width - 1);
    const row = Math.min(table.height - 1.001, phi / lens.MAX_PHI * (table.height - 1)), y = Math.floor(row);
    const at = (n, m) => table.data[(n * table.width + m) * 4];
    const u = n => at(n, x) + (at(n, beside) - at(n, x)) * (column - x);
    return 1 / Math.max(u(y) + (u(y + 1) - u(y)) * (row - y), 0.02);
  }
  // Where the disk at radius r is seen in this direction. turn 1: its light went half around the hole first.
  function offsetOf(angle, r, turn, elevation) {
    let first = Math.atan2(-Math.sin(elevation), Math.sin(angle) * Math.cos(elevation));
    if (first < 0) first += Math.PI;
    let before = 0;
    for (let offset = 0.004; offset < SIZE; offset += 0.004) {
      const now = radiusAt(offset, first + turn * Math.PI);
      if (now >= r) return offset - 0.004 * Math.min(1, (now - r) / Math.max(now - before, 1e-6));
      before = now;
    }
    return SIZE;
  }

  /* ---------- the parts ---------- */
  const rim = Math.tan(lens.CRITICAL * 1.0022) / FIELD;   // the photon ring, in units
  const span = (from, to, reach) => Array.from({length: STEPS + 1}, (_, i) => { const a = from + (to - from) * i / STEPS; return [a, reach(a * deg)]; });
  const parts = [
    {name: "Bent light", file: "lens.js", code: "const a = x => 1.5 * x * x - x;",
      line: e => span(22, 158, a => offsetOf(a, 4.6, 0, e)), at: 170},
    {name: "Shadow", file: "lens.js", code: "else if (next >= 1) { ended = 2; u = 1; w = 0; }",
      line: () => span(0, 360, () => rim * 0.97), at: 75, filled: true, inside: 0.5},
    {name: "Orbiting gas", file: "cosmos.js", code: "float phase = atan(hit.z, hit.x) - time * sqrt(0.5 / (r*r*r));",
      line: e => span(-180, 180, a => offsetOf(a, 6.2, 0, e)), at: 5},
    {name: "Photon ring", file: "cosmos.js", code: "float ring = exp(-ringOffset * ringOffset);",
      line: () => span(0, 360, () => rim), at: 110},
    {name: "Bright side", file: "cosmos.js", code: "float energy = density * flux * pow(g, 4.0) * 3.6;",
      line: e => [...span(-42, 42, a => offsetOf(a, 3.2, 0, e)), ...span(42, -42, a => offsetOf(a, 8, 0, e)), [-42, offsetOf(-42 * deg, 3.2, 0, e)]], at: 410, filled: true},
    {name: "Underside", file: "cosmos.js", code: "float phi = k == 0 ? first : first + PI;",
      line: e => span(202, 338, a => offsetOf(a, 4.6, 1, e)), at: 170}
  ];

  /* ---------- on the page ---------- */
  const root = document.createElement("div");
  root.className = "hint";
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = '<svg><path pathLength="1" /></svg><i class="hint-dot"></i><i class="hint-lead"></i>'
    + '<div class="hint-card"><p><b></b><span></span></p><code></code></div>';
  hero.append(root);
  const plate = hero.querySelector(".exhibit"), words = document.createRange();
  const [path, dot, lead, card, name, file, code] = ["path", ".hint-dot", ".hint-lead", ".hint-card", "b", "p span", "code"].map(q => root.querySelector(q));

  function show(part, {x, y, unit, elevation}) {
    const frame = hero.getBoundingClientRect(), stage = pad.getBoundingClientRect();
    const middle = {x: x - frame.left, y: y - frame.top - scrollY};
    // From below, the far side of the disk is seen under the hole instead of above it.
    const flip = elevation < 0 ? -1 : 1;
    const points = part.line(Math.abs(elevation)).map(([angle, reach]) => {
      const sx = Math.cos(angle * deg) * reach, sy = Math.sin(angle * deg) * reach * flip;
      return [middle.x + (cos * sx - sin * sy) * unit, middle.y - (sin * sx + cos * sy) * unit];
    });
    path.setAttribute("d", "M" + points.map(p => p.map(n => n.toFixed(1)).join(" ")).join("L"));
    path.classList.toggle("is-filled", Boolean(part.filled));
    const deep = part.inside || 1;
    const spot = {x: middle.x + (points[part.at][0] - middle.x) * deep, y: middle.y + (points[part.at][1] - middle.y) * deep};
    name.textContent = part.name; file.textContent = part.file; code.textContent = part.code;

    // The card sits clear of the hole, above or below it, joined by an upright line.
    const under = spot.y > middle.y + unit * 0.2;
    // Beside the greeting, start where its words end.
    words.selectNodeContents(hero.querySelector("h1"));
    const greeting = words.getBoundingClientRect(), beside = greeting.bottom > stage.top;
    const left = Math.max(stage.left - frame.left, 0, beside ? greeting.right - frame.left + 14 : 0), right = Math.min(stage.right - frame.left, frame.width);
    card.style.maxWidth = Math.min(500, right - left) + "px";
    const w = card.offsetWidth, h = card.offsetHeight, top = stage.top - frame.top;
    const cardY = under ? Math.min(top + stage.height - h, middle.y + unit * 0.56) : Math.max(top, middle.y - unit * 0.58 - h);
    let cardX = Math.max(left, Math.min(right - w, spot.x - w * 0.5));
    // Keep off the label of the work.
    const label = plate?.getBoundingClientRect();
    if (label && cardY + h > label.top - frame.top - 10 && cardY < label.bottom - frame.top) {
      cardX = Math.min(right - w, Math.max(cardX, label.right - frame.left + 16));
    }
    card.style.transform = `translate(${cardX.toFixed(1)}px, ${cardY.toFixed(1)}px)`;
    dot.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
    const end = under ? cardY : cardY + h;
    lead.style.top = Math.min(spot.y, end).toFixed(1) + "px";
    lead.style.left = spot.x.toFixed(1) + "px";
    lead.style.height = Math.abs(end - spot.y).toFixed(1) + "px";
    root.classList.toggle("is-under", under);
    hero.classList.toggle("has-hint-under", under);
    root.classList.add("is-shown");
  }
  function hide() {
    root.classList.remove("is-shown");
    hero.classList.remove("has-hint-under");
  }

  let next = 0, change = 0, seen = -Infinity, on = false;
  return {
    parts, hide,
    /* Called with every picture. Any break, such as turning the hole, starts with a pause. */
    update(now, view, calm) {
      if (!calm || now - seen > 1500) { if (on) hide(); on = false; change = now + HIDDEN; }
      seen = now;
      if (now < change) return;
      on = !on;
      if (on) show(parts[next++ % parts.length], view); else hide();
      change = now + (on ? SHOWN : HIDDEN);
    }
  };
};
