import {
  CanvasTexture, CatmullRomCurve3, CircleGeometry, ExtrudeGeometry, Group, Material,
  Mesh, MeshBasicMaterial, MeshMatcapMaterial, OrthographicCamera, Scene, Shape,
  ShapeGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cardFace, studio } from "./materials";

function deck(silver: Material) {
  const shape = new Shape();
  const w = 2.5, h = 1.57, r = .19;
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  const edge = new ExtrudeGeometry(shape, { depth: .05, bevelSize: .016, bevelThickness: .014, bevelSegments: 3 });
  const face = new ShapeGeometry(shape);
  const uv = face.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, .5 + uv.getX(i) / (w * 2), .5 + uv.getY(i) / (h * 2));
  }
  return [0, 1, 2].map(index => {
    const card = new Mesh(edge, silver);
    const print = new Mesh(face, new MeshBasicMaterial({ map: cardFace(index) }));
    print.position.z = .065;
    card.add(print);
    return card;
  });
}

function padlock(silver: Material) {
  const lock = new Group();
  const enamel = new MeshMatcapMaterial({ matcap: studio(true) });
  const body = new Mesh(new RoundedBoxGeometry(2.34, 1.88, .9, 8, .29), enamel);
  const dark = new MeshBasicMaterial({ color: 0x061333 });
  const key = new Shape();
  key.absarc(0, .17, .24, -1.12, Math.PI + 1.12, false);
  key.lineTo(-.173, -.39);
  key.quadraticCurveTo(-.19, -.46, -.12, -.46);
  key.lineTo(.12, -.46);
  key.quadraticCurveTo(.19, -.46, .173, -.39);
  key.closePath();
  const cutout = new Mesh(new ExtrudeGeometry(key, {
    depth: .01, bevelSize: .015, bevelThickness: .018, bevelSegments: 3,
  }), [dark, silver]);
  cutout.position.z = .445;
  lock.add(body, cutout);

  // The left leg slides inside the body. The shorter one clears the top
  // before the shackle pivots, and comes down only after the pivot returns.
  const points = [new Vector3(0, .23, 0), new Vector3(0, .98, 0)];
  for (let j = 0; j <= 30; j++) {
    const a = Math.PI * (1 - j / 30);
    points.push(new Vector3(.68 + .68 * Math.cos(a), 1.52 + .68 * Math.sin(a), 0));
  }
  points.push(new Vector3(1.36, .81, 0));
  const shackle = new Mesh(new TubeGeometry(new CatmullRomCurve3(points), 88, .17, 36), silver);
  shackle.position.x = -.68;
  const cap = new Mesh(new CircleGeometry(.17, 32), silver);
  cap.rotation.x = Math.PI / 2;
  cap.position.copy(points[points.length - 1]);
  shackle.add(cap);
  const socket = new Mesh(new CircleGeometry(.188, 32), dark);
  socket.rotation.x = -Math.PI / 2;
  socket.position.set(.68, .942, 0);
  lock.add(shackle, socket);
  return { lock, shackle };
}

function smooth(x: number) {
  const a = Math.min(1, Math.max(0, x));
  return a * a * (3 - 2 * a);
}

export function mountVault(canvas: HTMLCanvasElement, onReady: () => void) {
  const attributes = { alpha: true, antialias: true, powerPreference: "low-power" } as const;
  const context = canvas.getContext("webgl2", attributes);
  if (!(context instanceof WebGL2RenderingContext)) throw new Error("3D rendering is unavailable");
  const renderer = new WebGLRenderer({ ...attributes, canvas, context });
  const scene = new Scene();
  const camera = new OrthographicCamera(-4, 4, 3.4, -3.4, .1, 40);
  camera.position.z = 15;
  const silver = new MeshMatcapMaterial({ matcap: studio() });
  const cards = deck(silver);
  const { lock, shackle } = padlock(silver);
  const rig = new Group();
  rig.add(...cards, lock);
  scene.add(rig);
  const stage = canvas.parentElement!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let x = 0, y = 0, aimX = 0, aimY = 0;
  let visible = true, paused = false, frame = 0, time = 0, last = 0;
  let target = 0, open = 1, start = 1, elapsed = -.12;
  let firstFrame = true;

  function draw(now: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    const still = motion.matches || paused;
    const seconds = last ? (now - last) * .001 : 0;
    const dt = Math.min(seconds, .065);
    last = now;
    if (!still) time += dt;
    elapsed += seconds;
    const t = still ? 1 : smooth(elapsed / .97);
    open = start + (target - start) * t;
    const follow = still ? 1 : 1 - Math.exp(-6 * dt);
    x += ((still ? 0 : aimX) - x) * follow;
    y += ((still ? 0 : aimY) - y) * follow;
    const wave = still ? 0 : Math.sin(time * 1.3);
    // Let the lock settle against the stack as the shackle seats.
    const impact = !target && !still ? Math.sin(Math.PI * smooth((t - .78) / .22)) : 0;
    rig.position.y = .065 * wave;
    rig.rotation.set(y * .15, x * .22 + wave * .035, .025 * x);
    cards.forEach((card, index) => {
      const fan = smooth((open - index * .11) * 1.29);
      card.rotation.set(-.14, -.29, .2 + (index - 1) * (.018 - .12 * fan) + wave * .017 + fan * (.035 - index * .025), "YXZ");
      card.position.set(-.72 + .25 * index - fan * .16, -.21 + .55 * index + (index - 1) * .28 * fan, -(.29 + fan * .12) * index);
    });
    lock.position.set(1.86 + .27 * open, -1.05 - open * .28 - .11 * wave - .11 * impact, 1.84);
    lock.rotation.set(.19 + y * .045, -.29 + .05 * open, -.12 + x * .025 + wave * .035);
    shackle.position.y = .49 * smooth(open * 2.15);
    shackle.rotation.y = -.47 * smooth((open - .4) / .6);
    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      onReady();
    }
    if (!still) frame = requestAnimationFrame(draw);
  }

  function request() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    request();
  });
  observer.observe(canvas);
  function resize() {
    // Limit fill rate on high-density screens.
    const width = Math.min(1320, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    renderer.setSize(width, Math.round(width * .85), false);
    request();
  }
  const size = new ResizeObserver(resize);
  size.observe(stage);
  function point(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    const rect = stage.getBoundingClientRect();
    aimX = 2 * (event.clientX - rect.left) / rect.width - 1;
    aimY = 2 * (event.clientY - rect.top) / rect.height - 1;
  }
  function rest() { aimX = aimY = 0; }
  stage.addEventListener("pointermove", point);
  stage.addEventListener("pointerleave", rest);
  document.addEventListener("visibilitychange", request);
  motion.addEventListener("change", request);
  resize();
  return {
    update(locked: boolean, pause: boolean) {
      paused = pause;
      const next = locked ? 0 : 1;
      if (target !== next) {
        start = open;
        target = next;
        elapsed = 0;
        last = performance.now();
      }
      request();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      size.disconnect();
      stage.removeEventListener("pointermove", point);
      stage.removeEventListener("pointerleave", rest);
      document.removeEventListener("visibilitychange", request);
      motion.removeEventListener("change", request);
      const materials = new Set<Material>();
      scene.traverse(obj => {
        if (!(obj instanceof Mesh)) return;
        obj.geometry.dispose();
        for (const mat of [obj.material].flat()) materials.add(mat);
      });
      for (const mat of materials) {
        if (mat instanceof MeshMatcapMaterial) mat.matcap?.dispose();
        if (mat instanceof MeshBasicMaterial && mat.map instanceof CanvasTexture) mat.map.dispose();
        mat.dispose();
      }
      renderer.dispose();
    },
  };
}
