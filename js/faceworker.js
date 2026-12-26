// Face landmarks for Match my face, off the page. A classic worker (MediaPipe's loader uses importScripts), so it is not
// a module. The photo arrives as an ImageBitmap and is closed here once read: it is never stored, sent or logged.
// In: { image } (ImageBitmap), with { live: true } for a camera frame (only its expression comes back). Out: { faces: [{ points: [[x, y, z] …] (0..1 of the image), matrix (4x4 or null) }],
// hair: { mask: Uint8Array (1 = hair), w, h } or null } or { error }. The hair mask is found only when { hair: true }.
/* global importScripts, MPVision */
const vendor = new URL('../vendor/mediapipe/', self.location.href).href;
importScripts(`${vendor}vision.js`);
let landmarker = null, segmenter = null;
self.onmessage = async ({ data }) => {
  try {
    landmarker ??= await MPVision.FaceLandmarker.createFromOptions(await MPVision.FilesetResolver.forVisionTasks(vendor.slice(0, -1)), {
      baseOptions: { modelAssetPath: `${vendor}face_landmarker.task`, delegate: 'CPU' },
      runningMode: 'IMAGE', numFaces: 2, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: true,
    });
    const r = landmarker.detect(data.image);
    let hair = null;
    if (data.hair && r.faceLandmarks.length === 1) {
      segmenter ??= await MPVision.ImageSegmenter.createFromOptions(await MPVision.FilesetResolver.forVisionTasks(vendor.slice(0, -1)), {
        baseOptions: { modelAssetPath: `${vendor}hair_segmenter.task`, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false,
      });
      const s = segmenter.segment(data.image), m = s.categoryMask;
      hair = { mask: new Uint8Array(m.getAsUint8Array()), w: m.width, h: m.height };
      s.close();
    }
    // shapes: the face's 52 ARKit blendshape scores (0..1), for Copy my face live (story 10.5)
    const shapes = (i) => Object.fromEntries((r.faceBlendshapes?.[i]?.categories ?? []).filter((c) => c.categoryName !== '_neutral').map((c) => [c.categoryName, c.score]));
    const out = data.live
      ? { faces: r.faceLandmarks.slice(0, 1).map((_, i) => ({ shapes: shapes(i) })), hair: null } // live: the scores only, no face points
      : { faces: r.faceLandmarks.map((l, i) => ({ points: l.map((p) => [p.x, p.y, p.z]), matrix: r.facialTransformationMatrixes?.[i] ? Array.from(r.facialTransformationMatrixes[i].data) : null, shapes: shapes(i) })), hair };
    self.postMessage(out, hair ? [hair.mask.buffer] : []);
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  } finally {
    data.image?.close?.(); // the photo is let go at once
  }
};
