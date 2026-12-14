import {
  BufferGeometry, Group, Line, LineBasicMaterial, PerspectiveCamera,
  Points, PointsMaterial, Scene, Vector3, WebGLRenderer,
} from 'three';

const point = (x, y, z) => new Vector3(x, y, z);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function trace(parent, points, color, opacity) {
  const geometry = new BufferGeometry().setFromPoints(points);
  const material = new LineBasicMaterial({ color, opacity, transparent: true, depthWrite: false });
  parent.add(new Line(geometry, material));
}

function lights(parent, points, color, size, opacity) {
  const geometry = new BufferGeometry().setFromPoints(points);
  const material = new PointsMaterial({ color, size, opacity, transparent: true, depthWrite: false });
  parent.add(new Points(geometry, material));
}

function tunnel(root) {
  const group = new Group();
  group.position.x = 2.2;
  root.add(group);

  for (let i = 0; i < 11; i += 1) {
    const z = -3.6 * i;
    const light = i % 3 === 0;
    trace(group, [
      point(-6.8, -1, z), point(-6.8, 3.7, z), point(-4.3, 6.5, z),
      point(4.3, 6.5, z), point(6.8, 3.7, z), point(6.8, -1, z),
    ], light ? 0xdaff63 : 0x859b7b, light ? 0.46 - i * 0.025 : 0.24 - i * 0.012);

    trace(group, [
      point(-6.8, -1, z), point(-2.7, -1, z), point(-2.2, -0.96, z - 0.5),
    ], 0xd7f862, light ? 0.50 : 0.22);
    trace(group, [
      point(6.8, -1, z), point(2.7, -1, z), point(2.2, -0.96, z - 0.5),
    ], 0xd7f862, light ? 0.50 : 0.22);
  }

  for (const lane of [-6.8, -2.15, 2.15, 6.8]) {
    trace(group, [point(lane, -1.03, 5), point(lane, -1.03, -38)], 0xcbe6a1, 0.30);
  }
  const specks = Array.from({ length: 120 }, (_, i) =>
    point(Math.sin(i * 12.731) * 8, Math.cos(i * 42.19) * 3 + 2, -1 - (i / 120) * 32));
  lights(group, specks, 0xe8ffc7, 0.029, 0.46);
}

export function mountStadium(element) {
  const canvas = element.querySelector('canvas');
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 110);
  const moving = new Group();
  scene.add(moving);
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  } catch {
    return;
  }
  tunnel(moving);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.setClearColor(0x000000, 0);
  element.dataset.webgl = 'ready';

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0 };
  const current = { x: 0, y: 0, scroll: 0 };
  const [cx, cy, cz] = [0, 2.05, 10];
  const look = point(0.4, 1.45, -11);
  let scrollGoal = 0;
  let frame = 0;
  let visible = true;
  let viewportHeight = 1;
  let disposed = false;
  let contextLost = false;

  function draw() {
    frame = 0;
    if (!visible || disposed || contextLost) return;
    const canMove = !motion.matches;
    const goalX = canMove ? pointer.x : 0;
    const goalY = canMove ? pointer.y : 0;
    const scroll = canMove ? scrollGoal : 0;
    const ease = canMove ? 0.13 : 1;
    current.x += (goalX - current.x) * ease;
    current.y += (goalY - current.y) * ease;
    current.scroll += (scroll - current.scroll) * ease;

    camera.position.set(cx + current.x * 0.82, cy - current.y * 0.44 + current.scroll * 0.75, cz - current.scroll * 1.25);
    camera.lookAt(look.x + current.x * 0.31, look.y - current.y * 0.13, look.z);
    element.style.setProperty('--art-x', `${current.x * -15}px`);
    element.style.setProperty('--art-y', `${current.y * -10 + current.scroll * 62}px`);
    element.style.setProperty('--type-y', `${current.scroll * 18}px`);
    renderer.render(scene, camera);

    const residual = Math.abs(goalX - current.x) + Math.abs(goalY - current.y) + Math.abs(scroll - current.scroll);
    if (residual > 0.002) render();
  }

  function render() {
    if (!frame && visible && !disposed && !contextLost) frame = requestAnimationFrame(draw);
  }

  const resize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height) return;
    viewportHeight = height;
    camera.aspect = width / height;
    camera.fov = camera.aspect < 0.86 ? 52 : 45;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  });
  resize.observe(element);

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) render();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  });
  observer.observe(element);

  function move(event) {
    if (event.pointerType === 'touch' || motion.matches) return;
    const bounds = element.getBoundingClientRect();
    pointer.x = clamp((event.clientX - bounds.left) / bounds.width * 2 - 1, -1, 1);
    pointer.y = clamp((event.clientY - bounds.top) / bounds.height * 2 - 1, -1, 1);
    render();
  }

  function leave() {
    pointer.x = 0;
    pointer.y = 0;
    render();
  }

  function scroll() {
    scrollGoal = clamp(window.scrollY / viewportHeight, 0, 1);
    render();
  }

  function loseContext(event) {
    event.preventDefault();
    contextLost = true;
    delete element.dataset.webgl;
  }

  function restoreContext() {
    contextLost = false;
    element.dataset.webgl = 'ready';
    render();
  }

  function dispose(event) {
    if (event.persisted) return;
    disposed = true;
    cancelAnimationFrame(frame);
    resize.disconnect();
    observer.disconnect();
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerleave', leave);
    canvas.removeEventListener('webglcontextlost', loseContext);
    canvas.removeEventListener('webglcontextrestored', restoreContext);
    motion.removeEventListener('change', render);
    window.removeEventListener('scroll', scroll);
    window.removeEventListener('pagehide', dispose);
    scene.traverse((node) => {
      node.geometry?.dispose();
      node.material?.dispose();
    });
    renderer.dispose();
  }

  element.addEventListener('pointermove', move, { passive: true });
  element.addEventListener('pointerleave', leave, { passive: true });
  canvas.addEventListener('webglcontextlost', loseContext);
  canvas.addEventListener('webglcontextrestored', restoreContext);
  motion.addEventListener('change', render);
  window.addEventListener('scroll', scroll, { passive: true });
  window.addEventListener('pagehide', dispose);
  scroll();
}
