import * as THREE from 'three';

export interface ProceduralTextureSet {
  cobblestoneMap: THREE.CanvasTexture;
  cobblestoneBump: THREE.CanvasTexture;
  outerSnowMap: THREE.CanvasTexture;
  hazardStripeMap: THREE.CanvasTexture;
  timberWallMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  snowflakeSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Cobblestone village street albedo + bump
  const [cobbleCanvas, cCtx] = makeCanvas(512, 512);
  const [cobbleBumpCanvas, cbCtx] = makeCanvas(512, 512);

  cCtx.fillStyle = '#252c39';
  cCtx.fillRect(0, 0, 512, 512);
  cbCtx.fillStyle = '#181818';
  cbCtx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 12;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  // Deterministic pseudo-random for crisp repeatable tiles
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 2.5;
      const y = r * rowH + 2.5;
      const w = colW - 5;
      const h = rowH - 5;
      const shade = 74 + Math.floor(rand() * 34);
      const warm = Math.floor(rand() * 18);

      cCtx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.5)}, ${shade + 14})`;
      cCtx.beginPath();
      cCtx.roundRect(x, y, w, h, 5);
      cCtx.fill();

      // Crisp warm bevel highlight along top/left edges
      cCtx.strokeStyle = `rgba(220, 232, 248, 0.22)`;
      cCtx.lineWidth = 1.5;
      cCtx.stroke();

      const bumpVal = 165 + Math.floor(rand() * 85);
      cbCtx.fillStyle = `rgb(${bumpVal}, ${bumpVal}, ${bumpVal})`;
      cbCtx.beginPath();
      cbCtx.roundRect(x, y, w, h, 5);
      cbCtx.fill();
    }
  }

  const cobblestoneMap = new THREE.CanvasTexture(cobbleCanvas);
  cobblestoneMap.colorSpace = THREE.SRGBColorSpace;
  cobblestoneMap.wrapS = THREE.RepeatWrapping;
  cobblestoneMap.wrapT = THREE.RepeatWrapping;
  cobblestoneMap.repeat.set(9, 9);
  cobblestoneMap.anisotropy = maxAnisotropy;

  const cobblestoneBump = new THREE.CanvasTexture(cobbleBumpCanvas);
  cobblestoneBump.wrapS = THREE.RepeatWrapping;
  cobblestoneBump.wrapT = THREE.RepeatWrapping;
  cobblestoneBump.repeat.set(9, 9);
  cobblestoneBump.anisotropy = maxAnisotropy;

  // 2. Outer terrain snow texture (soft wind-swept drifts)
  const [snowCanvas, sCtx] = makeCanvas(512, 512);
  sCtx.fillStyle = '#dbe7f7';
  sCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rx = 18 + rand() * 48;
    const ry = 6 + rand() * 14;
    const grad = sCtx.createRadialGradient(x, y, 1, x, y, rx);
    grad.addColorStop(0, rand() > 0.45 ? 'rgba(248, 252, 255, 0.35)' : 'rgba(182, 204, 234, 0.25)');
    grad.addColorStop(1, 'rgba(220, 232, 248, 0)');
    sCtx.save();
    sCtx.translate(x, y);
    sCtx.scale(1, ry / rx);
    sCtx.fillStyle = grad;
    sCtx.beginPath();
    sCtx.arc(0, 0, rx, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.restore();
  }
  const outerSnowMap = new THREE.CanvasTexture(snowCanvas);
  outerSnowMap.colorSpace = THREE.SRGBColorSpace;
  outerSnowMap.wrapS = THREE.RepeatWrapping;
  outerSnowMap.wrapT = THREE.RepeatWrapping;
  outerSnowMap.repeat.set(16, 16);
  outerSnowMap.anisotropy = maxAnisotropy;

  // 3. Plow blade hazard chevron texture
  const [hazCanvas, hCtx] = makeCanvas(256, 128);
  hCtx.fillStyle = '#f59e0b';
  hCtx.fillRect(0, 0, 256, 128);
  hCtx.fillStyle = '#232834';
  for (let i = -2; i < 10; i++) {
    hCtx.beginPath();
    hCtx.moveTo(i * 44, 0);
    hCtx.lineTo(i * 44 + 22, 0);
    hCtx.lineTo(i * 44 - 18, 128);
    hCtx.lineTo(i * 44 - 40, 128);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardStripeMap = new THREE.CanvasTexture(hazCanvas);
  hazardStripeMap.colorSpace = THREE.SRGBColorSpace;
  hazardStripeMap.wrapS = THREE.RepeatWrapping;
  hazardStripeMap.wrapT = THREE.ClampToEdgeWrapping;
  hazardStripeMap.anisotropy = maxAnisotropy;

  // 4. Cottage timber/plaster wall texture
  const [wallCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#efe3cf';
  wCtx.fillRect(0, 0, 256, 256);
  wCtx.fillStyle = '#6e472b';
  // Timber beams frame
  wCtx.fillRect(0, 0, 256, 20);
  wCtx.fillRect(0, 236, 256, 20);
  wCtx.fillRect(0, 0, 20, 256);
  wCtx.fillRect(236, 0, 20, 256);
  wCtx.fillRect(120, 0, 16, 256);
  wCtx.fillRect(0, 122, 256, 14);
  const timberWallMap = new THREE.CanvasTexture(wallCanvas);
  timberWallMap.colorSpace = THREE.SRGBColorSpace;
  timberWallMap.anisotropy = maxAnisotropy;

  // 5. Soft radial contact shadow
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(12, 22, 42, 0.55)');
  shGrad.addColorStop(0.6, 'rgba(12, 22, 42, 0.22)');
  shGrad.addColorStop(1, 'rgba(12, 22, 42, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shCanvas);

  // 6. Soft falling snowflake sprite
  const [flCanvas, flCtx] = makeCanvas(64, 64);
  const flGrad = flCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  flGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  flGrad.addColorStop(0.45, 'rgba(232, 244, 255, 0.78)');
  flGrad.addColorStop(1, 'rgba(220, 238, 255, 0)');
  flCtx.fillStyle = flGrad;
  flCtx.fillRect(0, 0, 64, 64);
  const snowflakeSprite = new THREE.CanvasTexture(flCanvas);
  snowflakeSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    cobblestoneMap,
    cobblestoneBump,
    outerSnowMap,
    hazardStripeMap,
    timberWallMap,
    contactShadowMap,
    snowflakeSprite,
    dispose: () => {
      cobblestoneMap.dispose();
      cobblestoneBump.dispose();
      outerSnowMap.dispose();
      hazardStripeMap.dispose();
      timberWallMap.dispose();
      contactShadowMap.dispose();
      snowflakeSprite.dispose();
    },
  };
}
