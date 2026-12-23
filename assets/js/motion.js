/* Small page motion: heading reveals, depth while scrolling, and the Pingcardia
 * preview that leans toward the pointer. Everything stays still for readers
 * who ask for less motion.
 */
(() => {
  "use strict";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;

  /* Headings, line by line */
  if ("IntersectionObserver" in window && !reduced.matches) {
    root.classList.add("reveals");
    const seen = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-seen");
      seen.unobserve(entry.target);
    }), {rootMargin: "0px 0px -12% 0px"});
    document.querySelectorAll(".lines").forEach(heading => seen.observe(heading));
  }

  /* Depth: elements drift a little against the scroll */
  const drifting = [...document.querySelectorAll("[data-drift]")].map(element => ({element, rate: Number(element.dataset.drift), shift: 0}));
  let queued = false;
  function drift() {
    queued = false;
    const middle = window.innerHeight / 2;
    // Read everything first, then write, so the browser lays out once.
    const plans = drifting.map(item => {
      if (reduced.matches) return 0;
      const box = item.element.getBoundingClientRect();
      if (box.bottom < -200 || box.top > window.innerHeight + 200) return item.shift;
      const offset = box.top - item.shift + box.height / 2 - middle;
      return Math.max(-28, Math.min(28, offset * item.rate));
    });
    drifting.forEach((item, i) => {
      if (Math.abs(plans[i] - item.shift) < 0.05) return;
      item.shift = plans[i];
      item.element.style.transform = "translate3d(0," + item.shift.toFixed(2) + "px,0)";
    });
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(drift); } };
  window.addEventListener("scroll", queue, {passive: true});
  window.addEventListener("resize", queue, {passive: true});
  drift();

  /* Pingcardia preview */
  const work = document.querySelector(".work");
  const screen = document.querySelector(".work-screen");
  const canvas = document.querySelector(".work-pulse");
  const context = canvas?.getContext("2d");
  if (!work || !screen || !context) return;
  const rest = {x: 5, y: window.innerWidth <= 560 ? -7 : -13};
  const now = {...rest}, goal = {...rest};
  let frame = 0, last = 0, clock = 0, near = false, width = 1, height = 1;

  // A ping trace: calm line, uneven replies, an occasional spike.
  const reply = i => {
    const h = Math.sin(i * 127.1) * 43758.5453, f = h - Math.floor(h);
    return f > 0.93 ? 0.55 + (f - 0.93) * 6 : f * 0.16;
  };
  function trace() {
    context.clearRect(0, 0, width, height);
    const gap = 15, offset = clock * 34;
    const first = Math.floor(offset / gap);
    for (const line of [{y: 0.2, tall: 0.15, light: 0.5}, {y: 0.95, tall: 0.12, light: 0.28}]) {
      const seed = line.y * 1000;
      const fade = context.createLinearGradient(0, 0, width, 0);
      fade.addColorStop(0, "rgba(96,160,255,0)");
      fade.addColorStop(0.35, "rgba(96,160,255," + line.light + ")");
      fade.addColorStop(0.9, "rgba(96,160,255," + line.light + ")");
      fade.addColorStop(1, "rgba(96,160,255,0)");
      context.strokeStyle = fade;
      context.lineWidth = 1.2;
      context.lineJoin = "round";
      context.beginPath();
      for (let i = 0; i <= width / gap + 2; i++) {
        const x = i * gap - (offset - first * gap);
        const y = height * line.y - reply(first + i + seed) * height * line.tall;
        if (i) context.lineTo(x, y); else context.moveTo(x, y);
      }
      context.stroke();
    }
  }
  function size() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    trace();
  }
  function step(time) {
    frame = requestAnimationFrame(step);
    if (last && time - last < 30) return;
    const delta = last ? Math.min((time - last) / 1000, 0.1) : 0;
    last = time;
    clock += delta;
    const pull = 1 - Math.exp(-delta * 6);
    now.x += (goal.x - now.x) * pull;
    now.y += (goal.y - now.y) * pull;
    screen.style.setProperty("--tilt-x", now.x.toFixed(2) + "deg");
    screen.style.setProperty("--tilt-y", now.y.toFixed(2) + "deg");
    trace();
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (near && !reduced.matches && !document.hidden) frame = requestAnimationFrame(step);
    else trace();
  }
  work.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || reduced.matches) return;
    const box = work.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    goal.x = 7 - y * 11;
    goal.y = -15 + x * 15;
    screen.style.setProperty("--glare-x", (x * 100).toFixed(1) + "%");
    screen.style.setProperty("--glare-y", (y * 100).toFixed(1) + "%");
  }, {passive: true});
  work.addEventListener("pointerleave", () => Object.assign(goal, rest));
  new IntersectionObserver(entries => { near = entries[0].isIntersecting; sync(); }).observe(work);
  new ResizeObserver(size).observe(canvas);
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  size();
})();
