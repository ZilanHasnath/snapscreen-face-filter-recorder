const SMOOTHING = 0.65;
const MAX_MISSED_RESULTS = 6;

export class FaceTracker {
  constructor() {
    this.mesh = null;
    this.loading = null;
    this.ready = false;
    this.busy = false;
    this.missed = 0;
    this.face = null;
  }

  load() {
    if (!this.loading) {
      this.loading = this.create().catch(error => {
        this.loading = null;
        throw error;
      });
    }
    return this.loading;
  }

  async create() {
    if (typeof FaceMesh === "undefined") {
      throw new Error("Face model files are missing.");
    }
    const mesh = new FaceMesh({
      locateFile: file => new URL(`vendor/face_mesh/${file}`, location.href).href
    });
    mesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });
    mesh.onResults(results => this.receive(results));
    await mesh.initialize();
    this.mesh = mesh;
    this.ready = true;
  }

  receive(results) {
    const raw = results.multiFaceLandmarks && results.multiFaceLandmarks[0];
    if (!raw) {
      this.missed += 1;
      if (this.missed > MAX_MISSED_RESULTS) this.face = null;
      return;
    }
    this.missed = 0;
    this.face = this.smooth(raw);
  }

  smooth(raw) {
    const previous = this.face;
    if (!previous || previous.length !== raw.length) {
      return raw.map(point => ({ x: point.x, y: point.y }));
    }
    return raw.map((point, index) => ({
      x: previous[index].x + (point.x - previous[index].x) * SMOOTHING,
      y: previous[index].y + (point.y - previous[index].y) * SMOOTHING
    }));
  }

  async track(video) {
    if (!this.ready || this.busy) return;
    this.busy = true;
    try {
      await this.mesh.send({ image: video });
    } catch {
      this.face = null;
    } finally {
      this.busy = false;
    }
  }
}
