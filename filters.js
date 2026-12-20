export const FILTERS = [
  { id: "none", label: "No filter", needsFace: false },
  { id: "balaclava", label: "Balaclava", needsFace: true },
  { id: "glow", label: "Glowing eyes", needsFace: true },
  { id: "glitch", label: "Glitch X eyes", needsFace: true },
  { id: "xeyes", label: "X eyes", needsFace: true },
  { id: "glitchx", label: "Glitch X only", needsFace: true },
  { id: "aliens", label: "Alien stickers", needsFace: true }
];

const RIGHT_EYE = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const LEFT_EYE = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109
];
const STICKERS = [
  { index: 151, scale: 1.05 },
  { index: 116, scale: 0.9 },
  { index: 345, scale: 0.9 },
  { index: 214, scale: 0.8 },
  { index: 434, scale: 0.8 },
  { index: 200, scale: 0.85 }
];

function polygon(ctx, points) {
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
}

function centroid(points) {
  const sum = points.reduce(
    (total, point) => ({ x: total.x + point.x, y: total.y + point.y }),
    { x: 0, y: 0 }
  );
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function stretch(points, center, angle, scaleX, scaleUp, scaleDown) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map(point => {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    const localX = (dx * cos + dy * sin) * scaleX;
    const rawY = -dx * sin + dy * cos;
    const localY = rawY * (rawY < 0 ? scaleUp : scaleDown);
    return {
      x: center.x + localX * cos - localY * sin,
      y: center.y + localX * sin + localY * cos
    };
  });
}

function measure(face, width, height) {
  const at = index => ({ x: face[index].x * width, y: face[index].y * height });
  const ring = indices => indices.map(at);
  const eyeCenter = (irisIndex, outline) =>
    face.length > irisIndex ? at(irisIndex) : centroid(ring(outline));
  const outerRight = at(33);
  const outerLeft = at(263);

  return {
    at,
    ring,
    rightEye: eyeCenter(468, RIGHT_EYE),
    leftEye: eyeCenter(473, LEFT_EYE),
    eyeDistance: Math.hypot(outerLeft.x - outerRight.x, outerLeft.y - outerRight.y),
    angle: Math.atan2(outerLeft.y - outerRight.y, outerLeft.x - outerRight.x)
  };
}

export class FilterEngine {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.layer = document.createElement("canvas");
    this.layerCtx = this.layer.getContext("2d");
    this.id = "none";
    this.knit = null;
    this.scan = null;
  }

  setFilter(id) {
    this.id = id;
  }

  render(video, face) {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.layer.width = width;
      this.layer.height = height;
    }

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.filter = "none";
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";

    const metrics = face ? measure(face, width, height) : null;

    switch (this.id) {
      case "balaclava":
        this.balaclava(video, metrics);
        break;
      case "glow":
        this.glow(video, metrics);
        break;
      case "glitch":
        this.glitch(video, metrics);
        break;
      case "aliens":
        this.aliens(video, metrics);
        break;
      case "xeyes":
        this.xEyes(video, metrics);
        break;
      case "glitchx":
        this.glitchX(video, metrics);
        break;
      default:
        this.drawBase(video, "none");
    }
    return this.canvas;
  }

  drawBase(video, filter) {
    this.ctx.filter = filter;
    this.ctx.drawImage(video, 0, 0, this.canvas.width, this.canvas.height);
    this.ctx.filter = "none";
  }

  knitPattern(eyeDistance) {
    if (!this.knit) {
      const tile = document.createElement("canvas");
      tile.width = 10;
      tile.height = 10;
      const t = tile.getContext("2d");
      t.fillStyle = "#121315";
      t.fillRect(0, 0, 10, 10);
      t.lineCap = "round";
      t.lineJoin = "round";
      t.lineWidth = 1.6;
      t.strokeStyle = "#2b2d32";
      t.beginPath();
      t.moveTo(0.5, 1);
      t.lineTo(5, 7);
      t.lineTo(9.5, 1);
      t.stroke();
      t.strokeStyle = "#08090a";
      t.beginPath();
      t.moveTo(0.5, 4);
      t.lineTo(5, 10);
      t.lineTo(9.5, 4);
      t.stroke();
      this.knit = this.layerCtx.createPattern(tile, "repeat");
    }
    const scale = Math.min(2.2, Math.max(0.7, eyeDistance / 110));
    this.knit.setTransform(new DOMMatrix().scale(scale));
    return this.knit;
  }

  balaclava(video, m) {
    this.drawBase(video, "none");
    if (!m) return;

    const layer = this.layerCtx;
    const oval = m.ring(FACE_OVAL);
    const center = centroid(oval);

    layer.setTransform(1, 0, 0, 1, 0, 0);
    layer.globalCompositeOperation = "source-over";
    layer.clearRect(0, 0, this.layer.width, this.layer.height);
    layer.fillStyle = this.knitPattern(m.eyeDistance);
    polygon(layer, stretch(oval, center, m.angle, 1.14, 1.5, 1.2));
    layer.fill();

    layer.globalCompositeOperation = "destination-out";
    layer.fillStyle = "#000";
    [RIGHT_EYE, LEFT_EYE].forEach(outline => {
      const points = m.ring(outline);
      polygon(layer, stretch(points, centroid(points), m.angle, 1.65, 2.2, 2.2));
      layer.fill();
    });
    const lips = m.ring(LIPS);
    polygon(layer, stretch(lips, centroid(lips), m.angle, 1.3, 1.4, 1.4));
    layer.fill();
    layer.globalCompositeOperation = "source-over";

    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = m.eyeDistance * 0.08;
    ctx.drawImage(this.layer, 0, 0);
    ctx.restore();
  }

  scanlines() {
    if (!this.scan) {
      const tile = document.createElement("canvas");
      tile.width = 6;
      tile.height = 6;
      const t = tile.getContext("2d");
      t.fillStyle = "rgba(0, 0, 0, 0.2)";
      t.fillRect(0, 0, 6, 2);
      this.scan = this.ctx.createPattern(tile, "repeat");
    }
    this.ctx.fillStyle = this.scan;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  glow(video, m) {
    const ctx = this.ctx;
    this.drawBase(video, "grayscale(0.9) contrast(1.15) brightness(0.9)");

    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "#8fd3d6";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.globalCompositeOperation = "source-over";
    this.scanlines();

    if (!m) return;
    ctx.globalCompositeOperation = "lighter";
    this.glowEye(m.rightEye, m);
    this.glowEye(m.leftEye, m);
    ctx.globalCompositeOperation = "source-over";
  }

  glowEye(eye, m) {
    const ctx = this.ctx;
    const radius = m.eyeDistance * 0.5;
    const gradient = ctx.createRadialGradient(eye.x, eye.y, 0, eye.x, eye.y, radius);
    gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
    gradient.addColorStop(0.22, "rgba(170, 255, 245, 0.95)");
    gradient.addColorStop(0.55, "rgba(0, 210, 225, 0.4)");
    gradient.addColorStop(1, "rgba(0, 190, 210, 0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(eye.x, eye.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(eye.x, eye.y);
    ctx.rotate(m.angle);
    ctx.strokeStyle = "rgba(200, 255, 252, 0.9)";
    ctx.lineWidth = Math.max(1.5, m.eyeDistance * 0.014);
    ctx.shadowColor = "rgba(0, 240, 255, 1)";
    ctx.shadowBlur = m.eyeDistance * 0.1;
    [-1, 1].forEach(direction => {
      const reach = m.eyeDistance * (0.55 + Math.random() * 0.25);
      const steps = 7;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let step = 1; step <= steps; step += 1) {
        ctx.lineTo(
          direction * reach * (step / steps),
          (Math.random() - 0.5) * m.eyeDistance * 0.12
        );
      }
      ctx.stroke();
    });
    ctx.restore();
  }

  glitch(video, m) {
    this.drawBase(video, "grayscale(1) contrast(1.4) brightness(1.08)");
    this.glitchSlices();
    if (m) this.crossedEyes(m);
  }

  glitchSlices() {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    if (Math.random() > 0.6) return;

    this.layerCtx.drawImage(this.canvas, 0, 0);
    const slices = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < slices; i += 1) {
      const sliceHeight = Math.max(2, Math.round(height * (0.01 + Math.random() * 0.04)));
      const y = Math.floor(Math.random() * (height - sliceHeight));
      const shift = Math.round((Math.random() - 0.5) * width * 0.08);
      ctx.drawImage(this.layer, 0, y, width, sliceHeight, shift, y, width, sliceHeight);
    }

    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(
        Math.random() * width * 0.5,
        Math.random() * height,
        width * (0.1 + Math.random() * 0.4),
        1
      );
    }
  }

  crossedEyes(m) {
    const ctx = this.ctx;
    const centerX = (m.rightEye.x + m.leftEye.x) / 2;
    const centerY = (m.rightEye.y + m.leftEye.y) / 2;
    const barWidth = m.eyeDistance * 2.1;
    const barHeight = m.eyeDistance * 0.62;
    const fringe = Math.max(2, m.eyeDistance * 0.03);

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(m.angle);
    ctx.fillStyle = "rgba(255, 225, 40, 0.9)";
    ctx.fillRect(-barWidth / 2 - fringe, -barHeight / 2, barWidth, barHeight);
    ctx.fillStyle = "rgba(40, 110, 255, 0.9)";
    ctx.fillRect(-barWidth / 2 + fringe, -barHeight / 2, barWidth, barHeight);
    ctx.fillStyle = "#000";
    ctx.fillRect(-barWidth / 2, -barHeight / 2, barWidth, barHeight);
    ctx.restore();

    const reach = m.eyeDistance * 0.17;
    [m.rightEye, m.leftEye].forEach(eye => {
      ctx.save();
      ctx.translate(eye.x, eye.y);
      ctx.rotate(m.angle);
      ctx.strokeStyle = "#fffbe6";
      ctx.lineWidth = Math.max(3, m.eyeDistance * 0.05);
      ctx.lineCap = "round";
      ctx.shadowColor = "rgba(255, 230, 90, 0.95)";
      ctx.shadowBlur = m.eyeDistance * 0.06;
      ctx.beginPath();
      ctx.moveTo(-reach, -reach);
      ctx.lineTo(reach, reach);
      ctx.moveTo(reach, -reach);
      ctx.lineTo(-reach, reach);
      ctx.stroke();
      ctx.restore();
    });
  }

  xEyes(video, m) {
    this.drawBase(video, "none");
    if (!m) return;

    const ctx = this.ctx;
    const reach = m.eyeDistance * 0.2;
    const weight = Math.max(4, m.eyeDistance * 0.07);

    [m.rightEye, m.leftEye].forEach(eye => {
      ctx.save();
      ctx.translate(eye.x, eye.y);
      ctx.rotate(m.angle);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-reach, -reach);
      ctx.lineTo(reach, reach);
      ctx.moveTo(reach, -reach);
      ctx.lineTo(-reach, reach);
      ctx.lineWidth = weight * 1.9;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
      ctx.stroke();
      ctx.lineWidth = weight;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      ctx.restore();
    });
  }

  glitchX(video, m) {
    this.drawBase(video, "grayscale(1) contrast(1.4) brightness(1.08)");
    this.glitchSlices();
    if (!m) return;

    const ctx = this.ctx;
    const reach = m.eyeDistance * 0.2;
    const weight = Math.max(4, m.eyeDistance * 0.07);
    const split = Math.max(2, m.eyeDistance * 0.035);
    const jitter = Math.random() < 0.25 ? (Math.random() - 0.5) * m.eyeDistance * 0.12 : 0;
    const layers = [
      { color: "rgba(255, 225, 40, 0.9)", dx: -split + jitter },
      { color: "rgba(40, 110, 255, 0.9)", dx: split + jitter },
      { color: "#fffbe6", dx: 0 }
    ];

    [m.rightEye, m.leftEye].forEach(eye => {
      layers.forEach(layer => {
        ctx.save();
        ctx.translate(eye.x, eye.y);
        ctx.rotate(m.angle);
        ctx.translate(layer.dx, 0);
        ctx.lineCap = "round";
        ctx.lineWidth = weight;
        ctx.strokeStyle = layer.color;
        ctx.beginPath();
        ctx.moveTo(-reach, -reach);
        ctx.lineTo(reach, reach);
        ctx.moveTo(reach, -reach);
        ctx.lineTo(-reach, reach);
        ctx.stroke();
        ctx.restore();
      });
    });
  }

  aliens(video, m) {
    this.drawBase(video, "none");
    if (!m) return;
    STICKERS.forEach(({ index, scale }) => {
      const point = m.at(index);
      this.drawAlien(point.x, point.y, m.eyeDistance * 0.4 * scale, m.angle);
    });
  }

  drawAlien(x, y, size, angle) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.beginPath();
    ctx.moveTo(0, -0.5 * size);
    ctx.bezierCurveTo(0.52 * size, -0.5 * size, 0.44 * size, 0.1 * size, 0.16 * size, 0.42 * size);
    ctx.quadraticCurveTo(0, 0.56 * size, -0.16 * size, 0.42 * size);
    ctx.bezierCurveTo(-0.44 * size, 0.1 * size, -0.52 * size, -0.5 * size, 0, -0.5 * size);
    ctx.closePath();
    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = size * 0.1;
    ctx.fillStyle = "#faf7f2";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = size * 0.07;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1b1a1a";
    ctx.stroke();

    [-1, 1].forEach(side => {
      ctx.save();
      ctx.translate(side * 0.2 * size, -0.02 * size);
      ctx.rotate(-side * 0.5);
      ctx.fillStyle = "#0d0d0e";
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.17 * size, 0.1 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(-0.05 * size, -0.03 * size, 0.04 * size, 0.025 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    ctx.restore();
  }
}
