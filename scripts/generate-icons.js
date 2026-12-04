import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function createPng(width, height, getPixel) {
  const bytesPerPixel = 4;
  const scanlineLength = 1 + width * bytesPerPixel;
  const rawData = Buffer.alloc(scanlineLength * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * scanlineLength;
    rawData[rowOffset] = 0; // Filter type: None
    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * bytesPerPixel;
      const [r, g, b, a] = getPixel(x, y, width, height);
      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
      rawData[pxOffset + 3] = a;
    }
  }

  const compressedData = zlib.deflateSync(rawData, { level: 9 });

  function makeChunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcVal = zlib.crc32(Buffer.concat([typeBuf, data]));
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crcVal, 0);
    return Buffer.concat([length, typeBuf, data, crcBuf]);
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  const ihdrChunk = makeChunk('IHDR', ihdrData);
  const idatChunk = makeChunk('IDAT', compressedData);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

function drawIconPixel(x, y, w, h, maskable = false) {
  // Normalize coordinates to 0..1
  const u = x / (w - 1);
  const v = y / (h - 1);

  // Background deep cozy winter night gradient
  const bgGrad = v * 0.35;
  let r = Math.round(20 + bgGrad * 12);
  let g = Math.round(32 + bgGrad * 16);
  let b = Math.round(56 + bgGrad * 24);
  let a = 255;

  // If not maskable, round corners with soft antialiasing
  if (!maskable) {
    const cornerRadius = 0.22;
    const cx = u < 0.5 ? cornerRadius : 1 - cornerRadius;
    const cy = v < 0.5 ? cornerRadius : 1 - cornerRadius;
    const dx = Math.max(0, Math.abs(u - 0.5) - (0.5 - cornerRadius));
    const dy = Math.max(0, Math.abs(v - 0.5) - (0.5 - cornerRadius));
    const distCorner = Math.hypot(dx, dy);
    if (distCorner > cornerRadius) {
      return [0, 0, 0, 0];
    }
  }

  // Scale offset based on maskable mode (maskable needs central 80% safe zone)
  const scale = maskable ? 0.74 : 0.88;
  const nx = (u - 0.5) / scale + 0.5;
  const ny = (v - 0.5) / scale + 0.5;

  // Check if inside normalized area
  if (nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) {
    // 1. Cleared Snow Swath Arch (warm cobblestone vs fluffy white snow curve)
    const curveY = 0.62 + Math.sin(nx * Math.PI) * 0.12;
    if (ny > curveY) {
      // Crisp plowed snow ground
      const snowGrad = (ny - curveY) * 0.4;
      r = Math.round(230 + snowGrad * 20);
      g = Math.round(242 + snowGrad * 12);
      b = 255;
    }

    // 2. Yellow/Orange Plow Truck Body
    // Truck cab box: x: 0.32..0.68, y: 0.36..0.66
    if (nx >= 0.34 && nx <= 0.66 && ny >= 0.36 && ny <= 0.64) {
      r = 234; g = 106; b = 26; // Classic Orange
      // Cream roof cap
      if (ny <= 0.42) {
        r = 244; g = 236; b = 225;
      }
      // Glass Windshield
      if (nx >= 0.46 && nx <= 0.62 && ny >= 0.44 && ny <= 0.54) {
        r = 153; g = 194; b = 232;
      }
    }

    // 3. Heated / Steel Plow Blade (front right angled wedge)
    // Blade front bar: from (0.64, 0.44) to (0.76, 0.68)
    const bladeDist = distToSegment(nx, ny, 0.62, 0.44, 0.76, 0.66);
    if (bladeDist < 0.045) {
      r = 245; g = 184; b = 46; // Golden/Amber steel
    }

    // 4. Amber Beacon Light on Roof
    const beaconDist = Math.hypot(nx - 0.48, ny - 0.32);
    if (beaconDist < 0.038) {
      r = 255; g = 179; b = 44;
    }

    // 5. Headlight beam glow
    const headDist = Math.hypot(nx - 0.67, ny - 0.58);
    if (headDist < 0.04) {
      r = 255; g = 246; b = 214;
    }

    // 6. Wheels (dark charcoal)
    const w1 = Math.hypot(nx - 0.40, ny - 0.64);
    const w2 = Math.hypot(nx - 0.58, ny - 0.64);
    if (w1 < 0.065 || w2 < 0.065) {
      r = 29; g = 33; b = 41;
      if (w1 < 0.025 || w2 < 0.025) {
        r = 184; g = 196; b = 212; // Chrome hub
      }
    }

    // 7. Twinkling winter snow crystal / star
    const starDist = Math.hypot(nx - 0.22, ny - 0.24);
    if (starDist < 0.03) {
      r = 253; g = 224; b = 71;
    }
    const starDist2 = Math.hypot(nx - 0.80, ny - 0.22);
    if (starDist2 < 0.022) {
      r = 224; g = 242; b = 254;
    }
  }

  return [r, g, b, a];
}

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// 1. Generate PNG Icons
console.log('Generating pwa-192x192.png...');
const pwa192 = createPng(192, 192, (x, y, w, h) => drawIconPixel(x, y, w, h, false));
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), pwa192);

console.log('Generating pwa-512x512.png...');
const pwa512 = createPng(512, 512, (x, y, w, h) => drawIconPixel(x, y, w, h, false));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), pwa512);

console.log('Generating pwa-maskable-512x512.png...');
const pwaMaskable = createPng(512, 512, (x, y, w, h) => drawIconPixel(x, y, w, h, true));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), pwaMaskable);

console.log('Generating apple-touch-icon.png (180x180)...');
const appleIcon = createPng(180, 180, (x, y, w, h) => drawIconPixel(x, y, w, h, false));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), appleIcon);

// 2. Generate SVG Icon
const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="512" height="512" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#142036" />
      <stop offset="100%" stop-color="#1f2d48" />
    </linearGradient>
    <linearGradient id="snowGrad" x1="0" y1="320" x2="0" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#edf4ff" />
      <stop offset="100%" stop-color="#ffffff" />
    </linearGradient>
  </defs>

  <rect width="512" height="512" rx="112" fill="url(#bgGrad)" />

  <!-- Snowdrift Swath -->
  <path d="M0 360 Q256 310 512 370 L512 512 L0 512 Z" fill="url(#snowGrad)" />

  <!-- Stars & Snowflakes -->
  <circle cx="110" cy="120" r="10" fill="#fde047" />
  <circle cx="410" cy="110" r="7" fill="#e0f2fe" />
  <circle cx="80" cy="220" r="5" fill="#bae6fd" />
  <circle cx="440" cy="230" r="6" fill="#e0f2fe" />

  <!-- Truck Cab -->
  <rect x="180" y="190" width="160" height="135" rx="16" fill="#ea6a1a" />
  <rect x="175" y="180" width="170" height="24" rx="8" fill="#f4ece1" />

  <!-- Windshield -->
  <rect x="235" y="215" width="85" height="50" rx="8" fill="#99c2e8" />

  <!-- Roof Beacon Light -->
  <rect x="245" y="160" width="30" height="22" rx="6" fill="#ffb32c" />
  <circle cx="260" cy="171" r="14" fill="#f59e0b" opacity="0.3" />

  <!-- Headlight -->
  <circle cx="340" cy="290" r="14" fill="#fff6d6" />

  <!-- Curved Plow Blade -->
  <path d="M315 225 L395 335 L365 350 L295 240 Z" fill="#f5b82e" stroke="#fff8dc" stroke-width="4" stroke-linejoin="round" />

  <!-- Wheels -->
  <circle cx="210" cy="330" r="34" fill="#1d2129" />
  <circle cx="210" cy="330" r="14" fill="#b8c4d4" />
  <circle cx="300" cy="330" r="34" fill="#1d2129" />
  <circle cx="300" cy="330" r="14" fill="#b8c4d4" />
</svg>
`;
fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgContent);

// 3. Simple Favicon redirect/copy
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), appleIcon);

console.log('All PWA icons generated successfully in /public!');
