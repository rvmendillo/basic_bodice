// Copy my face live (story 10.5): the front camera's frames, a few a second, read by MediaPipe on this device (js/faceworker.js)
// into the 52 ARKit expression scores, which drive the 3D person's face shapes (made in Blender, scripts/arkit-shapes.py).
// No frame is kept, drawn, stored or sent: each is read and let go at once; only the scores reach the page.
let stream = null, worker = null, timer = 0, busy = false;

/** Start: `onShapes(scores)` with each frame's expression. Resolves once the camera is on; throws if it is refused. */
export async function startLive(onShapes, { video = document.createElement('video'), every = 100 } = {}) {
  stopLive();
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 } }, audio: false });
  video.muted = true; video.playsInline = true; video.srcObject = stream;
  await video.play();
  worker = new Worker(new URL('./faceworker.js', import.meta.url));
  worker.onmessage = ({ data }) => { busy = false; const s = data.faces?.[0]?.shapes; if (s) onShapes(s); };
  timer = setInterval(async () => {
    if (busy || !stream || video.readyState < 2) return;
    busy = true;
    try { const image = await createImageBitmap(video); worker?.postMessage({ image, live: true }, [image]); } catch { busy = false; }
  }, every);
}

/** Stop: the camera off, the reader gone. */
export function stopLive() {
  clearInterval(timer); timer = 0; busy = false;
  stream?.getTracks().forEach((t) => t.stop()); stream = null;
  worker?.terminate(); worker = null;
}
export const isLive = () => !!stream;
