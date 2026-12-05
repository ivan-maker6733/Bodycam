import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ProceduralMaterialLibrary } from './materials';
import { GLASS_PATCHES, MAP_HALF_D, MAP_HALF_W, SKYLIGHT_ZONES, WAREHOUSE_WALLS } from './rules';

export interface WarehouseSceneObjects {
  root: THREE.Group;
  flickerLight: THREE.PointLight;
  flickerBeam: THREE.Mesh;
  flickerLampMat: THREE.MeshBasicMaterial;
  dustPoints: THREE.Points;
  dustVelocities: Float32Array;
  updateAtmosphere: (elapsed: number, dt: number) => void;
}

export function buildWarehouseEnvironment(
  mats: ProceduralMaterialLibrary,
  isSoftwareGl: boolean,
  isCompactGpu = false,
): WarehouseSceneObjects {
  const root = new THREE.Group();

  if (!isSoftwareGl && !isCompactGpu) {
    RectAreaLightUniformsLib.init();
  }

  // 1. Concrete Floor with damp specular puddles & hairline stress cracks (Y = 0)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_HALF_W * 2 + 2, MAP_HALF_D * 2 + 2),
    mats.floorMat,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // 2. Modular Corrugated Roof leaving harsh open skylights above debris zones
  const roofPanels: Array<[number, number, number, number]> = [
    [0, 12.5, 50, 25],
    [0, -19.5, 50, 11],
    [13.5, -6.5, 23, 15],
    [-8.5, -6.5, 7, 15],
    [-21.5, -6.5, 7, 15],
  ];
  for (const [rx, rz, rw, rd] of roofPanels) {
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), mats.corrugatedMetalMat);
    slab.rotation.x = Math.PI / 2;
    slab.position.set(rx, 7.5, rz);
    root.add(slab);
  }

  // Broken skylight curb frames + exposed steel trusses & hanging cables
  for (const sk of SKYLIGHT_ZONES) {
    const frameGeo = new THREE.BoxGeometry(sk.radius * 1.35, 0.28, 0.24);
    const northBar = new THREE.Mesh(frameGeo, mats.metalGirderMat);
    northBar.position.set(sk.x, 7.45, sk.z - sk.radius * 0.65);
    const southBar = new THREE.Mesh(frameGeo, mats.metalGirderMat);
    southBar.position.set(sk.x, 7.45, sk.z + sk.radius * 0.65);
    root.add(northBar, southBar);
  }

  for (let z = -18; z <= 18; z += 9) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(MAP_HALF_W * 2, 0.36, 0.32), mats.metalGirderMat);
    beam.position.set(0, 7.25, z);
    root.add(beam);

    for (let x = -18; x <= 18; x += 12) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), mats.metalGirderMat);
      strut.position.set(x, 7.0, z);
      root.add(strut);
    }
  }

  for (const cx of [-8.5, 8.5]) {
    const conduit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, MAP_HALF_D * 2, 8),
      mats.metalGirderMat,
    );
    conduit.rotation.x = Math.PI / 2;
    conduit.position.set(cx, 7.02, 0);
    root.add(conduit);
  }

  // Frayed hanging industrial ceiling cables (pure visual atmosphere high overhead)
  const cableCoords: Array<[number, number, number]> = [
    [-4.2, -3.5, 2.2],
    [4.6, 5.2, 1.9],
    [-11.0, 4.0, 2.4],
    [11.2, -7.2, 2.1],
  ];
  for (const [cx, cz, len] of cableCoords) {
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, len, 6),
      mats.weaponPolymerMat,
    );
    cable.position.set(cx, 7.3 - len * 0.5, cz);
    cable.rotation.z = (cx > 0 ? 1 : -1) * 0.08;
    root.add(cable);
  }

  // 3. All Perimeter Walls, Interior Partitions, Pillars, Cover & Crates
  for (const w of WAREHOUSE_WALLS) {
    const width = w.maxX - w.minX;
    const depth = w.maxZ - w.minZ;
    const cx = (w.minX + w.maxX) * 0.5;
    const cz = (w.minZ + w.maxZ) * 0.5;

    const geo = new THREE.BoxGeometry(width, w.height, depth);
    const mat =
      w.kind === 'crate'
        ? mats.crateMat
        : w.kind === 'cover'
          ? mats.coverMat
          : mats.wallMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, w.height * 0.5, cz);
    mesh.castShadow = !isSoftwareGl && w.height > 0.95;
    mesh.receiveShadow = true;
    root.add(mesh);

    if (w.kind === 'cover') {
      const basePlinth = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.12, 0.1, depth + 0.12),
        mats.hazardStripeMat,
      );
      basePlinth.position.set(cx, 0.05, cz);
      basePlinth.receiveShadow = true;
      root.add(basePlinth);

      const topCap = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.08, 0.07, depth * 0.72),
        mats.metalGirderMat,
      );
      topCap.position.set(cx, w.height + 0.035, cz);
      topCap.castShadow = !isSoftwareGl;
      topCap.receiveShadow = true;
      root.add(topCap);
    } else if (w.kind === 'pillar') {
      const collar = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.16, 0.25, depth + 0.16),
        mats.hazardStripeMat,
      );
      collar.position.set(cx, 1.35, cz);
      root.add(collar);

      const footPlinth = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.24, 0.22, depth + 0.24),
        mats.metalGirderMat,
      );
      footPlinth.position.set(cx, 0.11, cz);
      footPlinth.receiveShadow = true;
      root.add(footPlinth);
    } else if (w.kind === 'crate') {
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.06, 0.08, depth + 0.06),
        mats.metalGirderMat,
      );
      lid.position.set(cx, w.height + 0.04, cz);
      lid.castShadow = !isSoftwareGl;
      root.add(lid);
    } else if (w.kind === 'wall') {
      const steelKick = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.04, 0.18, depth + 0.04),
        mats.metalGirderMat,
      );
      steelKick.position.set(cx, 0.09, cz);
      root.add(steelKick);
    }
  }

  // Overhead doorway lintels
  const lintel1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.3, 0.8), mats.wallMat);
  lintel1.position.set(-9.1, 6.35, -8.1);
  lintel1.castShadow = !isSoftwareGl;
  lintel1.receiveShadow = true;
  root.add(lintel1);

  const lintel2 = new THREE.Mesh(new THREE.BoxGeometry(4.1, 2.3, 0.8), mats.wallMat);
  lintel2.position.set(16.35, 6.35, -9.1);
  lintel2.castShadow = !isSoftwareGl;
  lintel2.receiveShadow = true;
  root.add(lintel2);

  // 3b. Military Compound Storytelling Props: Rusted Hazard Drums & Timber Pallets tucked snugly against cover/crates
  const barrelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.92, 14);
  const barrelSpots: Array<[number, number]> = [
    [-7.1, 15.6],
    [10.2, 14.1],
    [-2.5, -4.8],
    [-19.8, -14.8],
    [19.6, -15.2],
  ];
  for (const [bx, bz] of barrelSpots) {
    const barrel = new THREE.Mesh(barrelGeo, mats.rustBarrelMat);
    barrel.position.set(bx, 0.46, bz);
    barrel.castShadow = !isSoftwareGl && !isCompactGpu;
    barrel.receiveShadow = true;
    root.add(barrel);
  }

  const palletGeo = new THREE.BoxGeometry(1.15, 0.14, 0.95);
  const palletSpots: Array<[number, number, number]> = [
    [-10.2, 14.0, 0.18],
    [10.4, 13.0, -0.22],
    [-0.8, -13.2, 0.08],
  ];
  for (const [px, pz, rot] of palletSpots) {
    const pallet = new THREE.Mesh(palletGeo, mats.woodPalletMat);
    pallet.position.set(px, 0.07, pz);
    pallet.rotation.y = rot;
    pallet.receiveShadow = true;
    root.add(pallet);
  }

  // Wall-mounted red emergency exit / warning beacons in side corridors
  const emergencyCoords: Array<[number, number]> = [
    [-12.5, -1.0],
    [13.0, 1.5],
  ];
  for (const [ex, ez] of emergencyCoords) {
    const beaconBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.24, 0.32),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    beaconBox.position.set(ex, 3.3, ez);
    root.add(beaconBox);
    const beaconLight = new THREE.PointLight(0xef3b2d, 5.5, 9.5, 1.9);
    beaconLight.position.set(ex + (ex < 0 ? -0.4 : 0.4), 3.1, ez);
    root.add(beaconLight);
  }

  // 4. Photo-Scanned Debris: Shattered Glass Shards & Concrete Rubble Chunks
  const shardGeo = new THREE.ConeGeometry(0.11, 0.02, 3);
  const shardsPerPatch = isCompactGpu ? 20 : 30;
  const totalShards = GLASS_PATCHES.length * shardsPerPatch;
  const shardInstanced = new THREE.InstancedMesh(shardGeo, mats.brokenGlassMat, totalShards);
  const dummy = new THREE.Object3D();
  let sIdx = 0;
  for (const gp of GLASS_PATCHES) {
    for (let i = 0; i < shardsPerPatch; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * gp.radius;
      dummy.position.set(gp.x + Math.cos(ang) * rad, 0.018, gp.z + Math.sin(ang) * rad);
      dummy.rotation.set(
        (Math.random() - 0.5) * 0.25,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 0.25,
      );
      const sc = 0.55 + Math.random() * 1.15;
      dummy.scale.set(sc, 1, sc * (0.7 + Math.random() * 0.8));
      dummy.updateMatrix();
      shardInstanced.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  shardInstanced.instanceMatrix.needsUpdate = true;
  shardInstanced.computeBoundingSphere();
  root.add(shardInstanced);

  const rubbleGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const rubbleCount = isCompactGpu ? 95 : 140;
  const rubbleInstanced = new THREE.InstancedMesh(rubbleGeo, mats.rubbleConcreteMat, rubbleCount);
  const rubbleColor = new THREE.Color();
  for (let i = 0; i < rubbleCount; i++) {
    const anchor =
      i < 70
        ? GLASS_PATCHES[i % GLASS_PATCHES.length]
        : { x: (Math.random() - 0.5) * 38, z: (Math.random() - 0.5) * 38, radius: 3.5 };
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.random() * anchor.radius;
    const sy = 0.35 + Math.random() * 0.65;
    dummy.position.set(anchor.x + Math.cos(ang) * dist, 0.055 * sy, anchor.z + Math.sin(ang) * dist);
    dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    const sx = 0.65 + Math.random() * 1.45;
    dummy.scale.set(sx, sy, 0.7 + Math.random() * 1.2);
    dummy.updateMatrix();
    rubbleInstanced.setMatrixAt(i, dummy.matrix);
    const shade = 0.72 + Math.random() * 0.4;
    rubbleColor.setRGB(shade, shade * 0.98, shade * 0.96);
    rubbleInstanced.setColorAt(i, rubbleColor);
  }
  rubbleInstanced.instanceMatrix.needsUpdate = true;
  if (rubbleInstanced.instanceColor) rubbleInstanced.instanceColor.needsUpdate = true;
  rubbleInstanced.receiveShadow = true;
  rubbleInstanced.computeBoundingSphere();
  root.add(rubbleInstanced);

  // 5. Raw High-Contrast Lighting & Harsh Skylight Shafts
  const hemi = new THREE.HemisphereLight(0x4f73a3, 0x0c0e12, 0.24);
  root.add(hemi);

  const moonKey = new THREE.DirectionalLight(0xa5cbff, 1.08);
  moonKey.position.set(12, 26, -12);
  if (!isSoftwareGl) {
    moonKey.castShadow = true;
    const smSize = isCompactGpu ? 1024 : 2048;
    moonKey.shadow.mapSize.set(smSize, smSize);
    moonKey.shadow.camera.left = -26;
    moonKey.shadow.camera.right = 26;
    moonKey.shadow.camera.top = 26;
    moonKey.shadow.camera.bottom = -26;
    moonKey.shadow.camera.near = 2;
    moonKey.shadow.camera.far = 58;
    moonKey.shadow.radius = isCompactGpu ? 1.8 : 2.6;
    moonKey.shadow.bias = -0.0004;
    moonKey.shadow.normalBias = 0.02;
  }
  root.add(moonKey);

  const skylightShaftGeo = new THREE.ConeGeometry(4.4, 7.6, 22, 1, true);
  for (const sk of SKYLIGHT_ZONES) {
    const skySpot = new THREE.SpotLight(0xd9ecff, 62 * sk.strength, 22, Math.PI / 3.4, 0.45, 1.35);
    skySpot.position.set(sk.x, 8.2, sk.z);
    skySpot.target.position.set(sk.x, 0, sk.z);
    root.add(skySpot, skySpot.target);

    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0xcbe4ff,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shaft = new THREE.Mesh(skylightShaftGeo, shaftMat);
    shaft.position.set(sk.x, 3.8, sk.z);
    root.add(shaft);
  }

  if (!isSoftwareGl && !isCompactGpu) {
    const skyPanel1 = new THREE.RectAreaLight(0x9ac6ff, 4.4, 7.5, 4.5);
    skyPanel1.position.set(0, 7.4, -9.5);
    skyPanel1.lookAt(0, 0, -9.5);
    root.add(skyPanel1);
  }

  // Sparse flickering industrial work lights
  const lampCoords: Array<{ x: number; z: number; color: number; intensity: number; flicker?: boolean }> = [
    { x: 0, z: 12.0, color: 0xffa447, intensity: 11.5 },
    { x: 0, z: -1.5, color: 0xff9130, intensity: 14.5, flicker: true },
  ];

  let flickerLight!: THREE.PointLight;
  let flickerBeam!: THREE.Mesh;
  let flickerLampMat!: THREE.MeshBasicMaterial;

  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 128;
  const bCtx = beamCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0, 'rgba(255,255,255,0.65)');
  bGrad.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  bGrad.addColorStop(1, 'rgba(255,255,255,0)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 64, 128);
  const beamAlphaTex = new THREE.CanvasTexture(beamCanvas);

  const coneGeo = new THREE.ConeGeometry(3.2, 6.6, 20, 1, true);
  for (const lc of lampCoords) {
    const fixture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.44, 0.3, 12),
      mats.metalGirderMat,
    );
    fixture.position.set(lc.x, 7.05, lc.z);
    root.add(fixture);

    const bulbMat = new THREE.MeshBasicMaterial({ color: lc.color });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bulbMat);
    bulb.position.set(lc.x, 6.88, lc.z);
    root.add(bulb);

    const pt = new THREE.PointLight(lc.color, lc.intensity, 17, 1.85);
    pt.position.set(lc.x, 6.65, lc.z);
    root.add(pt);

    const beamMat = new THREE.MeshBasicMaterial({
      color: lc.color,
      alphaMap: beamAlphaTex,
      transparent: true,
      opacity: 0.025,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(coneGeo, beamMat);
    beam.position.set(lc.x, 3.6, lc.z);
    root.add(beam);

    if (lc.flicker) {
      flickerLight = pt;
      flickerBeam = beam;
      flickerLampMat = bulbMat;
    }
  }

  // 6. Floating Airborne Dust Motes Illuminated by Skylights & Flashlight
  const dustCount = isCompactGpu ? 280 : 420;
  const dustPos = new Float32Array(dustCount * 3);
  const dustVelocities = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 44;
    dustPos[i * 3 + 1] = 0.25 + Math.random() * 6.5;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    dustVelocities[i * 3] = (Math.random() - 0.5) * 0.16;
    dustVelocities[i * 3 + 1] = (Math.random() - 0.5) * 0.07;
    dustVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.16;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.09,
    map: mats.dustSpriteTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xe6dcc8,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  root.add(dustPoints);

  function updateAtmosphere(elapsed: number, dt: number) {
    if (flickerLight && flickerBeam && flickerLampMat) {
      const pulse = Math.sin(elapsed * 31) * Math.sin(elapsed * 7.7);
      const factor = pulse > 0.68 ? 0.18 : 0.9 + Math.sin(elapsed * 4.5) * 0.1;
      flickerLight.intensity = 14.5 * factor;
      (flickerBeam.material as THREE.MeshBasicMaterial).opacity = 0.025 * factor;
      flickerLampMat.color.setHex(0xff9130).multiplyScalar(0.32 + 0.68 * factor);
    }

    const attr = dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < dustCount; i++) {
      const i3 = i * 3;
      arr[i3] += dustVelocities[i3] * dt;
      arr[i3 + 1] += dustVelocities[i3 + 1] * dt;
      arr[i3 + 2] += dustVelocities[i3 + 2] * dt;
      if (arr[i3] > 22) arr[i3] = -22;
      if (arr[i3] < -22) arr[i3] = 22;
      if (arr[i3 + 1] > 6.8) arr[i3 + 1] = 0.25;
      if (arr[i3 + 1] < 0.25) arr[i3 + 1] = 6.8;
      if (arr[i3 + 2] > 22) arr[i3 + 2] = -22;
      if (arr[i3 + 2] < -22) arr[i3 + 2] = 22;
    }
    attr.needsUpdate = true;
  }

  return {
    root,
    flickerLight,
    flickerBeam,
    flickerLampMat,
    dustPoints,
    dustVelocities,
    updateAtmosphere,
  };
}
