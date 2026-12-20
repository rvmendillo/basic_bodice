// Face landmarks for Match my face, off the page. A classic worker (MediaPipe's loader uses importScripts), so it is not
// a module. The photo arrives as an ImageBitmap and is closed here once read: it is never stored, sent or logged.
// In: { image } (ImageBitmap). Out: { faces: [{ points: [[x, y, z] …] (0..1 of the image), matrix (4x4 or null) }] } or { error }.
/* global importScripts, MPVision */
const vendor = new URL('../vendor/mediapipe/', self.location.href).href;
importScripts(`${vendor}vision.js`);
let landmarker = null;
self.onmessage = async ({ data }) => {
  try {
    landmarker ??= await MPVision.FaceLandmarker.createFromOptions(await MPVision.FilesetResolver.forVisionTasks(vendor.slice(0, -1)), {
      baseOptions: { modelAssetPath: `${vendor}face_landmarker.task`, delegate: 'CPU' },
      runningMode: 'IMAGE', numFaces: 2, outputFacialTransformationMatrixes: true,
    });
    const r = landmarker.detect(data.image);
    self.postMessage({ faces: r.faceLandmarks.map((l, i) => ({ points: l.map((p) => [p.x, p.y, p.z]), matrix: r.facialTransformationMatrixes?.[i] ? Array.from(r.facialTransformationMatrixes[i].data) : null })) });
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  } finally {
    data.image?.close?.(); // the photo is let go at once
  }
};
