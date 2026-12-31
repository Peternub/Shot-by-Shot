import * as T from '/three/three.module.js';

const distance = 12;
const smooth = (t) => T.MathUtils.smootherstep(t, 0, 1);

function buildPortal() {
  const hall = new T.Group();
  const stone = new T.MeshPhongMaterial({ color: 0x292929, specular: 0x383838, shininess: 28 });
  const enamel = new T.MeshPhongMaterial({ color: 0x101010, specular: 0x666666, shininess: 70 });
  const silver = new T.MeshPhongMaterial({ color: 0x999999, specular: 0xffffff, shininess: 45 });
  const light = new T.MeshBasicMaterial({ color: 0xffffff });
  const cube = new T.BoxGeometry();
  function slab(parent, material, x, y, z, width, height, depth) {
    const mesh = new T.Mesh(cube, material);
    mesh.scale.set(width, height, depth);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  slab(hall, enamel, 0, -0.08, 0, 40, 0.16, distance);
  slab(hall, stone, 0, 8, 0, 40, 4, 0.9);
  for (let i = 0; i < 6; i++) {
    slab(hall, stone, 0, 0.002, i * 2 - 5, 25, 0.005, 0.025);
  }
  for (const sign of [-1, 1]) {
    slab(hall, stone, sign * 11.95, 3, 0, 20, 6, 0.9);
    for (let i = 0; i < 5; i++) {
      const dx = 2.05 + i * 0.18;
      const front = 0.44 + i * 0.14;
      slab(hall, stone, sign * dx, 3, front, 0.165, 6 + i * 0.28, 0.34);
      slab(hall, i === 1 ? light : silver, sign * (dx - 0.073), 3, front + 0.17, 0.019, 6 + i * 0.28, 0.025);
      if (sign > 0) slab(hall, stone, 0, 6 + i * 0.14, front, dx * 2, 0.13, 0.34);
    }
    for (let i = 0; i < 22; i++) {
      const x = sign * (3.15 + i * 0.37);
      slab(hall, enamel, x, 4, 0.64, 0.18, 8, 0.5);
      slab(hall, stone, x, 0.003, 0, 0.014, 0.008, distance);
      if (i % 7 === 0) slab(hall, light, x, 3, 0.9, 0.028, 6, 0.04);
    }
    slab(hall, silver, sign * 2.2, 0.008, 0, 0.024, 0.01, distance);
    const hinge = new T.Group();
    hinge.name = sign < 0 ? 'left' : 'right';
    hinge.position.set(sign * 1.95, 0, 0);
    hall.add(hinge);
    const center = -sign * 0.975;
    slab(hinge, enamel, center, 3, 0, 1.94, 6, 0.28);
    for (let i = 0; i < 18; i++) {
      const x = -sign * (0.12 + i * 0.1);
      slab(hinge, stone, x, 3, 0.15, 0.054, 5.72, 0.06).rotation.y = 0.45;
    }
    for (const x of [0.07, 1.88]) slab(hinge, silver, -sign * x, 3, 0.19, 0.032, 5.92, 0.03);
    for (const y of [0.1, 5.9]) slab(hinge, silver, center, y, 0.19, 1.82, 0.026, 0.04);
    slab(hinge, light, -sign * 1.935, 3, 0.151, 0.014, 5.98, 0.016);
    for (const radius of [0.53, 0.65, 0.69]) {
      const ring = new T.Mesh(new T.TorusGeometry(radius, radius === 0.53 ? 0.036 : 0.012, 8, 48, Math.PI), silver);
      ring.rotation.z = sign * -Math.PI / 2;
      ring.position.set(-sign * 1.95, 4.35, 0.23);
      hinge.add(ring);
    }
    slab(hinge, silver, -sign * 1.77, 2.05, 0.29, 0.055, 1.35, 0.1);
    for (const y of [1.45, 2.65]) slab(hinge, silver, -sign * 1.77, y, 0.21, 0.07, 0.07, 0.2);
  }
  return hall;
}

export function createHall() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new T.Scene();
  scene.background = new T.Color(0x080808);
  scene.fog = new T.Fog(0x101010, 10, 23);
  const camera = new T.PerspectiveCamera(48, 1, 0.08, 40);
  const portal = buildPortal();
  const next = portal.clone();
  next.position.z = -distance;
  scene.add(portal, next, new T.AmbientLight(0xffffff, 0.56));
  const beam = new T.SpotLight(0xffffff, 155, 18, 1.2, 0.78);
  beam.position.set(-3.7, 7.7, 4);
  beam.target.position.set(0, 2.5, 0);
  scene.add(beam, beam.target);
  const fill = new T.PointLight(0xffffff, 32, 11);
  fill.position.set(3.8, 2, 3);
  scene.add(fill);
  const left = portal.getObjectByName('left');
  const right = portal.getObjectByName('right');
  let frame;
  let parent;
  let start;
  let origin;
  function paint(time) {
    const t = start == null ? 0 : Math.min(1, (time - start) / 1850);
    const angle = smooth(t / 0.64) * 1.55;
    left.rotation.y = angle;
    right.rotation.y = -angle;
    const travel = smooth((t - 0.09) / 0.91);
    camera.position.set(0.26 * Math.sin(Math.PI * travel), 2.68 - 0.28 * Math.sin(Math.PI * travel), origin - distance * travel);
    camera.rotation.x = 0.028;
    beam.position.z = 4 - distance * travel;
    beam.target.position.z = -distance * travel;
    fill.position.z = 3 - distance * travel;
    renderer.render(scene, camera);
    if (start != null && t < 1) frame = requestAnimationFrame(paint);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = parent;
    if (!width || !height) return;
    camera.aspect = width / height;
    origin = 8.6;
    camera.fov = Math.max(48, T.MathUtils.radToDeg(2 * Math.atan(2.6 / (origin * camera.aspect))));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(width, height, false);
    cancelAnimationFrame(frame);
    paint(performance.now());
  }
  const observer = new ResizeObserver(resize);
  function detach() {
    observer.disconnect();
    cancelAnimationFrame(frame);
    canvas.remove();
  }
  return {
    attach(world, animate) {
      detach();
      parent = world;
      world.prepend(canvas);
      world.classList.add('rendered');
      start = animate ? performance.now() : null;
      observer.observe(world);
      resize();
    },
    detach
  };
}
