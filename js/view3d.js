// The 3D view: the person (textured skin, eyes, brows, lashes, hair) and the draped garment, with three.js
// (vendor/three, loaded only with this view). Drag to turn, pinch or scroll to zoom; Front, Side and Back.
// Colours are sRGB with alpha ('#rrggbbaa'): the skin, hair and fabric tint, the eyes' iris.
import * as T from '../vendor/three/three.js';
import { normals, renderPositions, placePart, eyeTriangles, dressed } from './avatar.js';

import { DEFAULT_LOOK } from './look.js';

const asset = (f) => new URL(`../assets/${f}`, import.meta.url).href;
/** '#rrggbbaa' -> { color (THREE.Color, sRGB), alpha 0..1 }. */
export function rgba(hex) {
  const n = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex ?? '');
  return n ? { color: new T.Color(`#${n[1]}`), alpha: n[2] ? parseInt(n[2], 16) / 255 : 1 } : { color: new T.Color('#808080'), alpha: 1 };
}
function geometry(positions, indices, norms, uv) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.BufferAttribute(norms, 3));
  if (uv) g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (indices) g.setIndex(new T.BufferAttribute(indices, 1));
  return g;
}
const loader = new T.TextureLoader(), textures = new Map(), redraws = new Set();
const texture = (f) => { // loads in the background: every view draws again when it arrives
  if (!textures.has(f)) { const t = loader.load(asset(f), () => redraws.forEach((r) => r())); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; textures.set(f, t); }
  return textures.get(f);
};
/** Morph targets on `mesh` from the face shapes: each of its vertices moves with the body vertex `of[i]`. */
function withShapes(mesh, shapes, of) {
  const n = of.length, attrs = [], dict = {};
  shapes.forEach((s, k) => {
    const dense = new Map();
    for (let j = 0; j < s.ids.length; j++) dense.set(s.ids[j], j);
    const d = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const j = dense.get(of[i]); if (j !== undefined) { d[i * 3] = s.deltas[j * 3]; d[i * 3 + 1] = s.deltas[j * 3 + 1]; d[i * 3 + 2] = s.deltas[j * 3 + 2]; } }
    attrs.push(new T.BufferAttribute(d, 3)); dict[s.name] = k;
  });
  mesh.geometry.morphAttributes.position = attrs;
  mesh.geometry.morphTargetsRelative = true;
  mesh.updateMorphTargets();
  mesh.morphTargetDictionary = dict; mesh.morphTargetInfluences = new Array(shapes.length).fill(0);
}
/** A part (eyes, brows, lashes, hair) placed on the body, as a mesh. */
function partMesh(part, pos, material) {
  const p = placePart(part, pos);
  return new T.Mesh(geometry(p, part.tri, normals(p, part.tri), part.uv), material);
}

/** A view in `host` (an element), kept for the session: { show(avatar, parts, pos, garment, look), setLook(look), setFace(img), hair(parts), seams(on), look(side) }. */
export function createView(host) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); // kept: screenshots and tests read it
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'The garment on a person shaped to the measurements, in 3D');
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 0.05, 20);
  camera.up.set(0, 0, 1);
  scene.add(new T.HemisphereLight('#ffffff', '#8a7f78', 1.5));
  const key = new T.DirectionalLight('#ffffff', 2.1); key.position.set(-1.5, -2.5, 2.5); scene.add(key);
  const rim = new T.DirectionalLight('#ffffff', 0.8); rim.position.set(2, 2, 1.5); scene.add(rim);
  const controls = new T.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false; controls.enablePan = false; controls.minDistance = 0.4; controls.maxDistance = 6;
  const mat = {
    skin: new T.MeshStandardMaterial({ roughness: 0.62 }),
    eyes: new T.MeshStandardMaterial({ roughness: 0.25, map: texture('eyes.webp') }),
    brows: new T.MeshStandardMaterial({ map: texture('eyebrows.webp'), transparent: true, alphaTest: 0.3, depthWrite: false, side: T.DoubleSide }),
    lashes: new T.MeshStandardMaterial({ color: '#5a4032', map: texture('eyelashes.webp'), transparent: true, alphaTest: 0.3, depthWrite: false, side: T.DoubleSide }),
    // hair: strands as cards, lit with a stretched highlight along them (anisotropy) and a soft sheen (story 10.6)
    hair: new T.MeshPhysicalMaterial({ roughness: 0.5, anisotropy: 0.6, anisotropyRotation: Math.PI / 2, sheen: 0.4, sheenRoughness: 0.5, transparent: true, alphaTest: 0.35, side: T.DoubleSide }),
    teeth: new T.MeshStandardMaterial({ roughness: 0.35, map: texture('teeth.webp') }),
    tongue: new T.MeshStandardMaterial({ roughness: 0.6, map: texture('tongue.webp') }),
    fabric: new T.MeshStandardMaterial({ roughness: 0.9, side: T.DoubleSide }),
    base: new T.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.95 }), // the plain garment everyone wears under it
  };
  const seamMat = new T.LineBasicMaterial({ color: '#2b2b2b' });
  // the photo view's skin: unlit (black base, the texture as its own light), as the trimmed three.js has no basic material
  const photoSkin = new T.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', roughness: 1, metalness: 0 });
  let photoOn = false;
  const group = new T.Group(), hairGroup = new T.Group(); scene.add(group); scene.add(hairGroup);
  const centre = new T.Vector3(), head = new T.Vector3();
  const empty = (g) => { for (const m of [...g.children]) m.geometry?.dispose(); g.clear(); }; // the old buffers freed on the GPU
  let seamLines = null, frame = 0, bodyPos = null, faced = [], faceShapes = [], current = { ...DEFAULT_LOOK }; // faced: [a mesh the face's shapes move, the body vertex each of its vertices goes with]
  const draw = () => { frame = 0; renderer.render(scene, camera); };
  const request = () => { frame ||= requestAnimationFrame(draw); };
  controls.addEventListener('change', request);
  let face = null, faceMap = null; // the face from a photo (an image with alpha, laid over the tinted skin), if any
  const applySkin = () => {
    const base = texture(`skin-${current.sex}.webp`);
    faceMap?.dispose(); faceMap = null;
    if (face && base.image?.width) { // the tint baked into a canvas, the face on top, so the face keeps its own colour
      const c = document.createElement('canvas'); c.width = base.image.width; c.height = base.image.height;
      const g = c.getContext('2d');
      g.drawImage(base.image, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = `#${rgba(current.skin).color.getHexString(T.SRGBColorSpace)}`; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over'; g.drawImage(face, 0, 0, c.width, c.height);
      faceMap = new T.CanvasTexture(c); faceMap.colorSpace = T.SRGBColorSpace; faceMap.anisotropy = 4;
      mat.skin.map = faceMap; mat.skin.color.set('#ffffff');
    } else { mat.skin.map = base; mat.skin.color.copy(rgba(current.skin).color); } // the model's face: the tint back
    mat.skin.needsUpdate = true;
  };
  redraws.add(() => { if (face && !faceMap) applySkin(); request(); });
  const size = () => {
    const w = host.clientWidth || 300, h = host.clientHeight || 400;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); request();
  };
  const ro = new ResizeObserver(size); ro.observe(host); size();
  const look = (side = 'front') => { // front, side, back: the whole person; face: a close-up of the head
    const at = side === 'face' ? head : centre, d = side === 'face' ? (photoOn ? 1.9 : 0.75) : 3.6, a = { front: -Math.PI / 2, side: 0, back: Math.PI / 2, face: -Math.PI / 2 }[side];
    camera.position.set(at.x + d * Math.cos(a), at.y + d * Math.sin(a), at.z + (side === 'face' ? 0.02 : 0.15));
    controls.target.copy(at); controls.update(); request();
  };
  const setLook = (l) => {
    current = { ...current, ...l };
    const tint = (m, hex) => { const { color, alpha } = rgba(hex); m.color.copy(color); m.opacity = alpha; m.transparent = m === mat.hair || m === mat.brows || m === mat.lashes || alpha < 1; m.needsUpdate = true; };
    tint(mat.skin, current.skin); tint(mat.hair, current.hairColor); tint(mat.brows, current.hairColor); tint(mat.fabric, current.fabric);
    mat.eyes.color.copy(rgba(current.eyes).color).lerp(new T.Color('#ffffff'), 0.55); // the iris tinted, the white kept light
    applySkin();
    request();
  };
  return {
    show(avatar, parts, pos, garment, l = {}, shapes = null, mouth = null) {
      empty(group); bodyPos = pos; faceShapes = shapes ?? [];
      const norms = normals(pos, avatar.indices), wear = dressed(avatar, pos, norms, garment.wears);
      const skin = new T.Mesh(geometry(renderPositions(avatar, pos), wear.skin, renderPositions(avatar, norms), avatar.render.uv), mat.skin);
      const brows = partMesh(parts.eyebrows, pos, mat.brows), lashes = partMesh(parts.eyelashes, pos, mat.lashes);
      faced = [[skin, avatar.render.map], [brows, parts.eyebrows.anchor], [lashes, parts.eyelashes.anchor]]; // brows and lashes follow their skin
      group.add(skin, new T.Mesh(geometry(wear.positions, null, wear.normals), mat.base));
      group.add(partMesh({ ...parts.eyes, tri: eyeTriangles(parts.eyes).ball }, pos, mat.eyes), brows, lashes);
      if (mouth) { // the teeth and tongue behind the lips (story 10.6): each follows its own body vertices, so the jaw moves them
        for (const [name, m] of [['teeth', mat.teeth], ['tongue', mat.tongue]]) {
          if (!mouth[name]) continue;
          const mesh = partMesh(mouth[name], pos, m);
          faced.push([mesh, mouth[name].anchor]);
          group.add(mesh);
        }
      }
      group.add(new T.Mesh(geometry(garment.positions, garment.indices, garment.normals), mat.fabric));
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(garment.seams, 3));
      seamLines = new T.LineSegments(sg, seamMat); group.add(seamLines);
      for (const m of group.children) m.frustumCulled = false; // the person is always in view: nothing to work out for it
      const box = new T.Box3().setFromBufferAttribute(new T.BufferAttribute(pos, 3));
      box.getCenter(centre); // the whole person in view
      head.set(centre.x, centre.y, box.max.z - 0.12);
      setLook(l);
      look('front');
    },
    /** Hair from a hair-*.bin (parsed), or none. */
    hair(hairParts) {
      empty(hairGroup);
      if (hairParts && bodyPos) {
        const [name, part] = Object.entries(hairParts)[0];
        mat.hair.map = texture(`hair-${name}.webp`); mat.hair.needsUpdate = true;
        hairGroup.add(partMesh(part, bodyPos, mat.hair));
      }
      request();
    },
    /** Where body points (positions, metres) fall on the canvas, as 0..1 across and down, and their depth. */
    project(points) {
      camera.updateMatrixWorld(); const v = new T.Vector3(), out = [];
      for (let i = 0; i < points.length; i += 3) { v.set(points[i], points[i + 1], points[i + 2]).project(camera); out.push([(v.x + 1) / 2, (1 - v.y) / 2, v.z]); }
      return out;
    },
    /** The face from a photo (an image with alpha the size of the skin texture), or null for the model's face. */
    setFace(img) { face = img; applySkin(); request(); },
    /** Whether the face from a photo is on (it waits for the skin texture). */
    wearsFace: () => !!faceMap,
    setLook, look,
    /**
     * The face's expression: ARKit shape weights ({ jawOpen: 0.4, … }, 0..1); missing names are 0. The 52 shapes
     * (scripts/arkit-shapes.py, made in Blender) become GPU morph targets with the first expression: most faces have none.
     */
    expression(weights = {}) {
      const any = Object.values(weights).some((w) => w > 0);
      for (const [mesh, of] of faced) {
        if (any && !mesh.morphTargetDictionary && faceShapes.length) withShapes(mesh, faceShapes, of);
        for (const [name, i] of Object.entries(mesh.morphTargetDictionary ?? {})) mesh.morphTargetInfluences[i] = Math.max(0, Math.min(1, weights[name] ?? 0));
      }
      request();
    },
    /** The face shapes' weights now, by name; none before the first expression (tests, and the native app's parity check). */
    expressionNow: () => { const mesh = faced[0]?.[0]; return Object.fromEntries(Object.entries(mesh?.morphTargetDictionary ?? {}).map(([n, i]) => [n, mesh.morphTargetInfluences[i]])); },
    seams(on) { if (seamLines) seamLines.visible = on; request(); },
    /** As in the photo (story 10.9): the skin unlit (the photo's own light and colour), no tone mapping, a long lens. */
    photoView(on) {
      if (on === photoOn) return;
      photoOn = on;
      for (const m of group.children) if (m.material === mat.skin || m.material === photoSkin) m.material = on ? photoSkin : mat.skin;
      photoSkin.emissiveMap = mat.skin.map; photoSkin.emissive.copy(mat.skin.color); photoSkin.needsUpdate = true;
      renderer.toneMapping = on ? 0 : T.ACESFilmicToneMapping; // 0: three.js NoToneMapping, not among the names the vendored build exports
      camera.fov = on ? 12 : 30; camera.updateProjectionMatrix(); request();
    },
  };
}
