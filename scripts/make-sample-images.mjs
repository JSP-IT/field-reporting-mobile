// Draws the example photos of the demo data (simple illustrations made by this script, no third-party images) and
// writes them as JPEG into src/demo/sampleImages.ts. Run after changing a drawing: node scripts/make-sample-images.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';

const W = 800;
const H = 600;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function canvas() {
  const data = Buffer.alloc(W * H * 4, 255);
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const set = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (Math.floor(y) * W + Math.floor(x)) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  };
  const c = {
    data,
    rand,
    rect(x, y, w, h, color) {
      for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) set(i, j, color);
    },
    gradient(x, y, w, h, top, bottom, noise = 0) {
      for (let j = y; j < y + h; j++) {
        const t = (j - y) / h;
        for (let i = x; i < x + w; i++) {
          const n = noise ? (rand() - 0.5) * noise : 0;
          set(i, j, top.map((v, k) => Math.max(0, Math.min(255, v + (bottom[k] - v) * t + n))));
        }
      }
    },
    circle(cx, cy, r, color) {
      for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) set(i, j, color);
    },
    ring(cx, cy, r, width, color) {
      for (let j = cy - r; j <= cy + r; j++)
        for (let i = cx - r; i <= cx + r; i++) {
          const d = Math.sqrt((i - cx) ** 2 + (j - cy) ** 2);
          if (d <= r && d >= r - width) set(i, j, color);
        }
    },
    line(x1, y1, x2, y2, width, color) {
      const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1));
      for (let s = 0; s <= steps; s++) {
        const x = x1 + ((x2 - x1) * s) / steps;
        const y = y1 + ((y2 - y1) * s) / steps;
        c.circle(Math.round(x), Math.round(y), width / 2, color);
      }
    },
    polygon(points, color) {
      const ys = points.map(p => p[1]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
        const xs = [];
        for (let k = 0; k < points.length; k++) {
          const [x1, y1] = points[k];
          const [x2, y2] = points[(k + 1) % points.length];
          if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k]); x <= xs[k + 1]; x++) set(x, y, color);
      }
    },
  };
  return c;
}

function wallCrack() {
  const c = canvas();
  c.gradient(0, 0, W, H, [178, 176, 170], [150, 148, 142], 18);
  // Formwork joints.
  for (let y = 150; y < H; y += 150) c.rect(0, y, W, 3, [128, 126, 120]);
  // The crack.
  let x = 330;
  let y = 40;
  while (y < 560) {
    const nx = x + (c.rand() - 0.45) * 40;
    const ny = y + 18 + c.rand() * 14;
    c.line(x, y, nx, ny, 5 - (y / 560) * 2, [52, 50, 48]);
    x = nx;
    y = ny;
  }
  // Measuring tape.
  c.rect(420, 250, 330, 46, [242, 196, 32]);
  for (let i = 0; i <= 32; i++) c.rect(424 + i * 10, 250, 2, i % 5 === 0 ? 24 : 12, [30, 30, 30]);
  return c;
}

function extinguisher() {
  const c = canvas();
  c.gradient(0, 0, W, H, [226, 228, 224], [204, 206, 200], 8);
  c.rect(0, 470, W, 130, [120, 112, 104]);
  // Sign.
  c.rect(330, 40, 140, 100, [0, 132, 80]);
  c.rect(380, 60, 40, 60, [255, 255, 255]);
  // Bracket and cylinder.
  c.rect(372, 190, 56, 14, [60, 60, 60]);
  c.rect(340, 200, 120, 260, [200, 28, 32]);
  c.circle(400, 200, 60, [200, 28, 32]);
  c.rect(370, 120, 60, 40, [40, 40, 40]);
  c.rect(345, 270, 110, 80, [245, 245, 245]);
  for (let i = 0; i < 4; i++) c.rect(355, 285 + i * 15, 90 - i * 12, 6, [90, 90, 90]);
  c.line(430, 140, 500, 200, 12, [30, 30, 30]);
  c.line(500, 200, 500, 380, 12, [30, 30, 30]);
  // Inspection tag.
  c.rect(470, 380, 40, 60, [255, 236, 120]);
  return c;
}

function roofDrain() {
  const c = canvas();
  c.gradient(0, 0, W, H, [92, 96, 100], [70, 74, 78], 22);
  c.circle(400, 300, 150, [52, 54, 56]);
  c.ring(400, 300, 150, 14, [150, 150, 146]);
  for (let i = -120; i <= 120; i += 30) c.rect(400 + i - 4, 170, 8, 260, [140, 140, 136]);
  // Leaves blocking the drain.
  const leaves = [
    [330, 250, [150, 96, 40]],
    [450, 330, [120, 140, 50]],
    [390, 360, [170, 110, 30]],
    [470, 240, [130, 80, 30]],
    [350, 340, [110, 130, 45]],
  ];
  for (const [x, y, col] of leaves) c.polygon([[x - 40, y], [x, y - 22], [x + 40, y], [x, y + 22]], col);
  return c;
}

function electricalPanel() {
  const c = canvas();
  c.gradient(0, 0, W, H, [214, 216, 218], [190, 192, 194], 6);
  c.rect(170, 50, 460, 500, [150, 154, 158]);
  c.rect(190, 70, 420, 460, [60, 64, 70]);
  for (let row = 0; row < 4; row++) {
    c.rect(210, 100 + row * 105, 380, 12, [170, 170, 170]);
    for (let k = 0; k < 9; k++) {
      const on = (row * 9 + k) % 7 !== 3;
      c.rect(215 + k * 41, 120 + row * 105, 34, 60, [235, 235, 232]);
      c.rect(226 + k * 41, on ? 128 + row * 105 : 152 + row * 105, 12, 18, on ? [40, 40, 40] : [210, 40, 40]);
    }
  }
  // Warning triangle.
  c.polygon([[400, 0 + 8], [448, 44], [352, 44]], [250, 204, 30]);
  c.rect(397, 18, 6, 16, [20, 20, 20]);
  return c;
}

function pressureGauge() {
  const c = canvas();
  c.gradient(0, 0, W, H, [205, 210, 214], [170, 176, 180], 10);
  c.rect(0, 380, W, 70, [120, 124, 128]);
  c.rect(370, 330, 60, 120, [150, 120, 60]);
  c.circle(400, 230, 170, [40, 40, 44]);
  c.circle(400, 230, 155, [248, 248, 244]);
  for (let a = 0; a <= 10; a++) {
    const ang = Math.PI * (0.75 + (a / 10) * 1.5);
    c.line(400 + Math.cos(ang) * 125, 230 + Math.sin(ang) * 125, 400 + Math.cos(ang) * 148, 230 + Math.sin(ang) * 148, 5, [30, 30, 30]);
  }
  // Red sector near the end of the scale.
  for (let a = 0; a <= 20; a++) {
    const ang = Math.PI * (0.75 + 1.2 + (a / 20) * 0.3);
    c.circle(Math.round(400 + Math.cos(ang) * 140), Math.round(230 + Math.sin(ang) * 140), 5, [200, 40, 40]);
  }
  const needle = Math.PI * (0.75 + 0.42 * 1.5);
  c.line(400, 230, 400 + Math.cos(needle) * 120, 230 + Math.sin(needle) * 120, 7, [180, 20, 20]);
  c.circle(400, 230, 14, [30, 30, 30]);
  return c;
}

function exitSign() {
  const c = canvas();
  c.gradient(0, 0, W, H, [222, 220, 212], [196, 194, 186], 8);
  c.rect(0, 520, W, 80, [128, 118, 106]);
  // Door with frame, handle and push bar.
  c.rect(250, 190, 300, 340, [92, 96, 102]);
  c.rect(266, 206, 268, 324, [176, 182, 188]);
  c.rect(290, 360, 220, 18, [60, 62, 66]);
  c.rect(500, 330, 14, 70, [60, 62, 66]);
  c.rect(300, 230, 200, 100, [206, 222, 232]);
  // Lit exit sign above the door: green panel, running figure and arrow.
  c.rect(300, 60, 200, 100, [0, 150, 70]);
  c.rect(310, 70, 180, 80, [0, 170, 82]);
  c.circle(360, 86, 9, [255, 255, 255]);
  c.line(360, 96, 352, 122, 8, [255, 255, 255]);
  c.line(352, 122, 368, 142, 7, [255, 255, 255]);
  c.line(352, 122, 336, 140, 7, [255, 255, 255]);
  c.line(356, 104, 376, 114, 6, [255, 255, 255]);
  c.line(356, 104, 338, 110, 6, [255, 255, 255]);
  c.rect(398, 104, 60, 12, [255, 255, 255]);
  c.polygon([[458, 94], [480, 110], [458, 126]], [255, 255, 255]);
  // Light falling on the wall below the sign.
  for (let j = 160; j < 190; j++) c.rect(300 - (j - 160), j, 200 + 2 * (j - 160), 1, [234, 240, 226]);
  return c;
}

function facade() {
  const c = canvas();
  c.gradient(0, 0, W, 470, [150, 190, 226], [206, 226, 240], 4);
  c.rect(0, 470, W, 130, [110, 120, 96]);
  // Brick-coloured block of flats with a flat roof edge.
  c.gradient(80, 90, 640, 400, [176, 98, 72], [150, 82, 60], 14);
  c.rect(70, 80, 660, 16, [70, 72, 76]);
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 5; k++) {
      const x = 120 + k * 120;
      const y = 130 + row * 115;
      c.rect(x, y, 80, 70, [236, 236, 232]);
      c.rect(x + 6, y + 6, 68, 58, [120, 150, 176]);
      c.rect(x + 38, y + 6, 4, 58, [236, 236, 232]);
    }
  }
  // Downpipe and a gutter with a dark stain where it overflows.
  c.rect(706, 96, 12, 380, [90, 92, 96]);
  c.rect(80, 96, 640, 8, [100, 102, 106]);
  c.gradient(564, 104, 32, 130, [98, 60, 48], [150, 82, 60], 6);
  return c;
}

const images = {
  wallCrack: wallCrack(),
  extinguisher: extinguisher(),
  roofDrain: roofDrain(),
  electricalPanel: electricalPanel(),
  pressureGauge: pressureGauge(),
  exitSign: exitSign(),
  facade: facade(),
};

let out =
  '// Generated by scripts/make-sample-images.mjs: simple illustrations drawn by the script, used by the example data.\n' +
  '// Do not edit by hand.\n/* eslint-disable max-len */\n\nexport const SAMPLE_IMAGES = {\n';
for (const [name, c] of Object.entries(images)) {
  const encoded = jpeg.encode({ data: c.data, width: W, height: H }, 72);
  out += `  ${name}:\n    '${encoded.data.toString('base64')}',\n`;
  console.log(`${name}: ${encoded.data.length} bytes`);
}
out += '} as const;\n\nexport type SampleImage = keyof typeof SAMPLE_IMAGES;\n';
writeFileSync(join(root, 'src', 'demo', 'sampleImages.ts'), out);
