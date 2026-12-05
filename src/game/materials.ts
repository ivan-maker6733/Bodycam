import * as THREE from 'three';
import { PatchInsignia, UniformPreset, WeaponCamo } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureColorTexture(tex: THREE.CanvasTexture, maxAniso: number, repeatX = 1, repeatY = 1) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(tex: THREE.CanvasTexture, maxAniso: number, repeatX = 1, repeatY = 1) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a tangent-space RGB Normal Map for realistic micro-relief.
 */
function buildNormalCanvasFromHeight(srcCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export interface ProceduralMaterialLibrary {
  floorMat: THREE.MeshPhysicalMaterial;
  wallMat: THREE.MeshPhysicalMaterial;
  coverMat: THREE.MeshPhysicalMaterial;
  crateMat: THREE.MeshStandardMaterial;
  metalGirderMat: THREE.MeshPhysicalMaterial;
  corrugatedMetalMat: THREE.MeshPhysicalMaterial;
  hazardStripeMat: THREE.MeshStandardMaterial;
  brokenGlassMat: THREE.MeshPhysicalMaterial;
  rubbleConcreteMat: THREE.MeshStandardMaterial;
  rustBarrelMat: THREE.MeshStandardMaterial;
  woodPalletMat: THREE.MeshStandardMaterial;
  weaponMetalMat: THREE.MeshPhysicalMaterial;
  weaponPolymerMat: THREE.MeshStandardMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  dustSpriteTex: THREE.CanvasTexture;
  smokeSpriteTex: THREE.CanvasTexture;
  bloodSpriteTex: THREE.CanvasTexture;
  bloodDecalMat: THREE.MeshBasicMaterial;
  bulletHoleMat: THREE.MeshBasicMaterial;
  lensDirtTex: THREE.CanvasTexture;
  getUniformMaterial: (preset: UniformPreset) => THREE.MeshStandardMaterial;
  getWeaponCamoMaterial: (camo: WeaponCamo, metalness?: number, roughness?: number) => THREE.MeshPhysicalMaterial;
  getPatchTexture: (patch: PatchInsignia) => THREE.CanvasTexture;
  dispose: () => void;
}

export function createMaterialLibrary(renderer: THREE.WebGLRenderer): ProceduralMaterialLibrary {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Concrete Floor Albedo + Height + Roughness (damp puddles + hairline stress cracks) + Tangent Normal Map
  const [floorColCanvas, fCtx] = makeCanvas(512, 512);
  const [floorRoughCanvas, rCtx] = makeCanvas(512, 512);
  fCtx.fillStyle = '#24272c';
  fCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 20 + Math.floor(Math.random() * 38);
    fCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    fCtx.fillRect(x, y, 2 + Math.random() * 3.5, 2 + Math.random() * 3.5);

    const rv = 172 + Math.floor(Math.random() * 72);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, 3, 3);
  }

  // Hairline concrete cracks
  fCtx.strokeStyle = 'rgba(8,10,12,0.82)';
  fCtx.lineWidth = 1.4;
  for (let c = 0; c < 18; c++) {
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    fCtx.beginPath();
    fCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += (Math.random() - 0.5) * 44;
      fCtx.lineTo(cx, cy);
    }
    fCtx.stroke();
  }

  // Expansion joint grid lines
  fCtx.strokeStyle = 'rgba(8,10,12,0.78)';
  fCtx.lineWidth = 3;
  rCtx.strokeStyle = '#ffffff';
  rCtx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    fCtx.beginPath();
    fCtx.moveTo(g, 0);
    fCtx.lineTo(g, 512);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(0, g);
    fCtx.lineTo(512, g);
    fCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(g, 0);
    rCtx.lineTo(g, 512);
    rCtx.stroke();
    rCtx.beginPath();
    rCtx.moveTo(0, g);
    rCtx.lineTo(512, g);
    rCtx.stroke();
  }

  // Damp oil & rainwater puddles -> darker albedo, glossy low roughness (~0.1)
  for (let s = 0; s < 14; s++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 512;
    const rx = 28 + Math.random() * 58;
    const ry = 22 + Math.random() * 50;
    const r = Math.max(rx, ry);

    const aGrad = fCtx.createRadialGradient(sx, sy, 3, sx, sy, r);
    aGrad.addColorStop(0, 'rgba(9,11,14,0.68)');
    aGrad.addColorStop(0.65, 'rgba(13,15,19,0.3)');
    aGrad.addColorStop(1, 'rgba(13,15,19,0)');
    fCtx.fillStyle = aGrad;
    fCtx.beginPath();
    fCtx.arc(sx, sy, r, 0, Math.PI * 2);
    fCtx.fill();

    const pGrad = rCtx.createRadialGradient(sx, sy, 4, sx, sy, r * 0.88);
    pGrad.addColorStop(0, 'rgba(20,20,20,0.96)');
    pGrad.addColorStop(0.7, 'rgba(68,68,68,0.65)');
    pGrad.addColorStop(1, 'rgba(216,216,216,0)');
    rCtx.fillStyle = pGrad;
    rCtx.beginPath();
    rCtx.arc(sx, sy, r * 0.88, 0, Math.PI * 2);
    rCtx.fill();
  }

  const floorNormalCanvas = buildNormalCanvasFromHeight(floorColCanvas, 2.6);
  const floorColorTex = configureColorTexture(new THREE.CanvasTexture(floorColCanvas), maxAniso, 10, 10);
  const floorRoughTex = configureDataTexture(new THREE.CanvasTexture(floorRoughCanvas), maxAniso, 10, 10);
  const floorNormalTex = configureDataTexture(new THREE.CanvasTexture(floorNormalCanvas), maxAniso, 10, 10);
  disposables.push(floorColorTex, floorRoughTex, floorNormalTex);

  const floorMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: floorColorTex,
    roughnessMap: floorRoughTex,
    normalMap: floorNormalTex,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.92,
    metalness: 0.08,
    clearcoat: 0.28,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.45,
  });

  // 2. Concrete Wall Texture + Normal + Roughness
  const [wallCanvas, wCtx] = makeCanvas(512, 512);
  wCtx.fillStyle = '#343940';
  wCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7500; i++) {
    const v = 34 + Math.floor(Math.random() * 40);
    wCtx.fillStyle = `rgb(${v},${v + 3},${v + 5})`;
    wCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  for (let y = 0; y < 512; y += 128) {
    wCtx.fillStyle = 'rgba(11,13,16,0.72)';
    wCtx.fillRect(0, y, 512, 3);
    for (let x = 64; x < 512; x += 128) {
      wCtx.fillStyle = 'rgba(9,11,13,0.8)';
      wCtx.beginPath();
      wCtx.arc(x, y + 64, 5, 0, Math.PI * 2);
      wCtx.fill();
    }
  }
  for (let s = 0; s < 32; s++) {
    const sx = Math.random() * 512;
    const sw = 5 + Math.random() * 18;
    const isRust = s % 5 === 0;
    const grad = wCtx.createLinearGradient(sx, 0, sx, 512);
    grad.addColorStop(0, isRust ? 'rgba(68,36,20,0.42)' : 'rgba(10,12,15,0.46)');
    grad.addColorStop(0.55, 'rgba(12,14,16,0.12)');
    grad.addColorStop(1, 'rgba(10,12,15,0.38)');
    wCtx.fillStyle = grad;
    wCtx.fillRect(sx, 0, sw, 512);
  }
  const wallNormalCanvas = buildNormalCanvasFromHeight(wallCanvas, 2.8);
  const wallTex = configureColorTexture(new THREE.CanvasTexture(wallCanvas), maxAniso, 3, 2);
  const wallNormalTex = configureDataTexture(new THREE.CanvasTexture(wallNormalCanvas), maxAniso, 3, 2);
  disposables.push(wallTex, wallNormalTex);

  const wallMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: wallTex,
    normalMap: wallNormalTex,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.88,
    metalness: 0.05,
    envMapIntensity: 1.12,
  });

  const coverMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9dfe6,
    map: wallTex,
    normalMap: wallNormalTex,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.82,
    metalness: 0.1,
    envMapIntensity: 1.18,
  });

  // 3. Corrugated Painted Metal Wall / Container Material
  const [corrCanvas, corrCtx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 16) * 0.5 + 0.5;
    const c = Math.round(30 + wave * 36);
    corrCtx.fillStyle = `rgb(${c},${c + 4},${c + 8})`;
    corrCtx.fillRect(x, 0, 1, 256);
  }
  // Subtle rust flecks on corrugated steel
  for (let i = 0; i < 60; i++) {
    corrCtx.fillStyle = `rgba(110, 56, 28, ${0.15 + Math.random() * 0.25})`;
    corrCtx.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 14, 3 + Math.random() * 12);
  }
  const corrNormalCanvas = buildNormalCanvasFromHeight(corrCanvas, 3.2);
  const corrTex = configureColorTexture(new THREE.CanvasTexture(corrCanvas), maxAniso, 4, 2);
  const corrNormalTex = configureDataTexture(new THREE.CanvasTexture(corrNormalCanvas), maxAniso, 4, 2);
  disposables.push(corrTex, corrNormalTex);

  const corrugatedMetalMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: corrTex,
    normalMap: corrNormalTex,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.45,
    metalness: 0.78,
    clearcoat: 0.12,
    envMapIntensity: 1.35,
  });

  // 4. Industrial Military Crate Texture + Normal
  const [crateCanvas, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#363e34';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const shade = 44 + Math.floor(Math.random() * 24);
    cCtx.fillStyle = `rgb(${shade},${shade + 5},${shade - 2})`;
    cCtx.fillRect(Math.random() * 256, Math.random() * 256, 4, 2);
  }
  cCtx.strokeStyle = '#1d221c';
  cCtx.lineWidth = 10;
  cCtx.strokeRect(8, 8, 240, 240);
  cCtx.lineWidth = 4;
  cCtx.beginPath();
  cCtx.moveTo(14, 14);
  cCtx.lineTo(242, 242);
  cCtx.moveTo(242, 14);
  cCtx.lineTo(14, 242);
  cCtx.stroke();
  cCtx.fillStyle = 'rgba(220, 178, 85, 0.65)';
  cCtx.font = 'bold 20px monospace';
  cCtx.fillText('5.56 NATO', 72, 48);
  const crateNormalCanvas = buildNormalCanvasFromHeight(crateCanvas, 2.0);
  const crateTex = configureColorTexture(new THREE.CanvasTexture(crateCanvas), maxAniso, 1, 1);
  const crateNormalTex = configureDataTexture(new THREE.CanvasTexture(crateNormalCanvas), maxAniso, 1, 1);
  disposables.push(crateTex, crateNormalTex);

  const crateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: crateTex,
    normalMap: crateNormalTex,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.72,
    metalness: 0.24,
  });

  // 4b. Brushed Gunmetal & Stippled Polymer Maps for Close-Up Bodycam Weapons
  const [gunMetalCanvas, gmCtx] = makeCanvas(256, 256);
  gmCtx.fillStyle = '#202429';
  gmCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const streak = 24 + Math.floor(Math.random() * 20);
    gmCtx.fillStyle = `rgb(${streak},${streak + 2},${streak + 4})`;
    gmCtx.fillRect(0, y, 256, 1 + (y % 2));
  }
  // Micro wear scratches
  gmCtx.strokeStyle = 'rgba(130,140,155,0.22)';
  gmCtx.lineWidth = 1;
  for (let s = 0; s < 35; s++) {
    const sx = Math.random() * 256;
    const sy = Math.random() * 256;
    gmCtx.beginPath();
    gmCtx.moveTo(sx, sy);
    gmCtx.lineTo(sx + 10 + Math.random() * 35, sy + (Math.random() - 0.5) * 8);
    gmCtx.stroke();
  }
  const gunMetalNormalTex = configureDataTexture(
    new THREE.CanvasTexture(buildNormalCanvasFromHeight(gunMetalCanvas, 1.9)),
    maxAniso,
    2,
    2,
  );
  const gunMetalRoughTex = configureDataTexture(new THREE.CanvasTexture(gunMetalCanvas), maxAniso, 2, 2);
  disposables.push(gunMetalNormalTex, gunMetalRoughTex);

  const [polyCanvas, pCtx] = makeCanvas(128, 128);
  pCtx.fillStyle = '#1b1e23';
  pCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 3) {
    for (let x = 0; x < 128; x += 3) {
      const stipple = 18 + Math.floor(Math.random() * 48);
      pCtx.fillStyle = `rgb(${stipple},${stipple},${stipple})`;
      pCtx.fillRect(x, y, 2, 2);
    }
  }
  const polymerNormalTex = configureDataTexture(
    new THREE.CanvasTexture(buildNormalCanvasFromHeight(polyCanvas, 2.2)),
    maxAniso,
    3,
    3,
  );
  disposables.push(polymerNormalTex);

  const weaponMetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x15181c,
    normalMap: gunMetalNormalTex,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: gunMetalRoughTex,
    metalness: 0.9,
    roughness: 0.34,
    anisotropy: 0.65,
    envMapIntensity: 1.5,
  });

  const weaponPolymerMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    normalMap: polymerNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    metalness: 0.12,
    roughness: 0.78,
  });

  const metalGirderMat = new THREE.MeshPhysicalMaterial({
    color: 0x262a2f,
    normalMap: gunMetalNormalTex,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.4,
    metalness: 0.86,
    anisotropy: 0.55,
    envMapIntensity: 1.4,
  });

  // 4c. Weathered Rust Drum & Timber Pallet Materials
  const [drumCanvas, drumCtx] = makeCanvas(256, 256);
  drumCtx.fillStyle = '#4a261d';
  drumCtx.fillRect(0, 0, 256, 256);
  drumCtx.fillStyle = '#9b6b28';
  drumCtx.fillRect(0, 96, 256, 44);
  for (let i = 0; i < 420; i++) {
    drumCtx.fillStyle = `rgba(30,18,14,${0.18 + Math.random() * 0.4})`;
    drumCtx.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 14, 4 + Math.random() * 18);
  }
  const drumTex = configureColorTexture(new THREE.CanvasTexture(drumCanvas), maxAniso, 1, 1);
  const drumNormalTex = configureDataTexture(
    new THREE.CanvasTexture(buildNormalCanvasFromHeight(drumCanvas, 2.2)),
    maxAniso,
    1,
    1,
  );
  disposables.push(drumTex, drumNormalTex);
  const rustBarrelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: drumTex,
    normalMap: drumNormalTex,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.64,
    metalness: 0.48,
  });

  const [woodCanvas, wdCtx] = makeCanvas(256, 256);
  wdCtx.fillStyle = '#5b4632';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wdCtx.fillStyle = 'rgba(18,13,9,0.75)';
    wdCtx.fillRect(0, y, 256, 3);
    for (let s = 0; s < 16; s++) {
      wdCtx.fillStyle = `rgba(38,28,18,${0.25 + Math.random() * 0.35})`;
      wdCtx.fillRect(Math.random() * 256, y + 3 + Math.random() * 24, 30 + Math.random() * 80, 2);
    }
  }
  const woodTex = configureColorTexture(new THREE.CanvasTexture(woodCanvas), maxAniso, 1, 1);
  const woodNormalTex = configureDataTexture(
    new THREE.CanvasTexture(buildNormalCanvasFromHeight(woodCanvas, 2.5)),
    maxAniso,
    1,
    1,
  );
  disposables.push(woodTex, woodNormalTex);
  const woodPalletMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodTex,
    normalMap: woodNormalTex,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.88,
    metalness: 0.04,
  });

  // 5. Hazard Stripe Accent Material
  const [hazCanvas, hCtx] = makeCanvas(128, 128);
  hCtx.fillStyle = '#d97706';
  hCtx.fillRect(0, 0, 128, 128);
  hCtx.fillStyle = '#111315';
  for (let i = -128; i < 256; i += 32) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 16, 0);
    hCtx.lineTo(i - 48, 128);
    hCtx.lineTo(i - 64, 128);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazTex = configureColorTexture(new THREE.CanvasTexture(hazCanvas), maxAniso, 4, 1);
  disposables.push(hazTex);
  const hazardStripeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hazTex,
    roughness: 0.62,
    metalness: 0.18,
  });

  // 6. Contact shadow disc
  const [shadCanvas, shCtx] = makeCanvas(128, 128);
  const sGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(0,0,0,0.72)');
  sGrad.addColorStop(0.55, 'rgba(0,0,0,0.3)');
  sGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = sGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadTex = configureColorTexture(new THREE.CanvasTexture(shadCanvas), maxAniso, 1, 1);
  disposables.push(shadTex);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.74,
  });

  // 7. Soft Dust, Volumetric Gunsmoke & Visceral Blood Sprites + Impact Decals
  const [dustCanvas, dCtx] = makeCanvas(64, 64);
  const dGrad = dCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  dGrad.addColorStop(0, 'rgba(255,245,225,0.85)');
  dGrad.addColorStop(0.4, 'rgba(220,215,205,0.35)');
  dGrad.addColorStop(1, 'rgba(200,200,200,0)');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 64, 64);
  const dustSpriteTex = configureColorTexture(new THREE.CanvasTexture(dustCanvas), maxAniso, 1, 1);
  disposables.push(dustSpriteTex);

  const [smokeCanvas, smCtx] = makeCanvas(96, 96);
  for (let k = 0; k < 6; k++) {
    const cx = 48 + (Math.random() - 0.5) * 18;
    const cy = 48 + (Math.random() - 0.5) * 18;
    const r = 24 + Math.random() * 14;
    const g = smCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, 'rgba(232,236,242,0.42)');
    g.addColorStop(0.55, 'rgba(180,188,198,0.18)');
    g.addColorStop(1, 'rgba(140,148,158,0)');
    smCtx.fillStyle = g;
    smCtx.beginPath();
    smCtx.arc(cx, cy, r, 0, Math.PI * 2);
    smCtx.fill();
  }
  const smokeSpriteTex = configureColorTexture(new THREE.CanvasTexture(smokeCanvas), maxAniso, 1, 1);
  disposables.push(smokeSpriteTex);

  const [bloodCanvas, blCtx] = makeCanvas(64, 64);
  const bGrad = blCtx.createRadialGradient(32, 32, 2, 32, 32, 28);
  bGrad.addColorStop(0, 'rgba(128,8,12,0.95)');
  bGrad.addColorStop(0.5, 'rgba(84,6,8,0.72)');
  bGrad.addColorStop(1, 'rgba(50,4,6,0)');
  blCtx.fillStyle = bGrad;
  blCtx.fillRect(0, 0, 64, 64);
  const bloodSpriteTex = configureColorTexture(new THREE.CanvasTexture(bloodCanvas), maxAniso, 1, 1);
  disposables.push(bloodSpriteTex);

  // Blood splatter floor decal texture
  const [blDecCanvas, bdCtx] = makeCanvas(128, 128);
  bdCtx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 16; i++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.random() * 38;
    const r = 6 + Math.random() * 16;
    const cx = 64 + Math.cos(ang) * dist;
    const cy = 64 + Math.sin(ang) * dist;
    const g = bdCtx.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0, 'rgba(82,6,8,0.88)');
    g.addColorStop(0.65, 'rgba(55,4,6,0.58)');
    g.addColorStop(1, 'rgba(35,2,4,0)');
    bdCtx.fillStyle = g;
    bdCtx.beginPath();
    bdCtx.arc(cx, cy, r, 0, Math.PI * 2);
    bdCtx.fill();
  }
  const bloodDecalTex = configureColorTexture(new THREE.CanvasTexture(blDecCanvas), maxAniso, 1, 1);
  disposables.push(bloodDecalTex);
  const bloodDecalMat = new THREE.MeshBasicMaterial({
    map: bloodDecalTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Concrete bullet impact decal
  const [bhCanvas, bhCtx] = makeCanvas(64, 64);
  const bhGrad = bhCtx.createRadialGradient(32, 32, 2, 32, 32, 24);
  bhGrad.addColorStop(0, 'rgba(6,7,8,0.95)');
  bhGrad.addColorStop(0.32, 'rgba(28,30,32,0.75)');
  bhGrad.addColorStop(0.7, 'rgba(70,74,78,0.32)');
  bhGrad.addColorStop(1, 'rgba(70,74,78,0)');
  bhCtx.fillStyle = bhGrad;
  bhCtx.fillRect(0, 0, 64, 64);
  const bhTex = configureColorTexture(new THREE.CanvasTexture(bhCanvas), maxAniso, 1, 1);
  disposables.push(bhTex);
  const bulletHoleMat = new THREE.MeshBasicMaterial({
    map: bhTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // 7b. Faint Camera Lens Scratches, Dried Dust & Fingerprint Smudge Map
  const [dirtCanvas, dirtCtx] = makeCanvas(512, 512);
  dirtCtx.fillStyle = '#000000';
  dirtCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    const edgeAngle = Math.random() * Math.PI * 2;
    const dist = 115 + Math.random() * 130;
    const x = 256 + Math.cos(edgeAngle) * dist;
    const y = 256 + Math.sin(edgeAngle) * dist;
    const r = 18 + Math.random() * 44;
    const g = dirtCtx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    dirtCtx.fillStyle = g;
    dirtCtx.beginPath();
    dirtCtx.arc(x, y, r, 0, Math.PI * 2);
    dirtCtx.fill();
  }
  dirtCtx.strokeStyle = 'rgba(255,255,255,0.28)';
  dirtCtx.lineWidth = 1;
  for (let s = 0; s < 24; s++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 512;
    const len = 8 + Math.random() * 28;
    const ang = Math.random() * Math.PI * 2;
    dirtCtx.beginPath();
    dirtCtx.moveTo(sx, sy);
    dirtCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    dirtCtx.stroke();
  }
  for (let d = 0; d < 75; d++) {
    dirtCtx.fillStyle = `rgba(255,255,255,${0.12 + Math.random() * 0.25})`;
    dirtCtx.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5);
  }
  const lensDirtTex = configureDataTexture(new THREE.CanvasTexture(dirtCanvas), maxAniso, 1, 1);
  disposables.push(lensDirtTex);

  // 7c. Shattered Glass Shards & Concrete Rubble Debris Materials
  const brokenGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xa6c6d4,
    roughness: 0.06,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 2.0,
    side: THREE.DoubleSide,
  });
  const rubbleConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x3b4046,
    map: wallTex,
    normalMap: wallNormalTex,
    roughness: 0.92,
    metalness: 0.04,
  });

  // 7d. Ripstop tactical fabric normal map for uniforms & soldier plate carriers
  const [fabCanvas, fbCtx] = makeCanvas(128, 128);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    fbCtx.fillStyle = y % 8 === 0 ? 'rgba(210,210,210,0.4)' : 'rgba(60,60,60,0.4)';
    fbCtx.fillRect(0, y, 128, 1);
  }
  for (let x = 0; x < 128; x += 4) {
    fbCtx.fillStyle = x % 8 === 0 ? 'rgba(210,210,210,0.4)' : 'rgba(60,60,60,0.4)';
    fbCtx.fillRect(x, 0, 1, 128);
  }
  const fabricNormalTex = configureDataTexture(
    new THREE.CanvasTexture(buildNormalCanvasFromHeight(fabCanvas, 2.0)),
    maxAniso,
    4,
    4,
  );
  disposables.push(fabricNormalTex);

  // 8. Camo generator for Uniforms & Weapons
  const uniformCache = new Map<UniformPreset, THREE.MeshStandardMaterial>();
  const weaponCamoCache = new Map<string, THREE.MeshPhysicalMaterial>();
  const patchCache = new Map<PatchInsignia, THREE.CanvasTexture>();

  function buildCamoTexture(palette: string[]): THREE.CanvasTexture {
    const [cv, cx] = makeCanvas(256, 256);
    cx.fillStyle = palette[0];
    cx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 95; i++) {
      cx.fillStyle = palette[1 + (i % (palette.length - 1))];
      cx.beginPath();
      const px = Math.random() * 256;
      const py = Math.random() * 256;
      cx.ellipse(px, py, 8 + Math.random() * 28, 5 + Math.random() * 14, Math.random() * Math.PI, 0, Math.PI * 2);
      cx.fill();
    }
    cx.strokeStyle = 'rgba(0,0,0,0.14)';
    cx.lineWidth = 1;
    for (let g = 0; g < 256; g += 8) {
      cx.beginPath();
      cx.moveTo(g, 0);
      cx.lineTo(g, 256);
      cx.stroke();
      cx.beginPath();
      cx.moveTo(0, g);
      cx.lineTo(256, g);
      cx.stroke();
    }
    const tex = configureColorTexture(new THREE.CanvasTexture(cv), maxAniso, 2, 2);
    disposables.push(tex);
    return tex;
  }

  function getUniformMaterial(preset: UniformPreset): THREE.MeshStandardMaterial {
    if (uniformCache.has(preset)) return uniformCache.get(preset)!;
    let tex: THREE.CanvasTexture;
    if (preset === 'black') {
      tex = buildCamoTexture(['#17191c', '#1e2126', '#111315', '#252930']);
    } else if (preset === 'multicam') {
      tex = buildCamoTexture(['#5a5642', '#3d442d', '#7a7254', '#2e2b22', '#8e8466']);
    } else {
      tex = buildCamoTexture(['#474d54', '#2f343a', '#646b73', '#1f2328']);
    }
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      normalMap: fabricNormalTex,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.85,
      metalness: 0.06,
    });
    uniformCache.set(preset, mat);
    disposables.push(mat);
    return mat;
  }

  function getWeaponCamoMaterial(
    camo: WeaponCamo,
    metalness = 0.78,
    roughness = 0.28,
  ): THREE.MeshPhysicalMaterial {
    const key = `${camo}-${metalness}-${roughness}`;
    if (weaponCamoCache.has(key)) return weaponCamoCache.get(key)!;
    let mat: THREE.MeshPhysicalMaterial;
    if (camo === 'obsidian') {
      mat = new THREE.MeshPhysicalMaterial({
        color: 0x1c2026,
        normalMap: gunMetalNormalTex,
        normalScale: new THREE.Vector2(0.36, 0.36),
        roughnessMap: gunMetalRoughTex,
        metalness,
        roughness,
        anisotropy: 0.65,
        clearcoat: 0.14,
        envMapIntensity: 1.45,
      });
    } else if (camo === 'fde') {
      mat = new THREE.MeshPhysicalMaterial({
        color: 0x7c684d,
        normalMap: gunMetalNormalTex,
        normalScale: new THREE.Vector2(0.32, 0.32),
        metalness: metalness * 0.55,
        roughness: roughness + 0.14,
        clearcoat: 0.08,
        envMapIntensity: 1.25,
      });
    } else if (camo === 'multicam') {
      const tex = buildCamoTexture(['#5b5641', '#3b422b', '#7b7152', '#2b2820']);
      mat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: tex,
        normalMap: fabricNormalTex,
        normalScale: new THREE.Vector2(0.3, 0.3),
        metalness: metalness * 0.45,
        roughness: roughness + 0.15,
        envMapIntensity: 1.2,
      });
    } else {
      const tex = buildCamoTexture(['#4c5259', '#2b3036', '#727982', '#1c1f24']);
      mat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: tex,
        normalMap: gunMetalNormalTex,
        normalScale: new THREE.Vector2(0.3, 0.3),
        metalness: metalness * 0.55,
        roughness: roughness + 0.1,
        envMapIntensity: 1.25,
      });
    }
    weaponCamoCache.set(key, mat);
    disposables.push(mat);
    return mat;
  }

  function getPatchTexture(patch: PatchInsignia): THREE.CanvasTexture {
    if (patchCache.has(patch)) return patchCache.get(patch)!;
    const [cv, cx] = makeCanvas(128, 64);
    cx.fillStyle = '#1b1d20';
    cx.fillRect(0, 0, 128, 64);
    cx.strokeStyle = '#9ca3af';
    cx.lineWidth = 4;
    cx.strokeRect(4, 4, 120, 56);
    cx.fillStyle = '#d97706';
    cx.fillRect(10, 12, 16, 40);
    cx.fillStyle = '#f3f4f6';
    cx.font = 'bold 18px monospace';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText(patch, 76, 33);
    const tex = configureColorTexture(new THREE.CanvasTexture(cv), maxAniso, 1, 1);
    patchCache.set(patch, tex);
    disposables.push(tex);
    return tex;
  }

  disposables.push(
    floorMat,
    wallMat,
    coverMat,
    crateMat,
    metalGirderMat,
    corrugatedMetalMat,
    hazardStripeMat,
    brokenGlassMat,
    rubbleConcreteMat,
    rustBarrelMat,
    woodPalletMat,
    weaponMetalMat,
    weaponPolymerMat,
    contactShadowMat,
    bloodDecalMat,
    bulletHoleMat,
  );

  return {
    floorMat,
    wallMat,
    coverMat,
    crateMat,
    metalGirderMat,
    corrugatedMetalMat,
    hazardStripeMat,
    brokenGlassMat,
    rubbleConcreteMat,
    rustBarrelMat,
    woodPalletMat,
    weaponMetalMat,
    weaponPolymerMat,
    contactShadowMat,
    dustSpriteTex,
    smokeSpriteTex,
    bloodSpriteTex,
    bloodDecalMat,
    bulletHoleMat,
    lensDirtTex,
    getUniformMaterial,
    getWeaponCamoMaterial,
    getPatchTexture,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
