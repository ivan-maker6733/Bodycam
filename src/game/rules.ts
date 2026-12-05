import {
  BotArchetype,
  BotData,
  GlassPatch,
  OperatorLoadout,
  WallBox,
  WeaponId,
  WeaponSpec,
} from './types';

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  m4a1: {
    id: 'm4a1',
    name: 'M4A1 SOPMOD II',
    caliber: '5.56×45mm NATO',
    fireMode: 'AUTO',
    rpm: 740,
    magSize: 30,
    reserveMax: 150,
    reloadTime: 1.85,
    baseDamage: 34,
    headshotMult: 2.35,
    rangeFalloffStart: 22,
    recoilPitch: 0.032,
    recoilYaw: 0.014,
    hipSpread: 0.038,
    adsSpread: 0.004,
    adsFov: 52,
  },
  glock17: {
    id: 'glock17',
    name: 'G17 TACTICAL',
    caliber: '9×19mm Parabellum',
    fireMode: 'SEMI',
    rpm: 420,
    magSize: 17,
    reserveMax: 85,
    reloadTime: 1.35,
    baseDamage: 28,
    headshotMult: 2.15,
    rangeFalloffStart: 14,
    recoilPitch: 0.044,
    recoilYaw: 0.012,
    hipSpread: 0.032,
    adsSpread: 0.006,
    adsFov: 58,
  },
};

export const DEFAULT_LOADOUT: OperatorLoadout = {
  callsign: 'SPECTRE-04',
  bodycamMount: 'chest',
  uniform: 'black',
  helmet: 'ops_nvg',
  nvgFlippedDown: false,
  plateCarrier: 'heavy',
  patch: 'SPECTRE',
  activeWeapon: 'm4a1',
  weapons: {
    m4a1: {
      optic: 'holographic',
      flashlight: true,
      laser: true,
      camo: 'obsidian',
    },
    glock17: {
      optic: 'red_dot',
      flashlight: true,
      laser: false,
      camo: 'fde',
    },
  },
};

export const MAP_HALF_W = 24;
export const MAP_HALF_D = 24;
export const PLAYER_RADIUS = 0.42;

/**
 * Closed CQB abandoned warehouse layout (48m x 48m).
 * All corridors are >= 3.2m wide; player spawns at (0, 17.5) facing north (-Z)
 * into a wide open loading bay with clear sightlines to lit cover & pillars.
 */
export const WAREHOUSE_WALLS: WallBox[] = [
  // Outer reinforced concrete perimeter
  { id: 'perim-n', minX: -24.5, maxX: 24.5, minZ: -24.5, maxZ: -23.5, height: 7.5, kind: 'perimeter' },
  { id: 'perim-s', minX: -24.5, maxX: 24.5, minZ: 23.5, maxZ: 24.5, height: 7.5, kind: 'perimeter' },
  { id: 'perim-w', minX: -24.5, maxX: -23.5, minZ: -24, maxZ: 24, height: 7.5, kind: 'perimeter' },
  { id: 'perim-e', minX: 23.5, maxX: 24.5, minZ: -24, maxZ: 24, height: 7.5, kind: 'perimeter' },

  // Interior partition walls (creating CQB rooms, hallways & 3.5m+ doorways)
  { id: 'wall-nw-1', minX: -23.5, maxX: -11, minZ: -8.5, maxZ: -7.7, height: 5.2, kind: 'wall' },
  { id: 'wall-nw-2', minX: -7.2, maxX: -5.5, minZ: -8.5, maxZ: -7.7, height: 5.2, kind: 'wall' },
  { id: 'wall-w-hall', minX: -12.5, maxX: -11.7, minZ: -7.7, maxZ: 7.5, height: 5.2, kind: 'wall' },

  { id: 'wall-ne-1', minX: 6.5, maxX: 14.5, minZ: -9.5, maxZ: -8.7, height: 5.2, kind: 'wall' },
  { id: 'wall-ne-2', minX: 18.2, maxX: 23.5, minZ: -9.5, maxZ: -8.7, height: 5.2, kind: 'wall' },
  { id: 'wall-e-hall', minX: 12.2, maxX: 13.0, minZ: -4.5, maxZ: 9.0, height: 5.2, kind: 'wall' },

  // Structural steel-concrete columns
  { id: 'pillar-1', minX: -6.8, maxX: -5.2, minZ: 2.2, maxZ: 3.8, height: 7.2, kind: 'pillar' },
  { id: 'pillar-2', minX: 5.2, maxX: 6.8, minZ: 2.2, maxZ: 3.8, height: 7.2, kind: 'pillar' },
  { id: 'pillar-3', minX: -6.8, maxX: -5.2, minZ: -14.8, maxZ: -13.2, height: 7.2, kind: 'pillar' },
  { id: 'pillar-4', minX: 5.2, maxX: 6.8, minZ: -14.8, maxZ: -13.2, height: 7.2, kind: 'pillar' },

  // Waist-high & chest-high tactical concrete barriers / industrial crates
  { id: 'cover-mid-w', minX: -4.2, maxX: -1.4, minZ: 5.6, maxZ: 6.5, height: 1.25, kind: 'cover' },
  { id: 'cover-mid-e', minX: 1.6, maxX: 4.5, minZ: 4.0, maxZ: 4.9, height: 1.25, kind: 'cover' },
  { id: 'cover-center', minX: -1.8, maxX: 1.8, minZ: -2.6, maxZ: -1.4, height: 1.4, kind: 'cover' },
  { id: 'crate-center-stack', minX: -2.2, maxX: -0.4, minZ: -4.4, maxZ: -2.7, height: 2.1, kind: 'crate' },
  { id: 'cover-north-c', minX: -2.8, maxX: 2.8, minZ: -12.6, maxZ: -11.6, height: 1.3, kind: 'cover' },
  { id: 'crate-nw', minX: -19.2, maxX: -16.8, minZ: -16.5, maxZ: -14.2, height: 2.0, kind: 'crate' },
  { id: 'crate-ne', minX: 16.4, maxX: 19.2, minZ: -17.0, maxZ: -14.5, height: 2.2, kind: 'crate' },
  { id: 'cover-w-bay', minX: -19.5, maxX: -16.2, minZ: 2.5, maxZ: 3.5, height: 1.25, kind: 'cover' },
  { id: 'cover-e-bay', minX: 16.0, maxX: 19.5, minZ: 1.8, maxZ: 2.8, height: 1.25, kind: 'cover' },
  { id: 'crate-spawn-flank-w', minX: -9.5, maxX: -7.2, minZ: 13.0, maxZ: 15.2, height: 1.9, kind: 'crate' },
  { id: 'crate-spawn-flank-e', minX: 7.4, maxX: 9.8, minZ: 12.2, maxZ: 14.6, height: 1.9, kind: 'crate' },
];

export const PLAYER_SPAWN = { x: 0, z: 17.5, yaw: 0 };

/**
 * Push a horizontal circle out of all solid AABB walls taller than stepHeight.
 */
export function resolveCircleMapCollision(
  x: number,
  z: number,
  radius: number,
  walls: WallBox[] = WAREHOUSE_WALLS,
  minBlockHeight = 0.6,
): { x: number; z: number; collided: boolean } {
  let nx = x;
  let nz = z;
  let collided = false;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.height < minBlockHeight) continue;

      const closestX = Math.max(w.minX, Math.min(nx, w.maxX));
      const closestZ = Math.max(w.minZ, Math.min(nz, w.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          nx += (dx / dist) * overlap;
          nz += (dz / dist) * overlap;
        } else {
          // Center inside AABB — push out along shallowest axis
          const penLeft = Math.abs(nx - w.minX);
          const penRight = Math.abs(w.maxX - nx);
          const penTop = Math.abs(nz - w.minZ);
          const penBottom = Math.abs(w.maxZ - nz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) nx = w.minX - radius;
          else if (minPen === penRight) nx = w.maxX + radius;
          else if (minPen === penTop) nz = w.minZ - radius;
          else nz = w.maxZ + radius;
        }
      }
    }
  }

  return { x: nx, z: nz, collided };
}

/**
 * Ray-AABB intersection in 3D against warehouse walls.
 * Returns closest hit distance <= maxDist or null.
 */
export function raycastWalls(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  walls: WallBox[] = WAREHOUSE_WALLS,
): { distance: number; wallId: string; nx: number; ny: number; nz: number } | null {
  let closest = maxDist;
  let hit: { distance: number; wallId: string; nx: number; ny: number; nz: number } | null = null;

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const boundsMinY = 0;
    const boundsMaxY = w.height;

    let tmin = 0;
    let tmax = closest;
    let hitNormalX = 0;
    let hitNormalY = 0;
    let hitNormalZ = 0;

    // X slab
    if (Math.abs(dx) < 1e-8) {
      if (ox < w.minX || ox > w.maxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (w.minX - ox) * inv;
      let t2 = (w.maxX - ox) * inv;
      let n = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        n = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitNormalX = n;
        hitNormalY = 0;
        hitNormalZ = 0;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    // Y slab
    if (Math.abs(dy) < 1e-8) {
      if (oy < boundsMinY || oy > boundsMaxY) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (boundsMinY - oy) * inv;
      let t2 = (boundsMaxY - oy) * inv;
      let n = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        n = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitNormalX = 0;
        hitNormalY = n;
        hitNormalZ = 0;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    // Z slab
    if (Math.abs(dz) < 1e-8) {
      if (oz < w.minZ || oz > w.maxZ) continue;
    } else {
      const inv = 1 / dz;
      let t1 = (w.minZ - oz) * inv;
      let t2 = (w.maxZ - oz) * inv;
      let n = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        n = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitNormalX = 0;
        hitNormalY = 0;
        hitNormalZ = n;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    if (tmin > 0.001 && tmin < closest) {
      closest = tmin;
      hit = { distance: tmin, wallId: w.id, nx: hitNormalX, ny: hitNormalY, nz: hitNormalZ };
    }
  }

  return hit;
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  walls: WallBox[] = WAREHOUSE_WALLS,
): boolean {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const vz = z2 - z1;
  const dist = Math.hypot(vx, vy, vz);
  if (dist < 0.05) return true;
  const hit = raycastWalls(x1, y1, z1, vx / dist, vy / dist, vz / dist, dist - 0.05, walls);
  return hit === null;
}

export function computeBallisticDamage(
  weaponId: WeaponId,
  distance: number,
  isHeadshot: boolean,
): number {
  const spec = WEAPON_SPECS[weaponId];
  const over = Math.max(0, distance - spec.rangeFalloffStart);
  const falloff = Math.max(0.45, 1 - over * 0.018);
  const raw = spec.baseDamage * falloff * (isHeadshot ? spec.headshotMult : 1);
  return Math.round(raw);
}

export function computeWeaponSpread(
  weaponId: WeaponId,
  isAds: boolean,
  isMoving: boolean,
  hasLaser: boolean,
): number {
  const spec = WEAPON_SPECS[weaponId];
  let base = isAds ? spec.adsSpread : spec.hipSpread;
  if (hasLaser && !isAds) {
    base *= 0.62; // Green laser tightens hipfire & canted CQB aim
  }
  if (isMoving) {
    base *= isAds ? 1.45 : 1.55;
  }
  return base;
}

export function stepRecoil(
  currentPitch: number,
  currentYaw: number,
  dt: number,
): { pitch: number; yaw: number } {
  const factor = Math.exp(-11.5 * dt);
  return {
    pitch: currentPitch * factor,
    yaw: currentYaw * factor,
  };
}

export function computeHeadBob(
  gaitPhase: number,
  speedRatio: number,
  sprinting: boolean,
  ads: boolean,
): { offsetX: number; offsetY: number; roll: number } {
  const ampScale = ads ? 0.25 : sprinting ? 1.45 : 1.0;
  const weight = Math.min(1, speedRatio);
  const offsetX = Math.cos(gaitPhase * 0.5) * 0.022 * ampScale * weight;
  const offsetY = Math.abs(Math.sin(gaitPhase)) * 0.036 * ampScale * weight;
  const roll = Math.sin(gaitPhase * 0.5) * 0.014 * ampScale * weight;
  return { offsetX, offsetY, roll };
}

export const LEAN_MAX_OFFSET = 0.44;
export const LEAN_MAX_ROLL = 0.24;
export const LEAN_DROP_Y = 0.085;

/**
 * Rainbow Six Siege style tactical lean toggle:
 * pressing Q (-1) or E (+1) leans to that side; pressing the active side again returns to center (0).
 */
export function toggleLeanDirection(currentTarget: -1 | 0 | 1, pressedDir: -1 | 1): -1 | 0 | 1 {
  return currentTarget === pressedDir ? 0 : pressedDir;
}

/**
 * Smooth frame-rate independent exponential damping for lean transitions.
 */
export function stepLeanValue(current: number, target: number, dt: number): number {
  const alpha = 1 - Math.exp(-13.5 * dt);
  const next = current + (target - current) * alpha;
  return Math.abs(next) < 0.001 && target === 0 ? 0 : next;
}

/**
 * Computes lateral world offset, camera roll, and vertical drop for Q/E leaning
 * while raycasting laterally so the leaned camera never clips inside a wall.
 */
export function resolveLeanCameraOffset(
  playerX: number,
  playerZ: number,
  yaw: number,
  leanValue: number,
  eyeY: number,
  walls: WallBox[] = WAREHOUSE_WALLS,
): { offsetX: number; offsetZ: number; effectiveLean: number; roll: number; dropY: number } {
  if (Math.abs(leanValue) < 0.001) {
    return { offsetX: 0, offsetZ: 0, effectiveLean: 0, roll: 0, dropY: 0 };
  }

  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const dirSign = leanValue >= 0 ? 1 : -1;
  const desiredDist = Math.abs(leanValue) * LEAN_MAX_OFFSET;

  // Check wall clearance along lean direction with 0.22m camera near-plane margin
  const wallMargin = 0.22;
  const wallHit = raycastWalls(
    playerX,
    eyeY,
    playerZ,
    rightX * dirSign,
    0,
    rightZ * dirSign,
    desiredDist + wallMargin,
    walls,
  );

  const clampedDist = wallHit ? Math.min(desiredDist, Math.max(0, wallHit.distance - wallMargin)) : desiredDist;
  const effectiveLean = (clampedDist / LEAN_MAX_OFFSET) * dirSign;

  return {
    offsetX: rightX * dirSign * clampedDist,
    offsetZ: rightZ * dirSign * clampedDist,
    effectiveLean,
    roll: -effectiveLean * LEAN_MAX_ROLL,
    dropY: Math.abs(effectiveLean) * LEAN_DROP_Y,
  };
}

/**
 * Shattered glass floor zones around blown-out windows, breach doorways & skylights.
 */
export const GLASS_PATCHES: GlassPatch[] = [
  { x: -9.1, z: -8.0, radius: 2.8 },
  { x: 16.3, z: -9.0, radius: 2.7 },
  { x: 0.0, z: 4.5, radius: 3.1 },
  { x: -16.5, z: 0.2, radius: 2.6 },
  { x: 16.5, z: -0.5, radius: 2.6 },
  { x: -1.2, z: -10.0, radius: 2.9 },
];

export const SKYLIGHT_ZONES: Array<{ x: number; z: number; radius: number; strength: number }> = [
  { x: 0.0, z: -9.5, radius: 5.5, strength: 1.0 },
  { x: -16.5, z: 0.0, radius: 4.8, strength: 0.85 },
];

export function isPositionOnBrokenGlass(
  x: number,
  z: number,
  patches: GlassPatch[] = GLASS_PATCHES,
): boolean {
  for (let i = 0; i < patches.length; i++) {
    const p = patches[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz <= p.radius * p.radius) {
      return true;
    }
  }
  return false;
}

export const FREE_AIM_MAX_YAW = 0.145;
export const FREE_AIM_MAX_PITCH = 0.095;

/**
 * Bodycam Free-Aim deadzone:
 * Weapon angles independently inside an angular deadzone before excess mouse input
 * turns the operator's chest/bodycam orientation. Tightens smoothly to zero in ADS.
 */
export function stepFreeAimDeadzone(
  freeYaw: number,
  freePitch: number,
  bodyYaw: number,
  bodyPitch: number,
  deltaYaw: number,
  deltaPitch: number,
  adsBlend: number,
  dt: number,
): { freeYaw: number; freePitch: number; bodyYaw: number; bodyPitch: number } {
  const maxYaw = FREE_AIM_MAX_YAW * (1 - adsBlend * 0.94);
  const maxPitch = FREE_AIM_MAX_PITCH * (1 - adsBlend * 0.94);

  let nextFreeYaw = freeYaw + deltaYaw;
  let nextBodyYaw = bodyYaw;
  if (nextFreeYaw > maxYaw) {
    nextBodyYaw += nextFreeYaw - maxYaw;
    nextFreeYaw = maxYaw;
  } else if (nextFreeYaw < -maxYaw) {
    nextBodyYaw += nextFreeYaw + maxYaw;
    nextFreeYaw = -maxYaw;
  }

  let nextFreePitch = freePitch + deltaPitch;
  let nextBodyPitch = bodyPitch;
  if (nextFreePitch > maxPitch) {
    nextBodyPitch += nextFreePitch - maxPitch;
    nextFreePitch = maxPitch;
  } else if (nextFreePitch < -maxPitch) {
    nextBodyPitch += nextFreePitch + maxPitch;
    nextFreePitch = -maxPitch;
  }

  // Clamp pitch & gently settle free-aim when transitioning into ADS
  nextBodyPitch = Math.max(-1.32, Math.min(1.32, nextBodyPitch));
  if (adsBlend > 0.2) {
    const settle = Math.exp(-14 * adsBlend * dt);
    nextFreeYaw *= settle;
    nextFreePitch *= settle;
  }

  return {
    freeYaw: nextFreeYaw,
    freePitch: nextFreePitch,
    bodyYaw: nextBodyYaw,
    bodyPitch: nextBodyPitch,
  };
}

/**
 * Estimates perceived luminance (0..1+) from skylight shafts, overhead lamps,
 * and close-range tactical flashlight bounce off concrete walls.
 */
export function computeLocalSceneLuminance(
  x: number,
  z: number,
  flashlightOn: boolean,
  flashlightHitDist: number,
): number {
  let lum = 0.14; // Dark abandoned interior baseline

  for (let i = 0; i < SKYLIGHT_ZONES.length; i++) {
    const sk = SKYLIGHT_ZONES[i];
    const dist = Math.hypot(x - sk.x, z - sk.z);
    if (dist < sk.radius * 1.4) {
      const falloff = Math.max(0, 1 - dist / (sk.radius * 1.4));
      lum += sk.strength * falloff * falloff * 0.95;
    }
  }

  // Harsh point-blank flashlight reflection off close concrete wall
  if (flashlightOn && flashlightHitDist < 3.4) {
    const bounce = Math.max(0, 1 - flashlightHitDist / 3.4);
    lum += bounce * bounce * 0.72;
  }

  return Math.min(1.6, lum);
}

/**
 * Eye-adaptation / camera auto-exposure:
 * Moving from a dark room into harsh skylight causes momentary blinding glare
 * before exposure slowly adapts downward.
 */
export function stepAutoExposure(
  currentExposure: number,
  currentAdaptedLum: number,
  sceneLum: number,
  dt: number,
): { exposure: number; adaptedLum: number; glare: number } {
  // Slow iris/sensor adaptation (~1.5s to dark->bright, ~2.2s bright->dark)
  const adaptSpeed = sceneLum > currentAdaptedLum ? 1.15 : 0.72;
  const alpha = 1 - Math.exp(-adaptSpeed * dt);
  const nextAdapted = currentAdaptedLum + (sceneLum - currentAdaptedLum) * alpha;

  // Target exposure inversely scales with adapted scene luminance
  const targetExposure = Math.max(0.68, Math.min(1.42, 1.38 - nextAdapted * 0.56));
  const expAlpha = 1 - Math.exp(-3.8 * dt);
  const nextExposure = currentExposure + (targetExposure - currentExposure) * expAlpha;

  // Glare spike whenever instantaneous scene brightness exceeds current adapted state
  const overbright = Math.max(0, sceneLum - currentAdaptedLum - 0.12);
  const glare = Math.min(1.0, overbright * 1.55);

  return {
    exposure: nextExposure,
    adaptedLum: nextAdapted,
    glare,
  };
}

/**
 * Heavy operator body inertia (acceleration & deceleration lag for realistic weight).
 */
export function stepBodyInertia(
  velX: number,
  velZ: number,
  targetVx: number,
  targetVz: number,
  dt: number,
): { velX: number; velZ: number } {
  const isStopping = Math.hypot(targetVx, targetVz) < 0.1;
  const rate = isStopping ? 8.5 : 10.5;
  const alpha = 1 - Math.exp(-rate * dt);
  return {
    velX: velX + (targetVx - velX) * alpha,
    velZ: velZ + (targetVz - velZ) * alpha,
  };
}

export function toggleAdsState(currentAdsLocked: boolean): boolean {
  return !currentAdsLocked;
}

export interface BulletButtonState {
  fillFraction: number;
  missingBullets: number;
  isLowAmmo: boolean;
  isEmpty: boolean;
  status: 'reloading' | 'empty' | 'low' | 'partial' | 'full';
}

export function computeBulletButtonState(
  ammoInMag: number,
  magSize: number,
  reloading: boolean,
): BulletButtonState {
  const safeMagSize = Math.max(1, magSize);
  const clamped = Math.max(0, Math.min(safeMagSize, ammoInMag));
  const fillFraction = clamped / safeMagSize;
  const missingBullets = safeMagSize - clamped;
  const isEmpty = clamped === 0;
  const isLowAmmo = clamped > 0 && fillFraction <= 0.25;
  const status: BulletButtonState['status'] = reloading
    ? 'reloading'
    : isEmpty
      ? 'empty'
      : isLowAmmo
        ? 'low'
        : missingBullets > 0
          ? 'partial'
          : 'full';

  return {
    fillFraction,
    missingBullets,
    isLowAmmo,
    isEmpty,
    status,
  };
}

export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
): { moveRight: number; moveForward: number; magnitude: number; sprinting: boolean } {
  const safeMax = Math.max(1, maxRadius);
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    return { moveRight: 0, moveForward: 0, magnitude: 0, sprinting: false };
  }
  const mag = Math.min(1, dist / safeMax);
  const nx = dx / dist;
  const ny = dy / dist;
  const moveRight = nx * mag;
  const moveForward = -ny * mag; // Up drag (negative screen Y) = forward
  const sprinting = mag >= 0.84 && moveForward > 0.38;
  return { moveRight, moveForward, magnitude: mag, sprinting };
}

export function getEndlessWaveBotCount(wave: number): number {
  const w = Math.max(1, Math.floor(wave));
  return Math.min(16, 3 + Math.round(w * 1.4));
}

export function createWaveBots(wave: number): BotData[] {
  const w = Math.max(1, Math.floor(wave));
  const hpScale = 1 + (w - 1) * 0.14;
  const waveScale = Math.min(2.2, 1 + (w - 1) * 0.12);

  const sectorTemplates: Array<{
    archetype: BotArchetype;
    waypoints: Array<{ x: number; z: number }>;
  }> = [
    {
      archetype: 'patrol_rifleman',
      waypoints: [
        { x: -3.2, z: 1.5 },
        { x: 3.4, z: 1.0 },
        { x: 0.2, z: -5.5 },
      ],
    },
    {
      archetype: 'flanker_rusher',
      waypoints: [
        { x: -16.5, z: -3.0 },
        { x: -16.5, z: 6.5 },
        { x: -9.5, z: 8.5 },
      ],
    },
    {
      archetype: 'heavy_anchor',
      waypoints: [
        { x: 0.0, z: -14.8 },
        { x: 4.5, z: -15.5 },
        { x: -4.5, z: -15.5 },
      ],
    },
    {
      archetype: 'patrol_rifleman',
      waypoints: [
        { x: 16.5, z: -3.5 },
        { x: 16.8, z: 6.0 },
        { x: 9.2, z: 7.8 },
      ],
    },
    {
      archetype: 'flanker_rusher',
      waypoints: [
        { x: -14.5, z: -17.5 },
        { x: -8.5, z: -11.5 },
        { x: -17.5, z: -11.5 },
      ],
    },
    {
      archetype: 'heavy_anchor',
      waypoints: [
        { x: 14.8, z: -17.5 },
        { x: 9.0, z: -12.0 },
        { x: 18.2, z: -11.5 },
      ],
    },
    {
      archetype: 'patrol_rifleman',
      waypoints: [
        { x: -8.8, z: -4.5 },
        { x: -3.0, z: -8.2 },
        { x: -9.5, z: 1.5 },
      ],
    },
    {
      archetype: 'flanker_rusher',
      waypoints: [
        { x: 9.2, z: -5.5 },
        { x: 3.4, z: -8.5 },
        { x: 9.5, z: 2.0 },
      ],
    },
  ];

  const count = getEndlessWaveBotCount(w);
  const result: BotData[] = [];

  for (let i = 0; i < count; i++) {
    const tpl = sectorTemplates[i % sectorTemplates.length];
    const squadRing = Math.floor(i / sectorTemplates.length);
    const jx = squadRing === 0 ? 0 : ((i % 2 === 0 ? 1 : -1) * 1.4);
    const jz = squadRing === 0 ? 0 : -squadRing * 1.3;
    const rawSpawn = tpl.waypoints[0];
    const safeSpawn = resolveCircleMapCollision(rawSpawn.x + jx, rawSpawn.z + jz, 0.5, WAREHOUSE_WALLS);

    const archetype: BotArchetype =
      w >= 3 && i % 3 === 2
        ? 'heavy_anchor'
        : w >= 2 && i % 2 === 1
          ? 'flanker_rusher'
          : tpl.archetype;
    const baseHp = archetype === 'heavy_anchor' ? 138 : archetype === 'flanker_rusher' ? 88 : 102;
    const maxHp = Math.round(baseHp * hpScale);

    result.push({
      id: `hostile-w${w}-${i + 1}`,
      archetype,
      x: safeSpawn.x,
      y: 0,
      z: safeSpawn.z,
      yaw: Math.PI,
      hp: maxHp,
      maxHp,
      alive: true,
      deathTimer: 0,
      state: 'patrol',
      alertLevel: w > 1 ? Math.min(0.4, (w - 1) * 0.08) : 0,
      ammo: 24 + Math.min(12, w * 2),
      reloadTimer: 0,
      fireCooldown: Math.max(0.18, 0.42 - (w - 1) * 0.025),
      windupTimer: 0,
      stateTimer: 0,
      patrolIndex: 1 % tpl.waypoints.length,
      waypoints: tpl.waypoints,
      targetPos: tpl.waypoints[1 % tpl.waypoints.length],
      lastKnownPlayerPos: w >= 2 && i % 2 === 0 ? { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z - 4 } : null,
      hitFlashTimer: 0,
      gaitPhase: i * 1.1,
      waveScale,
    });
  }

  return result;
}

export interface BotPerceptionInput {
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  playerFlashlightOn: boolean;
  gunfireNoiseTimer: number;
  canSeePlayer: boolean;
  distToPlayer: number;
}

/**
 * Pure tactical AI decision step:
 * - Patrols waypoints when calm
 * - Alerts & investigates when hearing gunfire (<= 26m) or detecting flashlight cone (<= 17m)
 * - Engages when LoS is clear; retreats to cover/reloads when low ammo or heavy damage
 */
export function updateBotTacticalDecision(
  bot: BotData,
  perception: BotPerceptionInput,
  dt: number,
  walls: WallBox[] = WAREHOUSE_WALLS,
): { shouldShoot: boolean; moveSpeed: number } {
  if (!bot.alive) return { shouldShoot: false, moveSpeed: 0 };

  const difficulty = bot.waveScale ?? 1;

  if (bot.hitFlashTimer > 0) {
    bot.hitFlashTimer = Math.max(0, bot.hitFlashTimer - dt);
  }
  if (bot.fireCooldown > 0) {
    bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
  }

  // Reloading state
  if (bot.state === 'reload') {
    bot.reloadTimer -= dt;
    if (bot.reloadTimer <= 0) {
      bot.ammo = 24;
      bot.state = perception.canSeePlayer ? 'engage' : 'investigate';
    }
    return { shouldShoot: false, moveSpeed: 1.15 };
  }

  // Detect player via sight, gunfire sound, or flashlight beam
  const hearsGunfire = perception.gunfireNoiseTimer > 0 && perception.distToPlayer < 26 + difficulty * 3;
  const seesFlashlight =
    perception.playerFlashlightOn &&
    perception.distToPlayer < 17 &&
    perception.canSeePlayer;

  if (perception.canSeePlayer || hearsGunfire || seesFlashlight) {
    bot.alertLevel = Math.min(1, bot.alertLevel + dt * (perception.canSeePlayer ? 2.8 * difficulty : 1.5));
    bot.lastKnownPlayerPos = { x: perception.playerX, z: perception.playerZ };
  } else {
    bot.alertLevel = Math.max(0, bot.alertLevel - dt * 0.16);
  }

  if (bot.ammo <= 0) {
    bot.state = 'reload';
    bot.reloadTimer = Math.max(1.2, 1.9 / Math.sqrt(difficulty));
    bot.windupTimer = 0;
    return { shouldShoot: false, moveSpeed: 1.5 };
  }

  // Transition logic
  if (perception.canSeePlayer && bot.alertLevel >= 0.35) {
    if (bot.hp < bot.maxHp * 0.32 && bot.state !== 'cover' && bot.stateTimer <= 0) {
      bot.state = 'cover';
      bot.stateTimer = 2.1;
      const awayX = bot.x - (perception.playerX - bot.x);
      const awayZ = bot.z - (perception.playerZ - bot.z);
      const len = Math.hypot(awayX - bot.x, awayZ - bot.z) || 1;
      const clamped = resolveCircleMapCollision(
        bot.x + ((awayX - bot.x) / len) * 3.5,
        bot.z + ((awayZ - bot.z) / len) * 3.5,
        0.45,
        walls,
      );
      bot.targetPos = { x: clamped.x, z: clamped.z };
    } else if (bot.state !== 'cover' || bot.stateTimer <= 0) {
      bot.state = 'engage';
    }
  } else if (bot.lastKnownPlayerPos && bot.alertLevel > 0.25) {
    bot.state = 'investigate';
    bot.targetPos = bot.lastKnownPlayerPos;
  } else {
    bot.state = 'patrol';
    bot.targetPos = bot.waypoints[bot.patrolIndex];
  }

  if (bot.stateTimer > 0) {
    bot.stateTimer -= dt;
  }

  let shouldShoot = false;
  let moveSpeed = 1.65;
  const speedMult = Math.min(1.32, 0.94 + difficulty * 0.08);

  if (bot.state === 'engage') {
    moveSpeed = (bot.archetype === 'flanker_rusher' ? 3.25 : bot.archetype === 'heavy_anchor' ? 1.15 : 2.15) * speedMult;
    if (bot.archetype === 'flanker_rusher' && perception.distToPlayer > 5.5) {
      bot.targetPos = { x: perception.playerX, z: perception.playerZ };
    } else if (perception.distToPlayer < 6.0) {
      const strafeDir = bot.id.endsWith('2') || bot.id.endsWith('4') || bot.id.endsWith('6') ? 1 : -1;
      const toPlayerAngle = Math.atan2(perception.playerX - bot.x, perception.playerZ - bot.z);
      bot.targetPos = {
        x: bot.x + Math.cos(toPlayerAngle) * 2.2 * strafeDir,
        z: bot.z - Math.sin(toPlayerAngle) * 2.2 * strafeDir,
      };
    } else {
      bot.targetPos = null;
    }

    // Windup telegraph before firing — tightens smoothly in later endless waves
    if (bot.fireCooldown <= 0) {
      if (bot.windupTimer <= 0) {
        const baseWindup = bot.archetype === 'flanker_rusher' ? 0.28 : 0.36;
        bot.windupTimer = Math.max(0.14, baseWindup / Math.sqrt(difficulty));
      } else {
        bot.windupTimer -= dt;
        if (bot.windupTimer <= 0) {
          shouldShoot = true;
          bot.ammo -= 1;
          const baseCd = bot.archetype === 'heavy_anchor' ? 0.24 : 0.34;
          bot.fireCooldown = Math.max(0.15, baseCd / Math.sqrt(difficulty));
        }
      }
    }
  } else if (bot.state === 'cover') {
    moveSpeed = 3.1 * speedMult;
    bot.windupTimer = 0;
  } else if (bot.state === 'investigate') {
    moveSpeed = 2.5 * speedMult;
    bot.windupTimer = 0;
  } else {
    moveSpeed = 1.55 * speedMult;
    bot.windupTimer = 0;
  }

  return { shouldShoot, moveSpeed };
}
