// The 3D view: the shaped body and the draped garment with three.js (vendor/three, loaded only with this view).
// Drag to turn, pinch or scroll to zoom; Front, Side and Back; fabric colour; seam lines on or off.
import * as T from '../vendor/three/three.js';

export const FABRICS = Object.freeze({ rose: '#c9566f', denim: '#3d5a80', linen: '#d8cbb0', sage: '#7d9a7e' });
const SKIN = '#d6a58a';

function geometry(positions, indices, normals) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.BufferAttribute(normals, 3));
  g.setIndex(new T.BufferAttribute(indices, 1));
  return g;
}

/** A view in `host` (an element): returns { show(body, garment), colour(name), seams(on), look(side), dispose() }. */
export function createView(host) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); // kept: screenshots and tests read it
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'The garment on a body shaped to the measurements, in 3D');
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 0.05, 20);
  camera.up.set(0, 0, 1);
  scene.add(new T.HemisphereLight('#ffffff', '#8a7f78', 1.6));
  const key = new T.DirectionalLight('#ffffff', 2.2); key.position.set(-1.5, -2.5, 2.5); scene.add(key);
  const rim = new T.DirectionalLight('#ffffff', 0.8); rim.position.set(2, 2, 1.5); scene.add(rim);
  const controls = new T.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false; controls.enablePan = false; controls.minDistance = 0.6; controls.maxDistance = 6;
  const fabric = new T.MeshStandardMaterial({ color: FABRICS.rose, roughness: 0.9, side: T.DoubleSide });
  const skin = new T.MeshStandardMaterial({ color: SKIN, roughness: 0.65 });
  const seamMat = new T.LineBasicMaterial({ color: '#2b2b2b' });
  const group = new T.Group(); scene.add(group);
  const centre = new T.Vector3();
  let seamLines = null, frame = 0;
  const draw = () => { frame = 0; renderer.render(scene, camera); };
  const request = () => { frame ||= requestAnimationFrame(draw); };
  controls.addEventListener('change', request);
  const size = () => {
    const w = host.clientWidth || 300, h = host.clientHeight || 400;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); request();
  };
  const ro = new ResizeObserver(size); ro.observe(host); size();

  const look = (side = 'front') => {
    const d = 3.6, a = { front: -Math.PI / 2, side: 0, back: Math.PI / 2 }[side];
    camera.position.set(centre.x + d * Math.cos(a), centre.y + d * Math.sin(a), centre.z + 0.15);
    controls.target.copy(centre); controls.update(); request();
  };
  return {
    show(body, garment) {
      group.clear();
      group.add(new T.Mesh(geometry(body.positions, body.indices, body.normals), skin));
      group.add(new T.Mesh(geometry(garment.positions, garment.indices, garment.normals), fabric));
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(garment.seams, 3));
      seamLines = new T.LineSegments(sg, seamMat); group.add(seamLines);
      const box = new T.Box3().setFromBufferAttribute(new T.BufferAttribute(body.positions, 3));
      box.getCenter(centre); // the whole body in view, the garment in front of it
      look('front');
    },
    colour(name) { fabric.color.set(FABRICS[name]); request(); },
    seams(on) { if (seamLines) seamLines.visible = on; request(); },
    look,
    dispose() { ro.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
