import * as THREE from 'three';
import { ProceduralMaterialLibrary } from './materials';
import { OperatorLoadout, WeaponAttachments, WeaponId } from './types';

export interface WeaponBuildResult {
  group: THREE.Group;
  muzzleTip: THREE.Object3D;
  flashlightAnchor: THREE.Object3D;
  laserAnchor: THREE.Object3D;
  slideOrBolt: THREE.Object3D;
  magMesh: THREE.Object3D;
}

export function buildWeaponModel(
  weaponId: WeaponId,
  attachments: WeaponAttachments,
  mats: ProceduralMaterialLibrary,
): WeaponBuildResult {
  const group = new THREE.Group();
  const bodyMat = mats.getWeaponCamoMaterial(attachments.camo, 0.76, 0.32);
  const darkSteelMat = mats.weaponMetalMat;
  const polymerMat = mats.weaponPolymerMat;
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb9964e, metalness: 0.9, roughness: 0.22 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x16332c,
    metalness: 0.35,
    roughness: 0.08,
    transparent: true,
    opacity: 0.58,
  });
  const emitterRedMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });

  const muzzleTip = new THREE.Object3D();
  const flashlightAnchor = new THREE.Object3D();
  const laserAnchor = new THREE.Object3D();
  let slideOrBolt: THREE.Object3D = new THREE.Object3D();
  let magMesh: THREE.Object3D = new THREE.Object3D();

  if (weaponId === 'm4a1') {
    // 1. Upper & Lower Forged Receiver + Brass Deflector & Forward Assist
    const lowerReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.052, 0.22), bodyMat);
    lowerReceiver.position.set(0, 0, 0.02);
    group.add(lowerReceiver);

    const upperReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.23), bodyMat);
    upperReceiver.position.set(0, 0.044, 0.015);
    group.add(upperReceiver);

    // Charging handle + latch + forward assist + brass deflector
    const chargingHandle = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.012, 0.024), darkSteelMat);
    chargingHandle.position.set(0, 0.06, 0.132);
    group.add(chargingHandle);

    const brassDeflector = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, 0.024), bodyMat);
    brassDeflector.position.set(0.024, 0.044, 0.055);
    brassDeflector.rotation.y = 0.35;
    group.add(brassDeflector);

    const fireSelector = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.052, 8), darkSteelMat);
    fireSelector.rotation.z = Math.PI / 2;
    fireSelector.position.set(0, 0.008, 0.075);
    group.add(fireSelector);

    // Top Picatinny Rail + notched ribs
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.01, 0.44), darkSteelMat);
    topRail.position.set(0, 0.068, -0.09);
    group.add(topRail);

    const railToothGeo = new THREE.BoxGeometry(0.025, 0.005, 0.01);
    const toothCount = 20;
    const railTeeth = new THREE.InstancedMesh(railToothGeo, darkSteelMat, toothCount);
    const dummyMat = new THREE.Matrix4();
    for (let i = 0; i < toothCount; i++) {
      dummyMat.makeTranslation(0, 0.074, 0.11 - i * 0.021);
      railTeeth.setMatrixAt(i, dummyMat);
    }
    railTeeth.instanceMatrix.needsUpdate = true;
    group.add(railTeeth);

    // Bolt Carrier + visible brass round in ejection port
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, 0.075), darkSteelMat);
    bolt.position.set(0.014, 0.044, 0.005);
    group.add(bolt);
    slideOrBolt = bolt;

    // 2. Quad-Rail M-LOK Handguard + Angled Foregrip + Rail Covers
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.048, 0.24), bodyMat);
    handguard.position.set(0, 0.04, -0.22);
    group.add(handguard);

    const sideCoverL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.02, 0.14), polymerMat);
    sideCoverL.position.set(-0.025, 0.04, -0.21);
    group.add(sideCoverL);

    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.068, 0.032), polymerMat);
    foregrip.position.set(0, -0.014, -0.24);
    foregrip.rotation.x = 0.24;
    group.add(foregrip);

    // Barrel + Gas Block + Fluted Suppressor + Flip-up Front Sight
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.011, 0.34, 14), darkSteelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.042, -0.34);
    group.add(barrel);

    const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.028), darkSteelMat);
    gasBlock.position.set(0, 0.046, -0.36);
    group.add(gasBlock);

    const frontBuis = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.024), darkSteelMat);
    frontBuis.position.set(0, 0.08, -0.31);
    group.add(frontBuis);

    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.016, 0.095, 16), darkSteelMat);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.042, -0.51);
    group.add(suppressor);

    const supCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.018, 16), brassMat);
    supCollar.rotation.x = Math.PI / 2;
    supCollar.position.set(0, 0.042, -0.465);
    group.add(supCollar);

    muzzleTip.position.set(0, 0.042, -0.562);
    group.add(muzzleTip);

    // 3. SOPMOD Buttstock + Buffer Tube + Sling Swivel
    const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.19, 12), darkSteelMat);
    bufferTube.rotation.x = Math.PI / 2;
    bufferTube.position.set(0, 0.036, 0.21);
    group.add(bufferTube);

    const stockBody = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.096, 0.17), polymerMat);
    stockBody.position.set(0, 0.012, 0.25);
    group.add(stockBody);

    // 4. Pistol Grip, Trigger & Guard
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.106, 0.042), polymerMat);
    grip.position.set(0, -0.064, 0.095);
    grip.rotation.x = 0.28;
    group.add(grip);

    const triggerGuard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.058), darkSteelMat);
    triggerGuard.position.set(0, -0.034, 0.048);
    group.add(triggerGuard);

    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.022, 0.008), darkSteelMat);
    trigger.position.set(0, -0.02, 0.055);
    trigger.rotation.x = 0.22;
    group.add(trigger);

    // 5. Ribbed Curved 30rd PMAG Magazine
    const magGroup = new THREE.Group();
    const magUpper = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.095, 0.064), polymerMat);
    magUpper.position.set(0, -0.068, -0.038);
    magGroup.add(magUpper);
    const magLower = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.08, 0.062), polymerMat);
    magLower.position.set(0, -0.145, -0.052);
    magLower.rotation.x = -0.18;
    magGroup.add(magLower);
    const magFloor = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.012, 0.066), darkSteelMat);
    magFloor.position.set(0, -0.184, -0.059);
    magFloor.rotation.x = -0.18;
    magGroup.add(magFloor);
    group.add(magGroup);
    magMesh = magGroup;

    // 6. Selectable See-Through Optic
    if (attachments.optic === 'holographic') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.072), darkSteelMat);
      base.position.set(0, 0.076, 0.01);
      group.add(base);
      const hoodLeft = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.068), darkSteelMat);
      hoodLeft.position.set(-0.019, 0.098, 0.01);
      group.add(hoodLeft);
      const hoodRight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.068), darkSteelMat);
      hoodRight.position.set(0.019, 0.098, 0.01);
      group.add(hoodRight);
      const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.006, 0.068), darkSteelMat);
      hoodTop.position.set(0, 0.116, 0.01);
      group.add(hoodTop);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.028), lensMat);
      glass.position.set(0, 0.098, 0.01);
      group.add(glass);
      const reticleRing = new THREE.Mesh(new THREE.RingGeometry(0.0045, 0.006, 18), emitterRedMat);
      reticleRing.position.set(0, 0.098, 0.008);
      group.add(reticleRing);
      const reticleDot = new THREE.Mesh(new THREE.CircleGeometry(0.0013, 10), emitterRedMat);
      reticleDot.position.set(0, 0.098, 0.008);
      group.add(reticleDot);
    } else {
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.016, 0.038), darkSteelMat);
      mount.position.set(0, 0.078, 0.01);
      group.add(mount);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0x121417,
        metalness: 0.88,
        roughness: 0.24,
        side: THREE.DoubleSide,
      });
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.056, 18, 1, true), tubeMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, 0.1, 0.01);
      group.add(tube);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.015, 16), lensMat);
      glass.position.set(0, 0.1, 0.01);
      group.add(glass);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 10), emitterRedMat);
      dot.position.set(0, 0.1, 0.008);
      group.add(dot);
    }

    // 7. Tactical Flashlight (Right Rail)
    if (attachments.flashlight) {
      const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.115, 12), darkSteelMat);
      torch.rotation.x = Math.PI / 2;
      torch.position.set(0.034, 0.04, -0.28);
      group.add(torch);
      const bezel = new THREE.Mesh(
        new THREE.CircleGeometry(0.012, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff5dc }),
      );
      bezel.rotation.y = Math.PI;
      bezel.position.set(0.034, 0.04, -0.338);
      group.add(bezel);
      flashlightAnchor.position.set(0.034, 0.04, -0.342);
      group.add(flashlightAnchor);
    }

    // 8. PEQ-15 Green Laser Module (Top/Left Front Rail)
    if (attachments.laser) {
      const peq = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.022, 0.075), polymerMat);
      peq.position.set(-0.024, 0.068, -0.27);
      group.add(peq);
      const emitter = new THREE.Mesh(
        new THREE.CircleGeometry(0.004, 10),
        new THREE.MeshBasicMaterial({ color: 0x22ff66 }),
      );
      emitter.rotation.y = Math.PI;
      emitter.position.set(-0.024, 0.068, -0.308);
      group.add(emitter);
      laserAnchor.position.set(-0.024, 0.068, -0.31);
      group.add(laserAnchor);
    }
  } else {
    // GLOCK 17 TACTICAL
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.026, 0.185), polymerMat);
    frame.position.set(0, 0, -0.02);
    group.add(frame);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.106, 0.044), polymerMat);
    grip.position.set(0, -0.056, 0.042);
    grip.rotation.x = 0.26;
    group.add(grip);

    const slideGroup = new THREE.Group();
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.195), bodyMat);
    slide.position.set(0, 0.026, -0.02);
    slideGroup.add(slide);

    const barrelHood = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.01, 0.038), darkSteelMat);
    barrelHood.position.set(0, 0.038, -0.032);
    slideGroup.add(barrelHood);

    // Slide serrations
    const serrGeo = new THREE.BoxGeometry(0.03, 0.018, 0.003);
    const serrations = new THREE.InstancedMesh(serrGeo, darkSteelMat, 6);
    const dMat = new THREE.Matrix4();
    for (let s = 0; s < 6; s++) {
      dMat.makeTranslation(0, 0.026, 0.052 - s * 0.007);
      serrations.setMatrixAt(s, dMat);
    }
    serrations.instanceMatrix.needsUpdate = true;
    slideGroup.add(serrations);

    group.add(slideGroup);
    slideOrBolt = slideGroup;

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.04, 12), darkSteelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.024, -0.125);
    group.add(barrel);
    muzzleTip.position.set(0, 0.024, -0.148);
    group.add(muzzleTip);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.022, 0.038), darkSteelMat);
    mag.position.set(0, -0.108, 0.055);
    group.add(mag);
    magMesh = mag;

    // Micro Red Dot / Holographic Reflex on Slide + Tritium Front Sight
    const tritiumMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.008, 0.008), tritiumMat);
    frontPost.position.set(0, 0.043, -0.108);
    group.add(frontPost);

    const rdsHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, attachments.optic === 'holographic' ? 0.022 : 0.018, 0.036),
      darkSteelMat,
    );
    rdsHousing.position.set(0, 0.048, 0.035);
    group.add(rdsHousing);
    const rdsLens = new THREE.Mesh(new THREE.PlaneGeometry(0.019, 0.014), lensMat);
    rdsLens.position.set(0, 0.05, 0.035);
    group.add(rdsLens);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0012, 8), emitterRedMat);
    dot.position.set(0, 0.05, 0.034);
    group.add(dot);

    if (attachments.flashlight) {
      const x300 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.072), darkSteelMat);
      x300.position.set(0, -0.02, -0.088);
      group.add(x300);
      flashlightAnchor.position.set(0, -0.02, -0.126);
      group.add(flashlightAnchor);
    }
    if (attachments.laser) {
      const lBox = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.044), polymerMat);
      lBox.position.set(-0.018, -0.015, -0.075);
      group.add(lBox);
      laserAnchor.position.set(-0.018, -0.015, -0.098);
      group.add(laserAnchor);
    }
  }

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group, muzzleTip, flashlightAnchor, laserAnchor, slideOrBolt, magMesh };
}

export interface OperatorBuildResult {
  group: THREE.Group;
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  nvgPivot: THREE.Group;
  weaponMount: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  leftLegGroup: THREE.Group;
  rightLegGroup: THREE.Group;
  headHitMesh: THREE.Mesh;
  bodyHitMesh: THREE.Mesh;
}

export function buildOperatorModel(
  loadout: OperatorLoadout,
  mats: ProceduralMaterialLibrary,
  isEnemyBot: boolean,
): OperatorBuildResult {
  const group = new THREE.Group();

  const uniformMat = mats.getUniformMaterial(loadout.uniform);
  const rigColor = isEnemyBot
    ? 0x3b2725
    : loadout.uniform === 'black'
      ? 0x16181c
      : loadout.uniform === 'multicam'
        ? 0x4b4634
        : 0x343940;
  const rigMat = new THREE.MeshStandardMaterial({ color: rigColor, roughness: 0.78, metalness: 0.1 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.65, metalness: 0.15 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8b6a56, roughness: 0.72, metalness: 0.02 });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: isEnemyBot ? 0x2b1d1b : 0x22262b,
    roughness: 0.48,
    metalness: 0.22,
  });
  const nvgMetalMat = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.3, metalness: 0.85 });
  const nvgLensMat = new THREE.MeshStandardMaterial({
    color: isEnemyBot ? 0xff3b2f : 0x10b981,
    emissive: isEnemyBot ? 0x991b1b : 0x059669,
    emissiveIntensity: 1.45,
    roughness: 0.15,
    metalness: 0.2,
  });

  // Articulated Hip-Pivoted Legs & Tactical Boots (supports realistic walk stride)
  const legGeo = new THREE.CylinderGeometry(0.088, 0.072, 0.78, 12);
  const bootGeo = new THREE.BoxGeometry(0.125, 0.145, 0.25);
  const kneePadGeo = new THREE.BoxGeometry(0.11, 0.12, 0.06);

  const leftLegGroup = new THREE.Group();
  leftLegGroup.position.set(-0.125, 0.82, 0);
  const leftLeg = new THREE.Mesh(legGeo, uniformMat);
  leftLeg.position.set(0, -0.38, 0);
  leftLegGroup.add(leftLeg);
  const leftBoot = new THREE.Mesh(bootGeo, bootMat);
  leftBoot.position.set(0, -0.75, -0.03);
  leftLegGroup.add(leftBoot);
  const lk = new THREE.Mesh(kneePadGeo, bootMat);
  lk.position.set(0, -0.36, -0.075);
  leftLegGroup.add(lk);
  group.add(leftLegGroup);

  const rightLegGroup = new THREE.Group();
  rightLegGroup.position.set(0.125, 0.82, 0);
  const rightLeg = new THREE.Mesh(legGeo, uniformMat);
  rightLeg.position.set(0, -0.38, 0);
  rightLegGroup.add(rightLeg);
  const rightBoot = new THREE.Mesh(bootGeo, bootMat);
  rightBoot.position.set(0, -0.75, -0.03);
  rightLegGroup.add(rightBoot);
  const rk = new THREE.Mesh(kneePadGeo, bootMat);
  rk.position.set(0, -0.36, -0.075);
  rightLegGroup.add(rk);
  const dropHolster = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.17, 0.11), bootMat);
  dropHolster.position.set(0.095, -0.16, -0.02);
  rightLegGroup.add(dropHolster);
  group.add(rightLegGroup);

  // Pelvis & Tactical Battle Belt + Dump Pouch
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.16, 0.24), uniformMat);
  pelvis.position.set(0, 0.84, 0);
  group.add(pelvis);

  const battleBelt = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.075, 0.27), bootMat);
  battleBelt.position.set(0, 0.9, 0);
  group.add(battleBelt);

  const dumpPouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.09), rigMat);
  dumpPouch.position.set(-0.08, 0.8, 0.15);
  group.add(dumpPouch);

  // Torso Group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.88, 0);
  group.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.54, 0.24), uniformMat);
  torsoMesh.position.set(0, 0.27, 0);
  torsoGroup.add(torsoMesh);

  // Plate Carrier Variants
  const carrierWidth = loadout.plateCarrier === 'heavy' ? 0.36 : loadout.plateCarrier === 'recon' ? 0.32 : 0.3;
  const carrierDepth = loadout.plateCarrier === 'heavy' ? 0.28 : 0.26;
  const plateCarrier = new THREE.Mesh(new THREE.BoxGeometry(carrierWidth, 0.4, carrierDepth), rigMat);
  plateCarrier.position.set(0, 0.29, 0);
  torsoGroup.add(plateCarrier);

  // Hydration Assault Pack + Radio Whip Antenna
  const hydroPack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.11), rigMat);
  hydroPack.position.set(0, 0.3, carrierDepth / 2 + 0.05);
  torsoGroup.add(hydroPack);

  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.12, 0.042), bootMat);
  radio.position.set(-carrierWidth / 2 - 0.02, 0.36, -0.04);
  torsoGroup.add(radio);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.24, 6), bootMat);
  antenna.position.set(-carrierWidth / 2 - 0.02, 0.52, -0.04);
  torsoGroup.add(antenna);

  // Front Triple Magazine Pouches + Admin Chest Pouch
  for (let p = -1; p <= 1; p++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.14, 0.055), rigMat);
    pouch.position.set(p * 0.095, 0.19, -carrierDepth / 2 - 0.024);
    torsoGroup.add(pouch);
  }
  const adminPouch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.085, 0.036), rigMat);
  adminPouch.position.set(0, 0.34, -carrierDepth / 2 - 0.015);
  torsoGroup.add(adminPouch);

  if (loadout.plateCarrier === 'heavy') {
    const shoulderGeo = new THREE.BoxGeometry(0.12, 0.14, 0.18);
    const lPauldron = new THREE.Mesh(shoulderGeo, rigMat);
    lPauldron.position.set(-0.24, 0.46, 0);
    torsoGroup.add(lPauldron);
    const rPauldron = new THREE.Mesh(shoulderGeo, rigMat);
    rPauldron.position.set(0.24, 0.46, 0);
    torsoGroup.add(rPauldron);
  }

  // Chest Bodycam Unit on Operator
  const bodycamBox = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.072, 0.03), bootMat);
  bodycamBox.position.set(-0.08, 0.42, -carrierDepth / 2 - 0.015);
  torsoGroup.add(bodycamBox);

  // Custom Velcro Patch on Chest
  const patchMat = new THREE.MeshStandardMaterial({
    map: mats.getPatchTexture(loadout.patch),
    roughness: 0.7,
    metalness: 0.05,
  });
  const patchMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.012), patchMat);
  patchMesh.position.set(0.08, 0.42, -carrierDepth / 2 - 0.012);
  torsoGroup.add(patchMesh);

  // Arms & Tactical Gloves
  const rightArm = new THREE.Group();
  rightArm.position.set(0.24, 0.47, 0);
  torsoGroup.add(rightArm);
  const rArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.046, 0.46, 10), uniformMat);
  rArmMesh.rotation.x = Math.PI * 0.36;
  rArmMesh.position.set(0, -0.1, -0.17);
  rightArm.add(rArmMesh);
  const rGlove = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), bootMat);
  rGlove.position.set(0, -0.18, -0.35);
  rightArm.add(rGlove);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.24, 0.47, 0);
  torsoGroup.add(leftArm);
  const lArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.046, 0.46, 10), uniformMat);
  lArmMesh.rotation.x = Math.PI * 0.36;
  lArmMesh.rotation.z = -0.35;
  lArmMesh.position.set(0.08, -0.1, -0.19);
  leftArm.add(lArmMesh);
  const lGlove = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), bootMat);
  lGlove.position.set(0.15, -0.16, -0.36);
  leftArm.add(lGlove);

  // Weapon Mount (in operator's hands)
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.12, 0.34, -0.32);
  torsoGroup.add(weaponMount);

  const builtWeapon = buildWeaponModel(
    loadout.activeWeapon,
    loadout.weapons[loadout.activeWeapon],
    mats,
  );
  weaponMount.add(builtWeapon.group);

  // Head & Helmet Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0);
  torsoGroup.add(headGroup);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), skinMat);
  headGroup.add(headSphere);

  // Balaclava / Lower Face Mask
  const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.105, 0.12, 14), bootMat);
  mask.position.set(0, -0.04, -0.005);
  headGroup.add(mask);

  // Tactical Eyewear / Goggles
  const goggles = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.055, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.1, metalness: 0.65 }),
  );
  goggles.position.set(0, 0.02, -0.095);
  headGroup.add(goggles);

  // Helmet / Cap
  if (loadout.helmet === 'cap_comms') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), rigMat);
    cap.position.set(0, 0.025, 0);
    headGroup.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.11), rigMat);
    brim.position.set(0, 0.05, -0.12);
    headGroup.add(brim);
  } else {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.138, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat,
    );
    dome.position.set(0, 0.025, 0);
    headGroup.add(dome);
    // Helmet counterweight battery pack on rear
    const battery = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.052, 0.042), bootMat);
    battery.position.set(0, 0.04, 0.132);
    headGroup.add(battery);
  }

  // Ear Protection Headset
  const earCupGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.032, 12);
  const lEar = new THREE.Mesh(earCupGeo, bootMat);
  lEar.rotation.z = Math.PI / 2;
  lEar.position.set(-0.135, 0.01, 0);
  headGroup.add(lEar);
  const rEar = new THREE.Mesh(earCupGeo, bootMat);
  rEar.rotation.z = Math.PI / 2;
  rEar.position.set(0.135, 0.01, 0);
  headGroup.add(rEar);

  // NVG Mount (flip-down dual tubes)
  const nvgPivot = new THREE.Group();
  nvgPivot.position.set(0, 0.09, -0.13);
  headGroup.add(nvgPivot);

  if (loadout.helmet === 'ops_nvg' || isEnemyBot) {
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 0.03), nvgMetalMat);
    nvgPivot.add(shroud);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.024, 0.03), nvgMetalMat);
    bridge.position.set(0, -0.02, -0.045);
    nvgPivot.add(bridge);

    for (const side of [-0.04, 0.04]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.085, 10), nvgMetalMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(side, -0.02, -0.08);
      nvgPivot.add(tube);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.015, 10), nvgLensMat);
      lens.rotation.y = Math.PI;
      lens.position.set(side, -0.02, -0.124);
      nvgPivot.add(lens);
    }

    nvgPivot.rotation.x = loadout.nvgFlippedDown ? 0.35 : -0.95;
  }

  // Invisible simplified raycast hit volumes on Layer 1 for crisp head vs body hit detection
  const bodyHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 1.38, 0.34),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  bodyHitMesh.position.set(0, 0.72, 0);
  bodyHitMesh.userData = { hitZone: 'body' };
  group.add(bodyHitMesh);

  const headHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  headHitMesh.position.set(0, 1.54, 0);
  headHitMesh.userData = { hitZone: 'head' };
  group.add(headHitMesh);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== bodyHitMesh && obj !== headHitMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    group,
    headGroup,
    torsoGroup,
    nvgPivot,
    weaponMount,
    rightArm,
    leftArm,
    leftLegGroup,
    rightLegGroup,
    headHitMesh,
    bodyHitMesh,
  };
}
