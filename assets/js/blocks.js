/* A small see-through canvas for the blocks around one button. It scrolls with
 * the page, behind the words, and covers the window while the blocks travel.
 */
window.HamBlocks = ({THREE, button, material, frame, margin, lost}) => {
  let renderer = null, mesh = null, shape = "";
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const canvas = document.createElement("canvas");
  canvas.className = "cubes";
  canvas.setAttribute("aria-hidden", "true");

  const stage = {
    broken: false,
    near: height => {
      const box = button.getBoundingClientRect();
      return box.bottom > -margin && box.top < height + margin;
    },
    /* One box per entry; every attribute holds four numbers per box. */
    fill(attributes) {
      const box = new THREE.BoxGeometry(1, 1, 1), geometry = new THREE.InstancedBufferGeometry();
      geometry.index = box.index;
      geometry.setAttribute("position", box.attributes.position);
      geometry.setAttribute("normal", box.attributes.normal);
      for (const [name, numbers] of Object.entries(attributes)) {
        geometry.setAttribute(name, new THREE.InstancedBufferAttribute(numbers, 4));
        geometry.instanceCount = numbers.length / 4;
      }
      if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
      mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      scene.add(mesh);
    },
    start() {
      if (renderer || stage.broken) return !stage.broken;
      try {
        renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true});
      } catch { fail(); return false; }
      renderer.setClearColor(0, 0);
      document.getElementById("cosmos").after(canvas);
      canvas.addEventListener("webglcontextlost", fail);
      return true;
    },
    render(box, width, height, whole) {
      // Stays inside the window's width, so the page never grows sideways.
      const left = whole ? 0 : Math.max(0, Math.floor(box.left - margin)), top = whole ? 0 : Math.floor(box.top - margin);
      const w = whole ? width : Math.min(width, Math.ceil(box.right + margin)) - left, h = whole ? height : Math.ceil(box.height + margin * 2);
      frame.value.set(left, top, w, h);
      const pageTop = whole ? 0 : top + Math.round(scrollY), next = [left, pageTop, w, h, whole].join();
      if (next !== shape) {
        shape = next;
        canvas.style.cssText = `position:${whole ? "fixed" : "absolute"};left:${left}px;top:${pageTop}px;width:${w}px;height:${h}px`;
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
      }
      renderer.render(scene, camera);
      if (renderer.info.programs.some(program => program.diagnostics?.runnable === false)) fail();
      return !stage.broken;
    }
  };
  function fail() {
    stage.broken = true;
    canvas.remove();
    lost?.();
  }
  return stage;
};
