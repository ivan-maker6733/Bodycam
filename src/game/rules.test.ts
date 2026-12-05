import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_AIM_MAX_YAW,
  GLASS_PATCHES,
  PLAYER_SPAWN,
  WAREHOUSE_WALLS,
  computeBallisticDamage,
  computeBulletButtonState,
  computeHeadBob,
  computeJoystickVector,
  computeLocalSceneLuminance,
  computeWeaponSpread,
  createWaveBots,
  getEndlessWaveBotCount,
  hasLineOfSight,
  isPositionOnBrokenGlass,
  raycastWalls,
  resolveCircleMapCollision,
  resolveLeanCameraOffset,
  stepAutoExposure,
  stepBodyInertia,
  stepFreeAimDeadzone,
  stepLeanValue,
  stepRecoil,
  toggleAdsState,
  toggleLeanDirection,
  updateBotTacticalDecision,
} from './rules';
import {
  DEFAULT_LOADOUT,
  } from './rules';
import {
  loadCareerStats,
  loadSavedLoadout,
  recordMatchStats,
  saveLoadout,
} from './storage';

test('player spawn sits in clear open bay with unobstructed forward sightline', () => {
  const spawnCheck = resolveCircleMapCollision(PLAYER_SPAWN.x, PLAYER_SPAWN.z, 0.45);
  assert.equal(spawnCheck.collided, false);

  const forwardHit = raycastWalls(PLAYER_SPAWN.x, 1.5, PLAYER_SPAWN.z, 0, 0, -1, 10);
  assert.equal(forwardHit, null, 'Player spawn should have >=10m open sightline forward');
});

test('circle collision pushes operator cleanly out of concrete pillar', () => {
  const pushed = resolveCircleMapCollision(-6.0, 3.0, 0.42, WAREHOUSE_WALLS);
  assert.equal(pushed.collided, true);
  // Pillar-1 spans X [-6.8, -5.2], Z [2.2, 3.8]
  const outsideX = pushed.x <= -6.8 - 0.41 || pushed.x >= -5.2 + 0.41;
  const outsideZ = pushed.z <= 2.2 - 0.41 || pushed.z >= 3.8 + 0.41;
  assert.equal(outsideX || outsideZ, true);
});

test('line of sight blocks vision through full-height interior concrete wall', () => {
  const clear = hasLineOfSight(0, 1.5, 10, 0, 1.5, 2);
  assert.equal(clear, true);

  // Wall-w-hall sits at X [-12.5, -11.7], Z [-7.7, 7.5], height 5.2
  const blocked = hasLineOfSight(-15, 1.5, 0, -8, 1.5, 0);
  assert.equal(blocked, false);
});

test('ballistics apply headshot multiplier and distance falloff accurately', () => {
  const closeBody = computeBallisticDamage('m4a1', 10, false);
  const closeHead = computeBallisticDamage('m4a1', 10, true);
  const farBody = computeBallisticDamage('m4a1', 42, false);

  assert.ok(closeHead > closeBody * 2);
  assert.ok(farBody < closeBody);
  assert.ok(farBody >= 15);
});

test('green laser tightens hipfire spread and recoil decays smoothly', () => {
  const hipNoLaser = computeWeaponSpread('m4a1', false, false, false);
  const hipWithLaser = computeWeaponSpread('m4a1', false, false, true);
  assert.ok(hipWithLaser < hipNoLaser);

  const decayed = stepRecoil(0.1, -0.05, 0.1);
  assert.ok(decayed.pitch < 0.1 && decayed.pitch > 0);
  assert.ok(Math.abs(decayed.yaw) < 0.05);
});

test('head bob amplitude scales up when sprinting and tightens in ADS', () => {
  const walkBob = computeHeadBob(Math.PI / 2, 1, false, false);
  const sprintBob = computeHeadBob(Math.PI / 2, 1, true, false);
  const adsBob = computeHeadBob(Math.PI / 2, 1, false, true);

  assert.ok(sprintBob.offsetY > walkBob.offsetY);
  assert.ok(adsBob.offsetY < walkBob.offsetY);
});

test('bot AI reacts to gunfire/flashlight, fires after windup, and reloads at 0 ammo', () => {
  const bots = createWaveBots(1);
  const bot = bots[0];
  assert.equal(bot.state, 'patrol');

  // Gunfire alerts bot even without sight
  updateBotTacticalDecision(
    bot,
    {
      playerX: 0,
      playerY: 1.6,
      playerZ: 12,
      playerYaw: 0,
      playerFlashlightOn: false,
      gunfireNoiseTimer: 0.5,
      canSeePlayer: false,
      distToPlayer: 12,
    },
    0.3,
  );
  assert.equal(bot.state, 'investigate');

  // Sight pushes bot into engage and fires after windup + cooldown
  bot.fireCooldown = 0;
  const firstStep = updateBotTacticalDecision(
    bot,
    {
      playerX: 0,
      playerY: 1.6,
      playerZ: 10,
      playerYaw: 0,
      playerFlashlightOn: true,
      gunfireNoiseTimer: 0,
      canSeePlayer: true,
      distToPlayer: 9,
    },
    0.2,
  );
  assert.equal(bot.state, 'engage');
  assert.equal(firstStep.shouldShoot, false);

  const secondStep = updateBotTacticalDecision(
    bot,
    {
      playerX: 0,
      playerY: 1.6,
      playerZ: 10,
      playerYaw: 0,
      playerFlashlightOn: true,
      gunfireNoiseTimer: 0,
      canSeePlayer: true,
      distToPlayer: 9,
    },
    0.4,
  );
  assert.equal(secondStep.shouldShoot, true);

  bot.ammo = 0;
  updateBotTacticalDecision(
    bot,
    {
      playerX: 0,
      playerY: 1.6,
      playerZ: 10,
      playerYaw: 0,
      playerFlashlightOn: true,
      gunfireNoiseTimer: 0,
      canSeePlayer: true,
      distToPlayer: 9,
    },
    0.1,
  );
  assert.equal(bot.state, 'reload');
});

test('tactical Q/E lean toggles cleanly between left, center, and right', () => {
  let target: -1 | 0 | 1 = 0;
  target = toggleLeanDirection(target, -1); // press Q -> lean left
  assert.equal(target, -1);
  target = toggleLeanDirection(target, 1); // press E while left -> switch right
  assert.equal(target, 1);
  target = toggleLeanDirection(target, 1); // press E again -> center
  assert.equal(target, 0);

  const mid = stepLeanValue(0, -1, 0.05);
  assert.ok(mid < 0 && mid > -1);
});

test('lean camera offset tilts bodycam roll accurately and prevents clipping beside walls', () => {
  const openLeanRight = resolveLeanCameraOffset(0, 17.5, 0, 1, 1.45, WAREHOUSE_WALLS);
  assert.ok(openLeanRight.offsetX > 0.4);
  assert.ok(openLeanRight.roll < -0.2);
  assert.ok(openLeanRight.dropY > 0.05);

  const openLeanLeft = resolveLeanCameraOffset(0, 17.5, 0, -1, 1.45, WAREHOUSE_WALLS);
  assert.ok(openLeanLeft.offsetX < -0.4);
  assert.ok(openLeanLeft.roll > 0.2);

  // Standing right next to east perimeter wall (minX = 23.5) and leaning right (+X) clamps offset
  const againstWall = resolveLeanCameraOffset(23.05, 0, 0, 1, 1.45, WAREHOUSE_WALLS);
  assert.ok(againstWall.offsetX < 0.28, 'Camera lean should pull back near walls to avoid clipping');
});

test('free-aim deadzone moves weapon independently before rotating chest camera and centers in ADS', () => {
  // Small mouse turn stays inside deadzone without turning bodyYaw
  const step1 = stepFreeAimDeadzone(0, 0, 0, 0, -0.06, 0.02, 0, 0.016);
  assert.equal(step1.bodyYaw, 0);
  assert.ok(Math.abs(step1.freeYaw - -0.06) < 1e-6);

  // Large turn past FREE_AIM_MAX_YAW spills excess into bodyYaw
  const step2 = stepFreeAimDeadzone(step1.freeYaw, step1.freePitch, 0, 0, -0.2, 0, 0, 0.016);
  assert.equal(step2.freeYaw, -FREE_AIM_MAX_YAW);
  assert.ok(step2.bodyYaw < -0.1);

  // ADS tightens deadzone toward 0
  const adsStep = stepFreeAimDeadzone(0.1, 0.05, 0, 0, 0, 0, 1.0, 0.1);
  assert.ok(Math.abs(adsStep.freeYaw) < 0.03);
});

test('dynamic auto-exposure triggers momentary glare from dark to skylight then adapts down', () => {
  const darkLum = computeLocalSceneLuminance(17.0, 15.0, false, 20);
  const skylightLum = computeLocalSceneLuminance(0, -9.5, false, 20);
  assert.ok(skylightLum > darkLum * 4);

  // Stepping into skylight while adapted to darkness causes high glare
  const flashFrame = stepAutoExposure(1.3, darkLum, skylightLum, 0.05);
  assert.ok(flashFrame.glare > 0.65, 'Entering bright skylight from darkness triggers momentary blinding glare');

  // After 2.5 seconds of adaptation, glare settles down and exposure lowers
  let exp = flashFrame.exposure;
  let adapted = flashFrame.adaptedLum;
  let glare = flashFrame.glare;
  for (let i = 0; i < 50; i++) {
    const next = stepAutoExposure(exp, adapted, skylightLum, 0.05);
    exp = next.exposure;
    adapted = next.adaptedLum;
    glare = next.glare;
  }
  assert.ok(glare < 0.1, 'Eye adaptation reduces glare over time');
  assert.ok(exp < 1.0, 'Adapted exposure lowers in bright skylight');
});

test('broken glass detection and heavy operator inertia behave physically', () => {
  const glass = GLASS_PATCHES[0];
  assert.equal(isPositionOnBrokenGlass(glass.x, glass.z), true);
  assert.equal(isPositionOnBrokenGlass(PLAYER_SPAWN.x, PLAYER_SPAWN.z), false);

  const accel = stepBodyInertia(0, 0, 4, 0, 0.05);
  assert.ok(accel.velX > 0 && accel.velX < 4, 'Acceleration ramps smoothly rather than snapping');

  const decel = stepBodyInertia(4, 0, 0, 0, 0.05);
  assert.ok(decel.velX > 0 && decel.velX < 4, 'Stopping retains physical momentum briefly');
});

test('endless waves scale soldiers continuously and keep spawns collision-free', () => {
  const w1 = createWaveBots(1);
  const w3 = createWaveBots(3);
  const w7 = createWaveBots(7);

  assert.equal(w1.length, getEndlessWaveBotCount(1));
  assert.ok(w3.length > w1.length);
  assert.ok(w7.length > w3.length);
  assert.ok(w7[0].maxHp > w1[0].maxHp);

  for (const bot of w7) {
    const check = resolveCircleMapCollision(bot.x, bot.z, 0.44, WAREHOUSE_WALLS);
    assert.equal(check.collided, false, `Wave 7 bot ${bot.id} spawned unobstructed`);
  }
});

test('ADS toggle persists until tapped again and bullet button reflects missing rounds', () => {
  let ads = false;
  ads = toggleAdsState(ads);
  assert.equal(ads, true);
  ads = toggleAdsState(ads);
  assert.equal(ads, false);

  const full = computeBulletButtonState(30, 30, false);
  assert.equal(full.status, 'full');
  assert.equal(full.missingBullets, 0);

  const missing = computeBulletButtonState(21, 30, false);
  assert.equal(missing.status, 'partial');
  assert.equal(missing.missingBullets, 9);
  assert.ok(missing.fillFraction < 1 && missing.fillFraction > 0.5);

  const empty = computeBulletButtonState(0, 30, false);
  assert.equal(empty.status, 'empty');
  assert.equal(empty.isEmpty, true);
  assert.equal(empty.missingBullets, 30);

  const joy = computeJoystickVector(0, -48, 50);
  assert.ok(joy.moveForward > 0.9);
  assert.equal(joy.sprinting, true);
});

test('offline storage helpers gracefully handle restricted environments and persist career stats', () => {
  // Without window.localStorage in Node, loaders return safe defaults without throwing
  const nodeLoadout = loadSavedLoadout();
  assert.equal(nodeLoadout.activeWeapon, DEFAULT_LOADOUT.activeWeapon);
  const nodeStats = loadCareerStats();
  assert.equal(nodeStats.bestWave, 0);

  // With a mock window.localStorage, loadout and wave/kill records persist accurately
  const store = new Map<string, string>();
  (globalThis as unknown as { window?: { localStorage: Storage } }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    } as Storage,
  };

  try {
    saveLoadout({ ...DEFAULT_LOADOUT, uniform: 'multicam', activeWeapon: 'glock17' });
    const loaded = loadSavedLoadout();
    assert.equal(loaded.uniform, 'multicam');
    assert.equal(loaded.activeWeapon, 'glock17');

    recordMatchStats(1, 0, false, true);
    recordMatchStats(4, 14, true, false);
    const stats = loadCareerStats();
    assert.equal(stats.matchesPlayed, 1);
    assert.equal(stats.bestWave, 4);
    assert.equal(stats.bestKills, 14);
    assert.equal(stats.totalKills, 1);
  } finally {
    delete (globalThis as unknown as { window?: unknown }).window;
  }
});
