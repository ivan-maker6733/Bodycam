export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type UniformPreset = 'black' | 'multicam' | 'urban';
export type HelmetStyle = 'ops_nvg' | 'ballistic' | 'cap_comms';
export type PlateCarrierStyle = 'heavy' | 'slick' | 'recon';
export type PatchInsignia = 'SPECTRE' | 'GHOST-1' | 'TF-141' | 'SHADOW';

export type WeaponId = 'm4a1' | 'glock17';
export type OpticType = 'red_dot' | 'holographic';
export type WeaponCamo = 'obsidian' | 'fde' | 'multicam' | 'urban_gray';
export type BodycamMount = 'chest' | 'helmet';

export interface WeaponAttachments {
  optic: OpticType;
  flashlight: boolean;
  laser: boolean;
  camo: WeaponCamo;
}

export interface OperatorLoadout {
  callsign: string;
  bodycamMount: BodycamMount;
  uniform: UniformPreset;
  helmet: HelmetStyle;
  nvgFlippedDown: boolean;
  plateCarrier: PlateCarrierStyle;
  patch: PatchInsignia;
  activeWeapon: WeaponId;
  weapons: Record<WeaponId, WeaponAttachments>;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  caliber: string;
  fireMode: 'AUTO' | 'SEMI';
  rpm: number;
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  baseDamage: number;
  headshotMult: number;
  rangeFalloffStart: number;
  recoilPitch: number;
  recoilYaw: number;
  hipSpread: number;
  adsSpread: number;
  adsFov: number;
}

export type BotBehaviorState = 'patrol' | 'investigate' | 'engage' | 'cover' | 'reload';
export type BotArchetype = 'patrol_rifleman' | 'flanker_rusher' | 'heavy_anchor';

export interface WallBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  kind: 'perimeter' | 'wall' | 'pillar' | 'cover' | 'crate';
}

export interface BotData {
  id: string;
  archetype: BotArchetype;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  deathTimer: number;
  state: BotBehaviorState;
  alertLevel: number;
  ammo: number;
  reloadTimer: number;
  fireCooldown: number;
  windupTimer: number;
  stateTimer: number;
  patrolIndex: number;
  waypoints: Array<{ x: number; z: number }>;
  targetPos: { x: number; z: number } | null;
  lastKnownPlayerPos: { x: number; z: number } | null;
  hitFlashTimer: number;
  gaitPhase?: number;
  waveScale?: number;
}

export interface GlassPatch {
  x: number;
  z: number;
  radius: number;
}

export interface HudSnapshot {
  hp: number;
  stamina: number;
  weaponId: WeaponId;
  weaponName: string;
  fireMode: 'AUTO' | 'SEMI';
  ammoInMag: number;
  magSize: number;
  ammoReserve: number;
  reloading: boolean;
  reloadProgress: number;
  flashlightOn: boolean;
  laserOn: boolean;
  nvgOn: boolean;
  crouching: boolean;
  sprinting: boolean;
  ads: boolean;
  adsLocked: boolean;
  cantedAds: boolean;
  lean: number;
  bodycamMount: BodycamMount;
  freeAimYaw: number;
  freeAimPitch: number;
  exposure: number;
  glare: number;
  kills: number;
  botsRemaining: number;
  totalBots: number;
  shotsFired: number;
  shotsHit: number;
  elapsedSeconds: number;
  wave: number;
  networkStatus: 'solo' | 'connecting' | 'connected';
  peerCount: number;
  outcome: 'none' | 'victory' | 'kia';
  damageFlash: number;
  hitMarker: 'none' | 'hit' | 'kill';
  alertText: string;
}

export interface RemoteOperatorPayload {
  id: string;
  callsign: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  lean: number;
  crouching: boolean;
  weaponId: WeaponId;
  flashlightOn: boolean;
  laserOn: boolean;
  uniform: UniformPreset;
  helmetNvg: boolean;
  plateCarrier: PlateCarrierStyle;
  patch: PatchInsignia;
  hp: number;
}
