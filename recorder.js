import { FilterEngine, FILTERS } from "./filters.js";
import { FaceTracker } from "./face-tracker.js";

const $ = id => document.getElementById(id);

const FPS = 30;
const TRACK_INTERVAL_MS = 40;
const IDLE_MESSAGE = "Ready. Press Start and choose what to share.";

const canvas = $("preview");
const ctx = canvas.getContext("2d");
const engine = new FilterEngine();
const tracker = new FaceTracker();

const state = {
  recorder: null,
  chunks: [],
  screen: null,
  camera: null,
  mic: null,
  screenVideo: null,
  cameraVideo: null,
  audioContext: null,
  ticker: null,
  startedAt: 0,
  pausedAt: 0,
  pausedTotal: 0,
  shownSecond: -1,
  objectUrl: null,
  filter: "none",
  lastTrack: 0,
  idleRunning: false
};

function setStatus(message) {
  $("status").textContent = message;
}

function restingStatus() {
  if (!state.recorder) return IDLE_MESSAGE;
  return state.recorder.state === "paused" ? "Paused." : "Recording.";
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function timestamp() {
  const d = new Date();
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function elapsedSeconds() {
  const now = state.pausedAt || Date.now();
  return Math.max(0, Math.floor((now - state.startedAt - state.pausedTotal) / 1000));
}

function updateTimer() {
  const seconds = elapsedSeconds();
  if (seconds === state.shownSecond) return;
  state.shownSecond = seconds;
  $("timer").textContent = `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

function pickMimeType() {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm"
  ];
  return candidates.find(type => MediaRecorder.isTypeSupported(type)) || "";
}

async function createVideo(stream) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play();
  return video;
}

async function requestUserMedia(constraints) {
  try {
    return await navigator.mediaDevices.getUserMedia(constraints);
  } catch {
    return null;
  }
}

function stopStream(stream) {
  if (stream) stream.getTracks().forEach(track => track.stop());
}

async function startCamera() {
  if (state.camera) return true;
  const stream = await requestUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 } }
  });
  if (!stream) return false;
  try {
    state.cameraVideo = await createVideo(stream);
    state.camera = stream;
    return true;
  } catch {
    stopStream(stream);
    return false;
  }
}

function stopCamera() {
  stopStream(state.camera);
  if (state.cameraVideo) state.cameraVideo.srcObject = null;
  state.camera = null;
  state.cameraVideo = null;
}

function syncFilterChips() {
  const enabled = $("useCamera").checked;
  document.querySelectorAll(".chip").forEach(chip => {
    chip.disabled = !enabled;
  });
}

async function onCameraToggle() {
  const checkbox = $("useCamera");
  if (checkbox.checked) {
    const started = await startCamera();
    if (!started) {
      checkbox.checked = false;
      setStatus("Camera unavailable. Check the camera permission for this page.");
    }
  } else {
    stopCamera();
  }
  syncFilterChips();
}

async function loadTracker() {
  if (tracker.ready) return;
  setStatus("Loading face tracking.");
  try {
    await tracker.load();
    setStatus(restingStatus());
  } catch {
    setStatus("Face tracking could not load. Filters will show without face effects.");
  }
}

function selectFilter(id) {
  state.filter = id;
  engine.setFilter(id);
  document.querySelectorAll(".chip").forEach(chip => {
    chip.setAttribute("aria-pressed", String(chip.dataset.filter === id));
  });
  const filter = FILTERS.find(item => item.id === id);
  if (filter && filter.needsFace) loadTracker();
}

function buildFilterChips() {
  FILTERS.forEach(filter => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = filter.label;
    chip.dataset.filter = filter.id;
    chip.setAttribute("aria-pressed", String(filter.id === state.filter));
    chip.addEventListener("click", () => selectFilter(filter.id));
    $("filters").appendChild(chip);
  });
}

function trackFace(video) {
  const now = performance.now();
  if (!tracker.ready || now - state.lastTrack < TRACK_INTERVAL_MS) return;
  state.lastTrack = now;
  tracker.track(video);
}

function cameraFrame() {
  const video = state.cameraVideo;
  if (!video || !video.videoWidth) return null;
  if (state.filter === "none") return video;
  trackFace(video);
  return engine.render(video, tracker.face);
}

function sourceSize(source) {
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  return { width: source.width, height: source.height };
}

function tracePath(x, y, size) {
  ctx.beginPath();
  if ($("shape").value === "circle") {
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  } else {
    ctx.roundRect(x, y, size, size, size * 0.18);
  }
}

function cameraPlacement() {
  const size = Math.round(canvas.height * Number($("size").value));
  const margin = Math.round(canvas.height * 0.04);
  const corner = $("corner").value;
  const x = corner.endsWith("right") ? canvas.width - size - margin : margin;
  const y = corner.startsWith("bottom") ? canvas.height - size - margin : margin;
  return { x, y, size };
}

function drawCamera(source) {
  const { width, height } = sourceSize(source);
  const { x, y, size } = cameraPlacement();
  const side = Math.min(width, height);
  const sx = (width - side) / 2;
  const sy = (height - side) / 2;

  ctx.save();
  tracePath(x, y, size);
  ctx.clip();
  ctx.translate(x + size, y);
  ctx.scale(-1, 1);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);
  ctx.restore();

  ctx.save();
  tracePath(x, y, size);
  ctx.lineWidth = Math.max(3, size * 0.02);
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.restore();
}

function paintIdleBackground() {
  ctx.fillStyle = "#0d0f14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#5b6272";
  ctx.font = `${Math.round(canvas.height * 0.04)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Your shared screen will appear here", canvas.width / 2, canvas.height / 2);
}

function drawFrame() {
  const screenVideo = state.screenVideo;
  if (!screenVideo) {
    paintIdleBackground();
  } else if (screenVideo.readyState >= 2) {
    ctx.drawImage(screenVideo, 0, 0, canvas.width, canvas.height);
  }

  const source = cameraFrame();
  if (source) drawCamera(source);
  if (state.recorder) updateTimer();
}

function idleLoop() {
  if (state.recorder || state.screenVideo) {
    state.idleRunning = false;
    return;
  }
  drawFrame();
  requestAnimationFrame(idleLoop);
}

function startIdleLoop() {
  if (state.idleRunning) return;
  state.idleRunning = true;
  requestAnimationFrame(idleLoop);
}

function buildAudioTrack() {
  const sources = [state.screen, state.mic].filter(
    stream => stream && stream.getAudioTracks().length > 0
  );
  if (sources.length === 0) return null;

  state.audioContext = new AudioContext();
  const destination = state.audioContext.createMediaStreamDestination();
  sources.forEach(stream => {
    state.audioContext.createMediaStreamSource(stream).connect(destination);
  });
  return destination.stream.getAudioTracks()[0];
}

function setControls(recording) {
  $("start").disabled = recording;
  $("pause").disabled = !recording;
  $("stop").disabled = !recording;
  ["useCamera", "useMic", "useSystemAudio"].forEach(id => {
    $(id).disabled = recording;
  });
}

function releaseResources() {
  stopStream(state.screen);
  stopStream(state.mic);
  if (state.screenVideo) state.screenVideo.srcObject = null;
  if (state.ticker) {
    state.ticker.postMessage({ type: "stop" });
    state.ticker.terminate();
  }
  if (state.audioContext) {
    state.audioContext.close();
  }
  state.screen = null;
  state.mic = null;
  state.screenVideo = null;
  state.ticker = null;
  state.audioContext = null;
}

function resetResult() {
  if (state.objectUrl) {
    URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = null;
  }
  $("playback").removeAttribute("src");
  $("result").hidden = true;
}

async function begin() {
  const wantCamera = $("useCamera").checked;
  const wantMic = $("useMic").checked;

  if (wantCamera) await startCamera();
  if (wantMic) {
    state.mic = await requestUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true }
    });
  }

  state.screenVideo = await createVideo(state.screen);
  canvas.width = state.screenVideo.videoWidth || 1920;
  canvas.height = state.screenVideo.videoHeight || 1080;

  const output = canvas.captureStream(FPS);
  const audioTrack = buildAudioTrack();
  if (audioTrack) output.addTrack(audioTrack);

  const options = { videoBitsPerSecond: 8000000 };
  const mimeType = pickMimeType();
  if (mimeType) options.mimeType = mimeType;

  state.chunks = [];
  state.recorder = new MediaRecorder(output, options);
  state.recorder.ondataavailable = event => {
    if (event.data.size > 0) state.chunks.push(event.data);
  };
  state.recorder.onstop = finish;
  state.screen.getVideoTracks()[0].addEventListener("ended", stop);

  state.startedAt = Date.now();
  state.pausedAt = 0;
  state.pausedTotal = 0;
  state.shownSecond = -1;

  state.ticker = new Worker("ticker.js");
  state.ticker.onmessage = drawFrame;
  state.ticker.postMessage({ type: "start", fps: FPS });
  drawFrame();

  state.recorder.start(1000);
  setControls(true);

  const missing = [];
  if (wantCamera && !state.camera) missing.push("camera");
  if (wantMic && !state.mic) missing.push("microphone");
  setStatus(missing.length ? `Recording without ${missing.join(" and ")}.` : "Recording.");
}

async function start() {
  resetResult();
  setStatus("Choose what to share.");

  try {
    state.screen = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: FPS },
      audio: $("useSystemAudio").checked
    });
  } catch {
    setStatus("Screen sharing was cancelled.");
    return;
  }

  try {
    await begin();
  } catch (error) {
    releaseResources();
    setControls(false);
    startIdleLoop();
    setStatus(`Could not start recording: ${error.message}`);
  }
}

function togglePause() {
  const recorder = state.recorder;
  if (!recorder) return;

  if (recorder.state === "recording") {
    recorder.pause();
    state.pausedAt = Date.now();
    $("pause").textContent = "Resume";
    setStatus("Paused.");
  } else if (recorder.state === "paused") {
    recorder.resume();
    state.pausedTotal += Date.now() - state.pausedAt;
    state.pausedAt = 0;
    $("pause").textContent = "Pause";
    setStatus("Recording.");
  }
}

function stop() {
  if (state.recorder && state.recorder.state !== "inactive") {
    state.recorder.stop();
  }
}

function finish() {
  const blob = new Blob(state.chunks, { type: state.recorder.mimeType || "video/webm" });
  state.recorder = null;
  state.chunks = [];

  releaseResources();
  setControls(false);
  $("pause").textContent = "Pause";
  startIdleLoop();

  state.objectUrl = URL.createObjectURL(blob);
  $("playback").src = state.objectUrl;

  const link = $("download");
  link.href = state.objectUrl;
  link.download = `recording-${timestamp()}.webm`;
  $("result").hidden = false;
  link.click();

  setStatus("Recording saved to your downloads folder.");
}

$("start").addEventListener("click", start);
$("pause").addEventListener("click", togglePause);
$("stop").addEventListener("click", stop);
$("useCamera").addEventListener("change", onCameraToggle);

window.addEventListener("beforeunload", event => {
  if (state.recorder) event.preventDefault();
});

buildFilterChips();
syncFilterChips();
startIdleLoop();
onCameraToggle();
