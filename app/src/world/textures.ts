import * as THREE from 'three';

export interface ProceduralPBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
}

export interface StreetTextureLibrary {
  brick: ProceduralPBRSet;
  concrete: ProceduralPBRSet;
  asphalt: ProceduralPBRSet;
  puddleMask: THREE.CanvasTexture;
  carScratch: ProceduralPBRSet;
  sidewalk: ProceduralPBRSet;
  signTextures: THREE.CanvasTexture[];
  dispose: () => void;
}

export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalFromHeight(heightData: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const out = img.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightData[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      out[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function createBrickPBR(): ProceduralPBRSet {
  const size = 512;
  const rand = createSeededRandom(101);
  const [albedoC, aCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  aCtx.fillStyle = '#332f2e';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e5e5e5';
  rCtx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  const mortar = 4;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const shade = 0.65 + rand() * 0.45;
      const red = Math.min(255, Math.round(126 * shade + (rand() - 0.5) * 20));
      const green = Math.min(255, Math.round(64 * shade + (rand() - 0.5) * 14));
      const blue = Math.min(255, Math.round(52 * shade + (rand() - 0.5) * 12));

      aCtx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      aCtx.fillRect(x + mortar * 0.5, y + mortar * 0.5, colW - mortar, rowH - mortar);

      // Subtle grime & wet streaks on brick
      const grime = rand() * 0.25;
      aCtx.fillStyle = `rgba(18, 22, 28, ${grime.toFixed(3)})`;
      aCtx.fillRect(x + mortar * 0.5, y + mortar * 0.5, colW - mortar, rowH - mortar);

      const roughVal = Math.round(150 + rand() * 65);
      rCtx.fillStyle = `rgb(${roughVal}, ${roughVal}, ${roughVal})`;
      rCtx.fillRect(x + mortar * 0.5, y + mortar * 0.5, colW - mortar, rowH - mortar);

      // Height field for normal map
      const bx0 = Math.max(0, Math.floor(x + mortar * 0.5));
      const bx1 = Math.min(size, Math.ceil(x + colW - mortar * 0.5));
      const by0 = Math.max(0, Math.floor(y + mortar * 0.5));
      const by1 = Math.min(size, Math.ceil(y + rowH - mortar * 0.5));
      const brickHeight = 0.72 + rand() * 0.24;

      for (let py = by0; py < by1; py++) {
        for (let px = bx0; px < bx1; px++) {
          const edge = Math.min(px - bx0, bx1 - 1 - px, py - by0, by1 - 1 - py);
          const bevel = Math.min(1, edge / 4);
          height[py * size + px] = brickHeight * bevel + (rand() - 0.5) * 0.08;
        }
      }
    }
  }

  // Add subtle horizontal rain streaking
  for (let i = 0; i < 45; i++) {
    const sx = rand() * size;
    const sw = 2 + rand() * 9;
    const grad = aCtx.createLinearGradient(sx, 0, sx, size);
    grad.addColorStop(0, 'rgba(10, 14, 20, 0.22)');
    grad.addColorStop(0.5, 'rgba(10, 14, 20, 0.06)');
    grad.addColorStop(1, 'rgba(10, 14, 20, 0.16)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(sx, 0, sw, size);

    const rGrad = rCtx.createLinearGradient(sx, 0, sx, size);
    rGrad.addColorStop(0, 'rgba(70, 70, 70, 0.35)');
    rGrad.addColorStop(1, 'rgba(120, 120, 120, 0.15)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(sx, 0, sw, size);
  }

  const normalC = buildNormalFromHeight(height, size, 4.5);

  return {
    map: configureTexture(albedoC, 2, 3, true),
    normalMap: configureTexture(normalC, 2, 3, false),
    roughnessMap: configureTexture(roughC, 2, 3, false),
  };
}

function createConcretePBR(): ProceduralPBRSet {
  const size = 512;
  const rand = createSeededRandom(202);
  const [albedoC, aCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  aCtx.fillStyle = '#474c54';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);

  // Panel seams
  const panelSize = size / 2;
  aCtx.strokeStyle = 'rgba(20, 22, 26, 0.55)';
  aCtx.lineWidth = 4;
  aCtx.strokeRect(2, 2, size - 4, size - 4);
  aCtx.beginPath();
  aCtx.moveTo(panelSize, 0);
  aCtx.lineTo(panelSize, size);
  aCtx.moveTo(0, panelSize);
  aCtx.lineTo(size, panelSize);
  aCtx.stroke();

  // Weathering blotches & micro grain
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 6 + rand() * 34;
    const v = 52 + Math.round(rand() * 44);
    aCtx.fillStyle = `rgba(${v}, ${v + 3}, ${v + 7}, ${(0.03 + rand() * 0.08).toFixed(3)})`;
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();

    const rv = 95 + Math.round(rand() * 130);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.14)`;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Fine aggregate speckles + height
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const seam =
        x % panelSize < 3 || y % panelSize < 3 || x % panelSize > panelSize - 2 || y % panelSize > panelSize - 2;
      height[y * size + x] = seam ? 0.15 : 0.65 + (rand() - 0.5) * 0.25;
    }
  }

  // Formwork tie holes
  const holes = [
    [64, 64],
    [192, 64],
    [64, 192],
    [192, 192],
    [320, 64],
    [448, 64],
    [320, 192],
    [448, 192],
    [64, 320],
    [192, 320],
    [64, 448],
    [192, 448],
    [320, 320],
    [448, 320],
    [320, 448],
    [448, 448],
  ];
  for (const [hx, hy] of holes) {
    aCtx.fillStyle = 'rgba(18, 20, 24, 0.72)';
    aCtx.beginPath();
    aCtx.arc(hx, hy, 4, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Wet rain drips
  for (let i = 0; i < 32; i++) {
    const sx = rand() * size;
    const sw = 3 + rand() * 14;
    const grad = rCtx.createLinearGradient(sx, 0, sx, size * 0.9);
    grad.addColorStop(0, 'rgba(35, 35, 35, 0.55)');
    grad.addColorStop(1, 'rgba(180, 180, 180, 0.0)');
    rCtx.fillStyle = grad;
    rCtx.fillRect(sx, 0, sw, size * 0.9);
  }

  const normalC = buildNormalFromHeight(height, size, 3.0);

  return {
    map: configureTexture(albedoC, 2, 2, true),
    normalMap: configureTexture(normalC, 2, 2, false),
    roughnessMap: configureTexture(roughC, 2, 2, false),
  };
}

function createSidewalkPBR(): ProceduralPBRSet {
  const size = 512;
  const rand = createSeededRandom(303);
  const [albedoC, aCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  aCtx.fillStyle = '#383d46';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a0a0a0';
  rCtx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const shade = 48 + Math.round(rand() * 24);
      aCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
      aCtx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);

      const rough = 70 + Math.round(rand() * 110);
      rCtx.fillStyle = `rgb(${rough}, ${rough}, ${rough})`;
      rCtx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const seam = x % step < 4 || y % step < 4;
      height[y * size + x] = seam ? 0.1 : 0.72 + (rand() - 0.5) * 0.12;
    }
  }

  const normalC = buildNormalFromHeight(height, size, 3.8);

  return {
    map: configureTexture(albedoC, 3, 28, true),
    normalMap: configureTexture(normalC, 3, 28, false),
    roughnessMap: configureTexture(roughC, 3, 28, false),
  };
}

function createAsphaltAndPuddles(): { asphalt: ProceduralPBRSet; puddleMask: THREE.CanvasTexture } {
  const size = 512;
  const rand = createSeededRandom(404);
  const [albedoC, aCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const [puddleC, pCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);

  aCtx.fillStyle = '#1b1f26';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#8c8c8c';
  rCtx.fillRect(0, 0, size, size);
  pCtx.fillStyle = '#202020';
  pCtx.fillRect(0, 0, size, size);

  // Asphalt micro aggregate
  for (let i = 0; i < 9000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 18 + Math.round(rand() * 34);
    aCtx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
    aCtx.fillRect(x, y, 2, 2);
  }

  // Organic wet puddles (white = mirror puddle, dark = damp asphalt)
  for (let i = 0; i < 28; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 38 + rand() * 92;
    const ry = 28 + rand() * 72;

    pCtx.save();
    pCtx.translate(cx, cy);
    pCtx.scale(1, ry / rx);
    const pGrad = pCtx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
    pGrad.addColorStop(0, 'rgba(245, 245, 245, 0.92)');
    pGrad.addColorStop(0.55, 'rgba(205, 205, 205, 0.68)');
    pGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pCtx.fillStyle = pGrad;
    pCtx.beginPath();
    pCtx.arc(0, 0, rx, 0, Math.PI * 2);
    pCtx.fill();
    pCtx.restore();

    rCtx.save();
    rCtx.translate(cx, cy);
    rCtx.scale(1, ry / rx);
    const rGrad = rCtx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    rGrad.addColorStop(0, 'rgba(14, 14, 14, 0.95)');
    rGrad.addColorStop(0.65, 'rgba(38, 38, 38, 0.65)');
    rGrad.addColorStop(1, 'rgba(120, 120, 120, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.arc(0, 0, rx, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();

    aCtx.save();
    aCtx.translate(cx, cy);
    aCtx.scale(1, ry / rx);
    const aGrad = aCtx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    aGrad.addColorStop(0, 'rgba(10, 13, 18, 0.55)');
    aGrad.addColorStop(1, 'rgba(10, 13, 18, 0)');
    aCtx.fillStyle = aGrad;
    aCtx.beginPath();
    aCtx.arc(0, 0, rx, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.restore();
  }

  for (let i = 0; i < size * size; i++) {
    height[i] = 0.5 + (rand() - 0.5) * 0.28;
  }

  const normalC = buildNormalFromHeight(height, size, 2.2);

  return {
    asphalt: {
      map: configureTexture(albedoC, 2, 12, true),
      normalMap: configureTexture(normalC, 2, 12, false),
      roughnessMap: configureTexture(roughC, 2, 12, false),
    },
    puddleMask: configureTexture(puddleC, 2, 12, false),
  };
}

function createCarScratchPBR(): ProceduralPBRSet {
  const size = 512;
  const rand = createSeededRandom(505);
  const [albedoC, aCtx] = makeCanvas(size);
  const [roughC, rCtx] = makeCanvas(size);
  const [bumpC, bCtx] = makeCanvas(size);
  const height = new Float32Array(size * size);
  height.fill(0.75);

  aCtx.fillStyle = '#d4dae3';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#2d2d2d'; // glossy clearcoat
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, size, size);

  // Subtle grime near bottom edges
  const grad = aCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.75, 'rgba(110,115,122,0.18)');
  grad.addColorStop(1, 'rgba(65,70,76,0.42)');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  // Metallic micro scratches + deeper scrapes
  for (let i = 0; i < 190; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const len = 18 + rand() * 115;
    const angle = (rand() - 0.5) * 0.48;
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    const deep = rand() > 0.78;
    const width = deep ? 1.8 : 0.75;

    aCtx.strokeStyle = deep ? 'rgba(245, 248, 255, 0.72)' : 'rgba(220, 226, 236, 0.28)';
    aCtx.lineWidth = width;
    aCtx.beginPath();
    aCtx.moveTo(x0, y0);
    aCtx.lineTo(x1, y1);
    aCtx.stroke();

    rCtx.strokeStyle = deep ? 'rgba(195, 195, 195, 0.85)' : 'rgba(115, 115, 115, 0.5)';
    rCtx.lineWidth = width * 1.4;
    rCtx.beginPath();
    rCtx.moveTo(x0, y0);
    rCtx.lineTo(x1, y1);
    rCtx.stroke();

    bCtx.strokeStyle = deep ? 'rgba(42, 42, 42, 0.9)' : 'rgba(120, 120, 120, 0.6)';
    bCtx.lineWidth = width;
    bCtx.beginPath();
    bCtx.moveTo(x0, y0);
    bCtx.lineTo(x1, y1);
    bCtx.stroke();

    // Carve into height map along line
    const steps = Math.max(4, Math.ceil(len));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = Math.round(x0 + (x1 - x0) * t);
      const py = Math.round(y0 + (y1 - y0) * t);
      if (px >= 0 && px < size && py >= 0 && py < size) {
        height[py * size + px] = deep ? 0.15 : 0.45;
      }
    }
  }

  // Water droplets on car hood/roof
  for (let i = 0; i < 85; i++) {
    const dx = rand() * size;
    const dy = rand() * size;
    const dr = 1.5 + rand() * 3.8;
    rCtx.fillStyle = 'rgba(10, 10, 10, 0.95)';
    rCtx.beginPath();
    rCtx.arc(dx, dy, dr, 0, Math.PI * 2);
    rCtx.fill();

    bCtx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    bCtx.beginPath();
    bCtx.arc(dx, dy, dr, 0, Math.PI * 2);
    bCtx.fill();
  }

  const normalC = buildNormalFromHeight(height, size, 3.2);

  return {
    map: configureTexture(albedoC, 1, 1, true),
    normalMap: configureTexture(normalC, 1, 1, false),
    roughnessMap: configureTexture(roughC, 1, 1, false),
    bumpMap: configureTexture(bumpC, 1, 1, false),
  };
}

function createSignTextures(): THREE.CanvasTexture[] {
  const configs = [
    { text: 'BROADWAY', sub: 'THEATER DISTRICT', bg: '#130c18', fg: '#ffd166', accent: '#ff8a5b' },
    { text: 'TIMES SQ', sub: '42ND ST · 24H', bg: '#091620', fg: '#5ce1e6', accent: '#ff5d8f' },
    { text: 'SUBWAY', sub: 'DOWNTOWN · A C E', bg: '#081812', fg: '#4ef0b8', accent: '#e8fff5' },
    { text: 'JAZZ', sub: 'BLUE NOTE · LIVE', bg: '#121024', fg: '#63d2ff', accent: '#b388ff' },
    { text: 'DINER', sub: 'OPEN ALL NIGHT', bg: '#1c1208', fg: '#ff8a5b', accent: '#ffd166' },
    { text: 'HOTEL', sub: 'MANHATTAN', bg: '#1b0d14', fg: '#ff5d8f', accent: '#ffb3c6' },
    { text: 'CINEMA', sub: '35MM MIDNIGHT', bg: '#140f26', fg: '#b388ff', accent: '#7ce8ff' },
    { text: 'EMPIRE', sub: '5TH AVENUE', bg: '#0e1726', fg: '#ffbe55', accent: '#63d2ff' },
  ];

  return configs.map((cfg) => {
    const [canvas, ctx] = makeCanvas(512);
    ctx.canvas.height = 256;
    ctx.fillStyle = cfg.bg;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = cfg.fg;
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 476, 220);

    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, 448, 192);

    ctx.fillStyle = cfg.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 88px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(cfg.text, 256, 114);

    ctx.fillStyle = cfg.accent;
    ctx.font = '600 32px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(cfg.sub, 256, 186);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  });
}

export function createStreetTextures(): StreetTextureLibrary {
  const brick = createBrickPBR();
  const concrete = createConcretePBR();
  const sidewalk = createSidewalkPBR();
  const { asphalt, puddleMask } = createAsphaltAndPuddles();
  const carScratch = createCarScratchPBR();
  const signTextures = createSignTextures();

  return {
    brick,
    concrete,
    asphalt,
    puddleMask,
    carScratch,
    sidewalk,
    signTextures,
    dispose: () => {
      const sets = [brick, concrete, sidewalk, asphalt, carScratch];
      for (const s of sets) {
        s.map.dispose();
        s.normalMap.dispose();
        s.roughnessMap.dispose();
        s.bumpMap?.dispose();
      }
      puddleMask.dispose();
      for (const t of signTextures) {
        t.dispose();
      }
    },
  };
}
