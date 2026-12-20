# three.js 0.187.0 (MIT), bundled

`three.js` here is the npm package three@0.187.0, bundled to one minified ES module with esbuild 0.25.0, keeping only
what the 3D view uses: the WebGL renderer, scene, camera, mesh, geometry, materials, lights and OrbitControls.

Entry (OrbitControls' `from 'three'` pointed at `../../../build/three.module.js`):

```js
export { WebGLRenderer, Scene, PerspectiveCamera, Mesh, BufferGeometry, BufferAttribute, Float32BufferAttribute, MeshStandardMaterial, MeshPhysicalMaterial, HemisphereLight, DirectionalLight, AmbientLight, Color, DoubleSide, Group, LineSegments, LineBasicMaterial, Vector3, Box3, SRGBColorSpace, ACESFilmicToneMapping, PlaneGeometry, ShadowMaterial, TextureLoader, CanvasTexture } from './package/build/three.module.js';
export { OrbitControls } from './package/examples/jsm/controls/OrbitControls.js';
```

`npx esbuild@0.25.0 entry.js --bundle --format=esm --minify --legal-comments=inline --outfile=three.js`

Its SHA-256 is pinned in `tests/profiles.test.mjs`. Checked: no `eval`, `new Function` or `innerHTML` (the page's CSP and Trusted Types would block them).
