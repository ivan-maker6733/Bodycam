import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ProceduralAudioEngine } from './audio';
import { createMaterialLibrary, ProceduralMaterialLibrary } from './materials';
import { recordMatchStats } from './storage';
import {
  buildOperatorModel,
  buildWeaponModel,
  OperatorBuildResult,
  WeaponBuildResult,
} from './models';
import {
  PLAYER_RADIUS,
  PLAYER_SPAWN,
  WAREHOUSE_WALLS,
  WEAPON_SPECS,
  computeBallisticDamage,
  computeHeadBob,
  computeLocalSceneLuminance,
  computeWeaponSpread,
  createWaveBots,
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
  BodycamMount,
  BotData,
  GamePhase,
  HudSnapshot,
  OperatorLoadout,
  RemoteOperatorPayload,
  WeaponId,
} from './types';
import { buildWarehouseEnvironment, WarehouseSceneObjects } from './warehouseMap';

const BodycamFisheyeShader = {
  uniforms: {
    tDiffuse: { value: null },
    tLensDirt: { value: null },
    uTime: { value: 0 },
    uDistortion: { value: 0.165 },
    uGrain: { value: 0.068 },
    uNvg: { value: 0.0 },
    uDamage: { value: 0.0 },
    uGlare: { value: 0.0 },
    uSprintBlur: { value: 0.0 },
    uTurnVel: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tLensDirt;
    uniform float uTime;
    uniform float uDistortion;
    uniform float uGrain;
    uniform float uNvg;
    uniform float uDamage;
    uniform float uGlare;
    uniform float uSprintBlur;
    uniform vec2 uTurnVel;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv * 2.0 - 1.0;
      float r2 = dot(centered, centered);
      vec2 warped = centered * (1.0 + uDistortion * r2);
      vec2 uv = warped * 0.5 + 0.5;

      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        gl_FragColor = vec4(0.006, 0.008, 0.01, 1.0);
        return;
      }

      // Directional bodycam shutter motion blur on rapid turns + radial edge blur when sprinting
      vec2 radialBlur = centered * (uSprintBlur * 0.0085 * r2);
      vec2 blurStep = clamp(uTurnVel, vec2(-0.028), vec2(0.028)) * (0.45 + r2 * 0.65) + radialBlur;
      float ca = (0.0036 + uDamage * 0.0035) * r2;
      vec3 col = vec3(0.0);
      for (int i = -2; i <= 2; i++) {
        float t = float(i) * 0.25;
        vec2 sampleUv = clamp(uv + blurStep * t, 0.0, 1.0);
        float cr = texture2D(tDiffuse, clamp(sampleUv + centered * ca, 0.0, 1.0)).r;
        float cg = texture2D(tDiffuse, sampleUv).g;
        float cb = texture2D(tDiffuse, clamp(sampleUv - centered * ca, 0.0, 1.0)).b;
        col += vec3(cr, cg, cb);
      }
      col *= 0.2;

      // Lens surface smudges, dust specks & micro-scratches illuminated by scene highlights & glare
      float dirt = texture2D(tLensDirt, uv).r;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col += vec3(0.86, 0.90, 0.96) * dirt * (0.075 + lum * 0.19 + uGlare * 0.45);

      // Eye-adaptation blinding glare wash
      col += vec3(0.95, 0.97, 1.0) * (uGlare * 0.34);

      // Digital bodycam CMOS sensor grain
      float n = (rand(uv * 340.0 + vec2(uTime * 19.7, uTime * 31.3)) - 0.5) * uGrain;
      col += n;

      // Optional Night Vision (NVG) phosphor filter
      if (uNvg > 0.5) {
        float nLum = dot(col, vec3(0.299, 0.587, 0.114));
        col = vec3(nLum * 0.26, pow(nLum, 0.8) * 1.48, nLum * 0.32);
      }

      // Organic lens barrel vignette
      float vig = smoothstep(1.38, 0.48, length(centered));
      col *= mix(0.22, 1.0, vig);

      // Visceral hit-flinch crimson edge pulse
      col = mix(col, vec3(0.62, 0.03, 0.03), uDamage * 0.55 * smoothstep(0.26, 1.2, length(centered)));

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scale: number;
}

interface TracerSlot {
  mesh: THREE.Mesh;
  life: number;
}

interface BotVisual {
  data: BotData;
  rig: OperatorBuildResult;
  shadowDisc: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  muzzleFlashTimer: number;
}

interface RemoteVisual {
  payload: RemoteOperatorPayload;
  rig: OperatorBuildResult;
  shadowDisc: THREE.Mesh;
  flashlight: THREE.SpotLight;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _raycaster = new THREE.Raycaster();

export class BodycamEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private isSoftwareGl: boolean;
  private isCompactGpu: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private fisheyePass: ShaderPass | null = null;
  private mats: ProceduralMaterialLibrary;
  private audio: ProceduralAudioEngine;

  private warehouseGroup: WarehouseSceneObjects;
  private barracksGroup: THREE.Group;
  private barracksOperator: OperatorBuildResult | null = null;
  private barracksTurnYaw = Math.PI - 0.35;
  private isDraggingBarracks = false;
  private lastDragX = 0;

  // Player & FPS Weapon Rig
  private playerPos = new THREE.Vector3(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
  private velX = 0;
  private velZ = 0;
  private yaw = PLAYER_SPAWN.yaw;
  private pitch = 0;
  private freeAimYaw = 0;
  private freeAimPitch = 0;
  private turnVelX = 0;
  private turnVelY = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private cameraShake = 0;
  private flinchRoll = 0;
  private flinchPitch = 0;
  private gaitPhase = 0;
  private stepDistAccum = 0;
  private crouchBlend = 0;
  private crouchToggled = false;
  private wasCrouching = false;
  private wasSprinting = false;
  private sprintStopDip = 0;
  private adsBlend = 0;
  private adsToggled = false;
  private leanTarget: -1 | 0 | 1 = 0;
  private leanValue = 0;
  private effectiveLean = 0;
  private weaponKickZ = 0;
  private weaponKickRot = 0;
  private slideKick = 0;
  private swayX = 0;
  private swayY = 0;
  private swayTargetX = 0;
  private swayTargetY = 0;

  // Dynamic Auto-Exposure & Eye Adaptation
  private exposure = 1.15;
  private adaptedLum = 0.24;
  private glareLevel = 0;

  private weaponRigRoot = new THREE.Group();
  private currentFpWeapon: WeaponBuildResult | null = null;
  private flashlightSpot: THREE.SpotLight;
  private flashlightTarget = new THREE.Object3D();
  private muzzleLight: THREE.PointLight;
  private muzzleFlashStar: THREE.Mesh;
  private muzzleFlashTimer = 0;
  private laserLine: THREE.Line;
  private laserDot: THREE.Mesh;

  // Gameplay state (Endless Waves)
  private phase: GamePhase = 'title';
  private loadout: OperatorLoadout;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onPhaseChange: (phase: GamePhase) => void;

  private hp = 100;
  private stamina = 100;
  private activeWeapon: WeaponId = 'm4a1';
  private ammoState: Record<WeaponId, { mag: number; reserve: number }> = {
    m4a1: { mag: 30, reserve: 150 },
    glock17: { mag: 17, reserve: 85 },
  };
  private reloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private flashlightOn = true;
  private laserOn = true;
  private nvgOn = false;
  private kills = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private elapsedSeconds = 0;
  private wave = 1;
  private outcome: 'none' | 'victory' | 'kia' = 'none';
  private gunfireNoiseTimer = 0;
  private damageFlash = 0;
  private hitMarker: 'none' | 'hit' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private alertText = '';
  private alertTimer = 0;
  private hitstopTimer = 0;

  // Keyboard, Mouse & iPad Touch Input state
  private keys = new Set<string>();
  private mouseLeftDown = false;
  private mouseLeftJustPressed = false;
  private mouseRightDown = false;
  private touchMoveRight = 0;
  private touchMoveForward = 0;
  private touchSprinting = false;
  private touchFireDown = false;

  // Bots & Remote Players
  private botVisuals: BotVisual[] = [];
  private remoteVisuals = new Map<string, RemoteVisual>();
  private ws: WebSocket | null = null;
  private networkStatus: 'solo' | 'connecting' | 'connected' = 'solo';
  private netSyncTimer = 0;

  // Pooled VFX (Sparks/Debris InstancedMesh, Volumetric Smoke Points, Blood Mist Points, Wall/Floor Decals, Tracers)
  private particlePool: ParticleSlot[] = [];
  private particleInstanced: THREE.InstancedMesh;
  private smokePool: ParticleSlot[] = [];
  private smokePoints: THREE.Points;
  private bloodPool: ParticleSlot[] = [];
  private bloodPoints: THREE.Points;
  private decals: THREE.Mesh[] = [];
  private decalCursor = 0;
  private tracers: TracerSlot[] = [];

  // Loop handles
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private hudEmitAccum = 0;
  private barracksSpinAngle = 0;

  constructor(
    container: HTMLElement,
    initialLoadout: OperatorLoadout,
    onHudUpdate: (hud: HudSnapshot) => void,
    onPhaseChange: (phase: GamePhase) => void,
  ) {
    this.container = container;
    this.loadout = structuredClone(initialLoadout);
    this.activeWeapon = initialLoadout.activeWeapon;
    this.flashlightOn = initialLoadout.weapons[this.activeWeapon].flashlight;
    this.laserOn = initialLoadout.weapons[this.activeWeapon].laser;
    this.nvgOn = initialLoadout.nvgFlippedDown;
    this.onHudUpdate = onHudUpdate;
    this.onPhaseChange = onPhaseChange;

    this.audio = new ProceduralAudioEngine();

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.isCompactGpu =
      navigator.maxTouchPoints > 1 ||
      /iPad|iPhone|iPod|Android/i.test(navigator.userAgent);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isCompactGpu,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    const maxDpr = this.isSoftwareGl ? 1 : this.isCompactGpu ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'bodycam-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0e12);
    this.scene.fog = new THREE.FogExp2(0x0b0e12, 0.028);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(78, w / h, 0.05, 110);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.mats = createMaterialLibrary(this.renderer);

    // Post-processing on GPU (optimized half-res bloom on iPad/touch GPU; direct render on SwiftShader)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomVec = this.isCompactGpu
        ? new THREE.Vector2(Math.max(128, w >> 1), Math.max(128, h >> 1))
        : new THREE.Vector2(w, h);
      this.bloomPass = new UnrealBloomPass(bloomVec, 0.36, 0.54, 0.83);
      this.composer.addPass(this.bloomPass);
      this.fisheyePass = new ShaderPass(BodycamFisheyeShader);
      this.fisheyePass.uniforms.tLensDirt.value = this.mats.lensDirtTex;
      this.composer.addPass(this.fisheyePass);
    }

    this.warehouseGroup = buildWarehouseEnvironment(this.mats, this.isSoftwareGl, this.isCompactGpu);
    this.scene.add(this.warehouseGroup.root);

    this.barracksGroup = new THREE.Group();
    this.setupBarracksStage();
    this.scene.add(this.barracksGroup);

    // First-Person Weapon Rig & High-Lumen Flashlight attached to Camera
    this.weaponRigRoot.rotation.order = 'YXZ';
    this.camera.add(this.weaponRigRoot);
    this.flashlightSpot = new THREE.SpotLight(0xfff4df, 48, 35, Math.PI / 5.5, 0.38, 1.32);
    if (!this.isSoftwareGl) {
      this.flashlightSpot.castShadow = true;
      const spotShadowSize = this.isCompactGpu ? 512 : 1024;
      this.flashlightSpot.shadow.mapSize.set(spotShadowSize, spotShadowSize);
      this.flashlightSpot.shadow.camera.near = 0.2;
      this.flashlightSpot.shadow.camera.far = 32;
      this.flashlightSpot.shadow.bias = -0.0005;
      this.flashlightSpot.shadow.normalBias = 0.02;
    }
    this.flashlightTarget.position.set(0, 0, -10);
    this.camera.add(this.flashlightSpot);
    this.camera.add(this.flashlightTarget);
    this.flashlightSpot.target = this.flashlightTarget;

    this.muzzleLight = new THREE.PointLight(0xffaa44, 0, 15, 1.75);
    this.muzzleLight.position.set(0, 0, -0.95);
    this.camera.add(this.muzzleLight);

    this.muzzleFlashStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.044, 0),
      new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.muzzleFlashStar.scale.set(1, 1, 2.2);
    this.muzzleFlashStar.visible = false;
    this.weaponRigRoot.add(this.muzzleFlashStar);

    // Green Tactical Laser Beam + Impact Dot
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 0, -15),
    ]);
    this.laserLine = new THREE.Line(
      laserGeo,
      new THREE.LineBasicMaterial({ color: 0x22ff66, transparent: true, opacity: 0.65 }),
    );
    this.laserLine.frustumCulled = false;
    this.scene.add(this.laserLine);

    this.laserDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x55ff88 }),
    );
    this.scene.add(this.laserDot);

    // Pooled Spark / Debris InstancedMesh
    const partCount = this.isCompactGpu ? 64 : 96;
    for (let i = 0; i < partCount; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        gravity: 9.5,
        scale: 1,
      });
    }
    this.particleInstanced = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.045, 0.045, 0.045),
      new THREE.MeshBasicMaterial({ color: 0xffb84d }),
      partCount,
    );
    this.particleInstanced.frustumCulled = false;
    this.scene.add(this.particleInstanced);

    // Pooled Volumetric Muzzle & Impact Smoke Points
    const smokeCount = this.isCompactGpu ? 44 : 72;
    const smokePositions = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      smokePositions[i * 3 + 1] = -80;
      this.smokePool.push({
        active: false,
        x: 0,
        y: -80,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.75,
        gravity: -0.45,
        scale: 1,
      });
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
    this.smokePoints = new THREE.Points(
      smokeGeo,
      new THREE.PointsMaterial({
        size: 0.48,
        map: this.mats.smokeSpriteTex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        color: 0xd1d5db,
      }),
    );
    this.smokePoints.frustumCulled = false;
    this.scene.add(this.smokePoints);

    // Pooled Visceral Blood Mist Points
    const bloodCount = this.isCompactGpu ? 40 : 64;
    const bloodPositions = new Float32Array(bloodCount * 3);
    for (let i = 0; i < bloodCount; i++) {
      bloodPositions[i * 3 + 1] = -80;
      this.bloodPool.push({
        active: false,
        x: 0,
        y: -80,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.45,
        gravity: 7.5,
        scale: 1,
      });
    }
    const bloodGeo = new THREE.BufferGeometry();
    bloodGeo.setAttribute('position', new THREE.BufferAttribute(bloodPositions, 3));
    this.bloodPoints = new THREE.Points(
      bloodGeo,
      new THREE.PointsMaterial({
        size: 0.24,
        map: this.mats.bloodSpriteTex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        color: 0x991b1b,
      }),
    );
    this.bloodPoints.frustumCulled = false;
    this.scene.add(this.bloodPoints);

    // Pooled Bullet Impact & Floor Blood Decals (zero runtime allocations)
    const decalCount = this.isCompactGpu ? 20 : 32;
    const decalGeo = new THREE.PlaneGeometry(0.16, 0.16);
    for (let i = 0; i < decalCount; i++) {
      const m = new THREE.Mesh(decalGeo, this.mats.bulletHoleMat);
      m.visible = false;
      this.scene.add(m);
      this.decals.push(m);
    }

    // Pooled Tracer Meshes
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 1.4, 6),
        new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.85 }),
      );
      m.rotation.x = Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this.tracers.push({ mesh: m, life: 0 });
    }

    this.rebuildFirstPersonWeapon();
    this.rebuildBarracksOperator();
    this.setPhase('title');

    this.bindEvents();
    this.connectMultiplayerSocket();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.tick();
  }

  private setupBarracksStage() {
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.32, 0.16, 32),
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.52, metalness: 0.65 }),
    );
    pedestal.position.set(0, 0.08, 0);
    pedestal.receiveShadow = true;
    this.barracksGroup.add(pedestal);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.16, 1.2, 48),
      new THREE.MeshBasicMaterial({ color: 0xd97706, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.165, 0);
    this.barracksGroup.add(ring);

    const hemi = new THREE.HemisphereLight(0x8bb4e8, 0x1b2028, 0.85);
    this.barracksGroup.add(hemi);

    const key = new THREE.SpotLight(0xffe0bd, 48, 12, Math.PI / 4, 0.5, 1.2);
    key.position.set(2.4, 3.8, 3.0);
    key.target.position.set(0, 1.0, 0);
    this.barracksGroup.add(key, key.target);

    const rim = new THREE.PointLight(0x4b89dc, 18, 10, 1.5);
    rim.position.set(-2.5, 2.2, -2.2);
    this.barracksGroup.add(rim);

    const floorBackdrop = new THREE.Mesh(
      new THREE.CircleGeometry(9, 32),
      this.mats.floorMat,
    );
    floorBackdrop.rotation.x = -Math.PI / 2;
    floorBackdrop.position.y = 0;
    this.barracksGroup.add(floorBackdrop);

    this.barracksGroup.position.set(0, 0, 0);
  }

  // =====================================================================
  // PUBLIC TOUCH & UI CONTROL API (No keyboard required on iPad)
  // =====================================================================

  public rotateBarracks(deltaX: number) {
    this.barracksTurnYaw += deltaX * 0.01;
  }

  public setTouchMovement(moveRight: number, moveForward: number, sprinting: boolean) {
    this.touchMoveRight = THREE.MathUtils.clamp(moveRight, -1, 1);
    this.touchMoveForward = THREE.MathUtils.clamp(moveForward, -1, 1);
    this.touchSprinting = sprinting;
  }

  public applyTouchLook(dx: number, dy: number) {
    if (this.phase === 'title') {
      this.barracksTurnYaw += dx * 0.01;
      return;
    }
    if (this.phase !== 'playing') return;

    const sens = this.mouseRightDown || this.adsToggled ? 0.0024 : 0.0036;
    const dYaw = -dx * sens;
    const dPitch = -dy * sens;
    const prevBodyYaw = this.yaw;
    const prevBodyPitch = this.pitch;

    const nextAim = stepFreeAimDeadzone(
      this.freeAimYaw,
      this.freeAimPitch,
      this.yaw,
      this.pitch,
      dYaw,
      dPitch,
      this.adsBlend,
      0.016,
    );
    this.freeAimYaw = nextAim.freeYaw;
    this.freeAimPitch = nextAim.freePitch;
    this.yaw = nextAim.bodyYaw;
    this.pitch = nextAim.bodyPitch;

    const bodyDeltaYaw = this.yaw - prevBodyYaw;
    const bodyDeltaPitch = this.pitch - prevBodyPitch;
    this.turnVelX = THREE.MathUtils.clamp(this.turnVelX - bodyDeltaYaw * 0.34, -0.028, 0.028);
    this.turnVelY = THREE.MathUtils.clamp(this.turnVelY + bodyDeltaPitch * 0.34, -0.024, 0.024);

    this.swayTargetX = THREE.MathUtils.clamp(this.swayTargetX - dx * 0.00042, -0.034, 0.034);
    this.swayTargetY = THREE.MathUtils.clamp(this.swayTargetY + dy * 0.00042, -0.026, 0.026);
  }

  public setTouchFire(held: boolean) {
    this.audio.unlock();
    const freshPress = held && !this.touchFireDown;
    this.touchFireDown = held;
    if (freshPress && this.phase === 'playing') {
      this.firePlayerWeapon();
    } else {
      this.emitHud();
    }
  }

  public toggleAds(): boolean {
    this.audio.unlock();
    this.adsToggled = toggleAdsState(this.adsToggled);
    document.body.dataset.ads = String(this.adsToggled);
    this.audio.playToggleClick(this.adsToggled);
    this.emitHud();
    return this.adsToggled;
  }

  public triggerReload() {
    this.audio.unlock();
    this.startReload();
  }

  public toggleLean(dir: -1 | 1) {
    this.audio.unlock();
    this.leanTarget = toggleLeanDirection(this.leanTarget, dir);
    document.body.dataset.lean = String(this.leanTarget);
    this.audio.playToggleClick(this.leanTarget !== 0);
    this.audio.playGearRattle(0.45);
    this.emitHud();
  }

  public toggleCrouch() {
    this.audio.unlock();
    this.crouchToggled = !this.crouchToggled;
    this.audio.playGearRattle(0.38);
    this.emitHud();
  }

  public toggleFlashlight() {
    this.audio.unlock();
    if (this.loadout.weapons[this.activeWeapon].flashlight) {
      this.flashlightOn = !this.flashlightOn;
      this.audio.playToggleClick(this.flashlightOn);
      this.emitHud();
    }
  }

  public toggleLaser() {
    this.audio.unlock();
    if (this.loadout.weapons[this.activeWeapon].laser) {
      this.laserOn = !this.laserOn;
      this.audio.playToggleClick(this.laserOn);
      this.emitHud();
    }
  }

  public toggleNvg() {
    this.audio.unlock();
    if (this.loadout.helmet === 'ops_nvg') {
      this.nvgOn = !this.nvgOn;
      this.audio.playToggleClick(this.nvgOn);
      this.emitHud();
    }
  }

  public toggleMount() {
    this.audio.unlock();
    const nextMount: BodycamMount = this.loadout.bodycamMount === 'chest' ? 'helmet' : 'chest';
    this.loadout.bodycamMount = nextMount;
    document.body.dataset.mount = nextMount;
    this.audio.playToggleClick(true);
    this.showAlert(nextMount === 'chest' ? 'BODYCAM: PECHO' : 'BODYCAM: CASCO');
    this.emitHud();
  }

  public selectWeapon(next: WeaponId) {
    this.audio.unlock();
    this.switchWeapon(next);
  }

  public updateLoadout(next: OperatorLoadout) {
    this.loadout = structuredClone(next);
    this.activeWeapon = next.activeWeapon;
    this.flashlightOn = next.weapons[this.activeWeapon].flashlight;
    this.laserOn = next.weapons[this.activeWeapon].laser;
    this.nvgOn = next.nvgFlippedDown;
    this.rebuildBarracksOperator();
    this.rebuildFirstPersonWeapon();
    this.emitHud();
  }

  private rebuildBarracksOperator() {
    if (this.barracksOperator) {
      this.barracksGroup.remove(this.barracksOperator.group);
    }
    this.barracksOperator = buildOperatorModel(this.loadout, this.mats, false);
    this.barracksOperator.group.position.set(0, 0.16, 0);
    this.barracksGroup.add(this.barracksOperator.group);
  }

  private rebuildFirstPersonWeapon() {
    if (this.currentFpWeapon) {
      this.weaponRigRoot.remove(this.currentFpWeapon.group);
    }
    const attachments = this.loadout.weapons[this.activeWeapon];
    this.currentFpWeapon = buildWeaponModel(this.activeWeapon, attachments, this.mats);
    this.weaponRigRoot.add(this.currentFpWeapon.group);

    this.flashlightSpot.visible = attachments.flashlight && this.flashlightOn && this.phase === 'playing';
  }

  public setPhase(next: GamePhase) {
    this.phase = next;
    document.body.dataset.state = next;
    document.body.dataset.lean = String(this.leanTarget);
    document.body.dataset.mount = this.loadout.bodycamMount;
    document.body.dataset.ads = String(this.adsToggled);
    this.onPhaseChange(next);

    if (next === 'title') {
      document.exitPointerLock?.();
      this.keys.clear();
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
      this.touchFireDown = false;
      this.adsToggled = false;
      this.crouchToggled = false;
      this.touchMoveRight = 0;
      this.touchMoveForward = 0;
      this.touchSprinting = false;
      this.leanTarget = 0;
      this.leanValue = 0;
      this.effectiveLean = 0;
      this.freeAimYaw = 0;
      this.freeAimPitch = 0;
      this.glareLevel = 0;
      this.renderer.toneMappingExposure = 1.15;
      document.body.dataset.lean = '0';
      document.body.dataset.ads = 'false';
      this.warehouseGroup.root.visible = false;
      this.barracksGroup.visible = true;
      this.weaponRigRoot.visible = false;
      this.flashlightSpot.visible = false;
      this.laserLine.visible = false;
      this.laserDot.visible = false;
      this.clearBots();
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(0.28, 1.24, 3.65);
      this.camera.lookAt(0, 0.72, 0);
      this.renderer.render(this.scene, this.camera);
    } else if (next === 'playing') {
      this.barracksGroup.visible = false;
      this.warehouseGroup.root.visible = true;
      this.weaponRigRoot.visible = true;
      const hipFov = this.loadout.bodycamMount === 'chest' ? 86 : 82;
      const baseY = this.loadout.bodycamMount === 'chest' ? 1.38 : 1.62;
      this.camera.fov = hipFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(this.playerPos.x, baseY, this.playerPos.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
      this.renderer.render(this.scene, this.camera);
      (document.activeElement as HTMLElement | null)?.blur?.();
    } else {
      document.exitPointerLock?.();
      this.keys.clear();
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
      this.touchFireDown = false;
      this.touchMoveRight = 0;
      this.touchMoveForward = 0;
      this.touchSprinting = false;
    }
    this.emitHud();
  }

  public startNewMatch(requestLock = true) {
    this.audio.unlock();
    this.hp = 100;
    this.stamina = 100;
    this.activeWeapon = this.loadout.activeWeapon;
    this.ammoState = {
      m4a1: { mag: WEAPON_SPECS.m4a1.magSize, reserve: WEAPON_SPECS.m4a1.reserveMax },
      glock17: { mag: WEAPON_SPECS.glock17.magSize, reserve: WEAPON_SPECS.glock17.reserveMax },
    };
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.flashlightOn = this.loadout.weapons[this.activeWeapon].flashlight;
    this.laserOn = this.loadout.weapons[this.activeWeapon].laser;
    this.nvgOn = this.loadout.nvgFlippedDown;
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.elapsedSeconds = 0;
    this.wave = 1;
    this.outcome = 'none';
    this.damageFlash = 0;
    this.hitMarker = 'none';
    this.adsToggled = false;
    this.crouchToggled = false;
    this.touchFireDown = false;
    this.touchMoveRight = 0;
    this.touchMoveForward = 0;

    for (const d of this.decals) d.visible = false;

    this.playerPos.set(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
    this.velX = 0;
    this.velZ = 0;
    this.yaw = PLAYER_SPAWN.yaw;
    this.pitch = 0;
    this.freeAimYaw = 0;
    this.freeAimPitch = 0;
    this.turnVelX = 0;
    this.turnVelY = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.flinchRoll = 0;
    this.flinchPitch = 0;
    this.sprintStopDip = 0;
    this.wasSprinting = false;
    this.wasCrouching = false;
    this.crouchBlend = 0;
    this.adsBlend = 0;
    this.leanTarget = 0;
    this.leanValue = 0;
    this.effectiveLean = 0;
    this.exposure = 1.15;
    this.adaptedLum = 0.24;
    this.glareLevel = 0;
    this.renderer.toneMappingExposure = this.exposure;

    this.rebuildFirstPersonWeapon();
    this.spawnWaveBots(1);
    recordMatchStats(1, 0, false, true);
    this.setPhase('playing');
    this.showAlert('OLEADA 1 · HOSTILES EN EL SECTOR');

    if (requestLock && !this.isSoftwareGl && !this.isCompactGpu) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Ignore pointer-lock restriction on mobile / embedded webviews
      }
    }
  }

  public resumeMatch() {
    if (this.phase === 'paused') {
      this.audio.unlock();
      this.setPhase('playing');
      if (!this.isSoftwareGl && !this.isCompactGpu) {
        try {
          this.renderer.domElement.requestPointerLock?.();
        } catch {
          // Ignore pointer-lock restriction on mobile / embedded webviews
        }
      }
    }
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  private clearBots() {
    for (const bv of this.botVisuals) {
      this.scene.remove(bv.rig.group, bv.shadowDisc, bv.muzzleFlash);
    }
    this.botVisuals = [];
  }

  private spawnWaveBots(waveNum: number) {
    this.clearBots();
    const bots = createWaveBots(waveNum);
    for (const b of bots) {
      const botLoadout: OperatorLoadout = {
        callsign: b.id.toUpperCase(),
        uniform: b.archetype === 'heavy_anchor' ? 'black' : b.archetype === 'flanker_rusher' ? 'multicam' : 'urban',
        helmet: b.archetype === 'flanker_rusher' ? 'cap_comms' : 'ops_nvg',
        nvgFlippedDown: true,
        plateCarrier: b.archetype === 'heavy_anchor' ? 'heavy' : 'recon',
        patch: 'SHADOW',
        bodycamMount: 'chest',
        activeWeapon: 'm4a1',
        weapons: {
          m4a1: { optic: 'red_dot', flashlight: false, laser: true, camo: 'obsidian' },
          glock17: { optic: 'red_dot', flashlight: false, laser: false, camo: 'obsidian' },
        },
      };
      const rig = buildOperatorModel(botLoadout, this.mats, true);
      rig.group.position.set(b.x, 0, b.z);
      rig.group.rotation.y = b.yaw;
      rig.headHitMesh.userData.botId = b.id;
      rig.bodyHitMesh.userData.botId = b.id;
      rig.headHitMesh.layers.set(1);
      rig.bodyHitMesh.layers.set(1);
      this.scene.add(rig.group);

      const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), this.mats.contactShadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.set(b.x, 0.015, b.z);
      this.scene.add(shadowDisc);

      const muzzleFlash = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: 0xffaa33 }),
      );
      muzzleFlash.visible = false;
      this.scene.add(muzzleFlash);

      this.botVisuals.push({
        data: b,
        rig,
        shadowDisc,
        muzzleFlash,
        muzzleFlashTimer: 0,
      });
    }
  }

  private connectMultiplayerSocket() {
    if (
      window.location.protocol === 'file:' ||
      (window as Window & { __OFFLINE_SINGLE_FILE__?: boolean }).__OFFLINE_SINGLE_FILE__
    ) {
      this.networkStatus = 'solo';
      return;
    }
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      this.networkStatus = 'connecting';
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.networkStatus = 'connected';
        ws.send(
          JSON.stringify({
            type: 'join',
            player: {
              callsign: this.loadout.callsign,
              x: this.playerPos.x,
              y: this.playerPos.y,
              z: this.playerPos.z,
              yaw: this.yaw,
              pitch: this.pitch,
              lean: this.effectiveLean,
              crouching: this.crouchBlend > 0.5,
              weaponId: this.activeWeapon,
              flashlightOn: this.flashlightOn,
              laserOn: this.laserOn,
              uniform: this.loadout.uniform,
              helmetNvg: this.loadout.helmet === 'ops_nvg',
              plateCarrier: this.loadout.plateCarrier,
              patch: this.loadout.patch,
            },
          }),
        );
        this.emitHud();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'init' && Array.isArray(msg.players)) {
            for (const p of msg.players) this.upsertRemotePlayer(p);
          } else if ((msg.type === 'player:joined' || msg.type === 'player:state') && msg.player) {
            this.upsertRemotePlayer(msg.player);
          } else if (msg.type === 'player:left' && msg.id) {
            this.removeRemotePlayer(msg.id);
          } else if (msg.type === 'player:shot' && msg.origin && msg.dir) {
            this.audio.playGunshot(msg.weaponId === 'glock17' ? 'glock17' : 'm4a1', 0.45);
            this.spawnTracer(
              new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z),
              new THREE.Vector3(msg.dir.x, msg.dir.y, msg.dir.z),
              22,
            );
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        this.networkStatus = 'solo';
      };
      ws.onclose = () => {
        this.networkStatus = 'solo';
        this.emitHud();
      };
    } catch {
      this.networkStatus = 'solo';
    }
  }

  private upsertRemotePlayer(p: RemoteOperatorPayload) {
    if (this.remoteVisuals.has(p.id)) {
      const existing = this.remoteVisuals.get(p.id)!;
      existing.payload = p;
      existing.flashlight.visible = p.flashlightOn && this.phase === 'playing';
      return;
    }
    const remoteLoadout: OperatorLoadout = {
      callsign: p.callsign,
      uniform: p.uniform || 'multicam',
      helmet: p.helmetNvg ? 'ops_nvg' : 'ballistic',
      nvgFlippedDown: true,
      plateCarrier: p.plateCarrier || 'heavy',
      patch: p.patch || 'GHOST-1',
      bodycamMount: 'chest',
      activeWeapon: p.weaponId || 'm4a1',
      weapons: DEFAULT_REMOTE_WEAPONS,
    };
    const rig = buildOperatorModel(remoteLoadout, this.mats, false);
    rig.group.position.set(p.x, p.y, p.z);
    this.scene.add(rig.group);

    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), this.mats.contactShadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    this.scene.add(shadowDisc);

    const flashlight = new THREE.SpotLight(0xfff1d6, 14, 18, Math.PI / 6, 0.5, 1.5);
    rig.torsoGroup.add(flashlight);
    const fTarget = new THREE.Object3D();
    fTarget.position.set(0, 0.2, -10);
    rig.torsoGroup.add(fTarget);
    flashlight.target = fTarget;
    flashlight.visible = p.flashlightOn && this.phase === 'playing';

    this.remoteVisuals.set(p.id, { payload: p, rig, shadowDisc, flashlight });
  }

  private removeRemotePlayer(id: string) {
    const rv = this.remoteVisuals.get(id);
    if (rv) {
      this.scene.remove(rv.rig.group, rv.shadowDisc);
      this.remoteVisuals.delete(id);
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.handleWindowBlur();
  };

  private handleContextRestored = () => {
    this.handleResize();
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      const bw = this.isCompactGpu ? Math.max(128, w >> 1) : w;
      const bh = this.isCompactGpu ? Math.max(128, h >> 1) : h;
      this.bloomPass.resolution.set(bw, bh);
    }
    this.renderFrame(this.clock.getElapsedTime());
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.touchFireDown = false;
    this.touchMoveRight = 0;
    this.touchMoveForward = 0;
    this.isDraggingBarracks = false;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.handleWindowBlur();
    } else {
      this.clock.getDelta();
      this.audio.unlock();
      this.handleResize();
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);

    if (this.phase === 'title') {
      if ((code === 'Enter' || code === 'Space') && (e.target as HTMLElement)?.tagName !== 'INPUT') {
        e.preventDefault();
        this.startNewMatch(true);
      }
      return;
    }

    if (this.phase === 'paused') {
      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        this.resumeMatch();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault();
      this.setPhase('paused');
      return;
    }
    if (code === 'KeyQ') {
      this.toggleLean(-1);
    } else if (code === 'KeyE') {
      this.toggleLean(1);
    } else if (code === 'KeyV') {
      this.toggleMount();
    } else if (code === 'KeyF') {
      this.toggleFlashlight();
    } else if (code === 'KeyL') {
      this.toggleLaser();
    } else if (code === 'KeyN') {
      this.toggleNvg();
    } else if (code === 'KeyR') {
      this.startReload();
    } else if (code === 'KeyC') {
      this.toggleCrouch();
    } else if (code === 'Digit1') {
      this.switchWeapon('m4a1');
    } else if (code === 'Digit2') {
      this.switchWeapon('glock17');
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleMouseDown = (e: MouseEvent) => {
    this.audio.unlock();
    if (this.phase === 'title') {
      this.isDraggingBarracks = true;
      this.lastDragX = e.clientX;
      return;
    }
    if (this.phase !== 'playing') return;

    if (!document.pointerLockElement && !this.isSoftwareGl && !this.isCompactGpu) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Ignore pointer lock rejection
      }
    }

    if (e.button === 0) {
      this.mouseLeftDown = true;
      this.mouseLeftJustPressed = true;
    } else if (e.button === 2) {
      this.mouseRightDown = true;
    }
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseLeftDown = false;
    if (e.button === 2) this.mouseRightDown = false;
    this.isDraggingBarracks = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase === 'title' && this.isDraggingBarracks) {
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      this.barracksTurnYaw += dx * 0.01;
      return;
    }
    if (this.phase !== 'playing') return;

    const sens = this.mouseRightDown || this.adsToggled ? 0.00145 : 0.0022;
    let mx = e.movementX || 0;
    let my = e.movementY || 0;
    if (!document.pointerLockElement) {
      mx = THREE.MathUtils.clamp(mx, -60, 60);
      my = THREE.MathUtils.clamp(my, -60, 60);
    }

    if (document.pointerLockElement === this.renderer.domElement || this.isSoftwareGl) {
      const dYaw = -mx * sens;
      const dPitch = -my * sens;
      const prevBodyYaw = this.yaw;
      const prevBodyPitch = this.pitch;

      const nextAim = stepFreeAimDeadzone(
        this.freeAimYaw,
        this.freeAimPitch,
        this.yaw,
        this.pitch,
        dYaw,
        dPitch,
        this.adsBlend,
        0.016,
      );
      this.freeAimYaw = nextAim.freeYaw;
      this.freeAimPitch = nextAim.freePitch;
      this.yaw = nextAim.bodyYaw;
      this.pitch = nextAim.bodyPitch;

      const bodyDeltaYaw = this.yaw - prevBodyYaw;
      const bodyDeltaPitch = this.pitch - prevBodyPitch;
      this.turnVelX = THREE.MathUtils.clamp(this.turnVelX - bodyDeltaYaw * 0.32, -0.028, 0.028);
      this.turnVelY = THREE.MathUtils.clamp(this.turnVelY + bodyDeltaPitch * 0.32, -0.024, 0.024);

      this.swayTargetX = THREE.MathUtils.clamp(this.swayTargetX - mx * 0.00032, -0.032, 0.032);
      this.swayTargetY = THREE.MathUtils.clamp(this.swayTargetY + my * 0.00032, -0.025, 0.025);
    }
  };

  private switchWeapon(next: WeaponId) {
    if (this.activeWeapon === next) return;
    this.activeWeapon = next;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.22;
    this.flashlightOn = this.loadout.weapons[next].flashlight;
    this.laserOn = this.loadout.weapons[next].laser;
    this.audio.playToggleClick(true);
    this.rebuildFirstPersonWeapon();
    this.emitHud();
  }

  private startReload() {
    if (this.reloading) return;
    const spec = WEAPON_SPECS[this.activeWeapon];
    const store = this.ammoState[this.activeWeapon];
    if (store.mag >= spec.magSize || store.reserve <= 0) return;

    this.reloading = true;
    this.reloadTimer = spec.reloadTime;
    this.audio.playReloadSequence(spec.reloadTime);
    this.emitHud();
  }

  private firePlayerWeapon() {
    const spec = WEAPON_SPECS[this.activeWeapon];
    const store = this.ammoState[this.activeWeapon];
    if (this.reloading || this.fireCooldown > 0) return;
    if (store.mag <= 0) {
      this.audio.playDryClick();
      this.startReload();
      return;
    }

    store.mag -= 1;
    this.shotsFired += 1;
    this.fireCooldown = 60 / spec.rpm;
    this.gunfireNoiseTimer = 0.7;

    // Recoil, bolt blowback & camera kick
    const adsScale = this.adsBlend > 0.5 ? 0.68 : 1.0;
    this.recoilPitch += spec.recoilPitch * adsScale;
    this.recoilYaw += (Math.random() - 0.5) * 2 * spec.recoilYaw * adsScale;
    this.weaponKickZ = this.activeWeapon === 'm4a1' ? 0.062 : 0.05;
    this.weaponKickRot = this.activeWeapon === 'm4a1' ? 0.092 : 0.16;
    this.slideKick = 0.036;
    this.cameraShake = Math.min(0.48, this.cameraShake + 0.17);

    // Muzzle flash light + star + lingering gunsmoke plume
    this.muzzleFlashTimer = 0.048;
    this.muzzleLight.intensity = 12;
    this.muzzleFlashStar.visible = true;
    this.muzzleFlashStar.rotation.z = Math.random() * Math.PI;
    if (this.currentFpWeapon) {
      this.currentFpWeapon.muzzleTip.getWorldPosition(_vecA);
      this.spawnSmokePuffs(_vecA, 2, 0.55);

      this.weaponRigRoot.worldToLocal(_vecA);
      this.muzzleFlashStar.position.copy(_vecA);
      this.muzzleFlashStar.position.z -= 0.04;
      this.currentFpWeapon.muzzleTip.getWorldPosition(_vecA);
      this.camera.worldToLocal(_vecA);
      this.muzzleLight.position.copy(_vecA);
      this.muzzleLight.position.z -= 0.28;
    }

    this.audio.playGunshot(this.activeWeapon, 1.0);

    // Ballistic raycast aligned with weapon's free-aim orientation
    const isMoving =
      this.keys.has('KeyW') ||
      this.keys.has('KeyA') ||
      this.keys.has('KeyS') ||
      this.keys.has('KeyD') ||
      Math.hypot(this.touchMoveRight, this.touchMoveForward) > 0.15;
    const attachments = this.loadout.weapons[this.activeWeapon];
    const spread = computeWeaponSpread(
      this.activeWeapon,
      this.adsBlend > 0.65,
      isMoving,
      attachments.laser && this.laserOn,
    );

    const weaponEuler = new THREE.Euler(this.freeAimPitch, this.freeAimYaw, 0, 'YXZ');
    const dir = new THREE.Vector3(0, 0, -1);
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.normalize();
    dir.applyEuler(weaponEuler);
    dir.applyQuaternion(this.camera.quaternion);

    const origin = this.camera.position.clone();

    const wallHit = raycastWalls(
      origin.x,
      origin.y,
      origin.z,
      dir.x,
      dir.y,
      dir.z,
      65,
      WAREHOUSE_WALLS,
    );
    const maxRange = wallHit ? wallHit.distance : 65;

    _raycaster.set(origin, dir);
    _raycaster.far = maxRange;
    _raycaster.layers.set(1);

    const hitTargets: THREE.Object3D[] = [];
    for (const bv of this.botVisuals) {
      if (bv.data.alive) {
        hitTargets.push(bv.rig.headHitMesh, bv.rig.bodyHitMesh);
      }
    }
    const intersects = _raycaster.intersectObjects(hitTargets, false);

    let impactDist = maxRange;
    if (intersects.length > 0) {
      const hit = intersects[0];
      impactDist = hit.distance;
      const botId = hit.object.userData.botId as string;
      const isHead = hit.object.userData.hitZone === 'head';
      const target = this.botVisuals.find((b) => b.data.id === botId);
      if (target && target.data.alive) {
        const dmg = computeBallisticDamage(this.activeWeapon, hit.distance, isHead);
        target.data.hp -= dmg;
        target.data.hitFlashTimer = 0.14;
        target.data.alertLevel = 1;
        target.data.lastKnownPlayerPos = { x: this.playerPos.x, z: this.playerPos.z };
        this.shotsHit += 1;

        this.spawnBloodMist(hit.point, isHead ? 10 : 6);
        this.spawnImpactParticles(hit.point, 3);

        if (target.data.hp <= 0) {
          target.data.alive = false;
          target.data.deathTimer = 0.45;
          this.kills += 1;
          recordMatchStats(this.wave, this.kills, true, false);
          this.hitMarker = 'kill';
          this.hitMarkerTimer = 0.22;
          this.hitstopTimer = 0.036;
          this.audio.playHitMarker(true);
          this.spawnDecal(
            new THREE.Vector3(target.data.x, 0.02, target.data.z),
            new THREE.Vector3(0, 1, 0),
            'blood',
            1.15,
          );
          this.showAlert(isHead ? 'BAJA · TIRO A LA CABEZA' : 'HOSTIL ABATIDO');
        } else {
          this.hitMarker = 'hit';
          this.hitMarkerTimer = 0.14;
          this.audio.playHitMarker(false);
        }
      }
    } else if (wallHit) {
      _vecB.copy(origin).addScaledVector(dir, wallHit.distance);
      this.spawnImpactParticles(_vecB, 7);
      this.spawnSmokePuffs(_vecB, 3, 0.85);
      this.spawnDecal(_vecB, new THREE.Vector3(wallHit.nx, wallHit.ny, wallHit.nz), 'bullet', 0.16);
    }

    if (this.currentFpWeapon) {
      this.currentFpWeapon.muzzleTip.getWorldPosition(_vecC);
      this.spawnTracer(_vecC, dir, Math.min(impactDist, 28));
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'shoot',
          weaponId: this.activeWeapon,
          origin: { x: origin.x, y: origin.y, z: origin.z },
          dir: { x: dir.x, y: dir.y, z: dir.z },
        }),
      );
    }

    if (store.mag === 0 && store.reserve > 0) {
      this.startReload();
    }
    this.emitHud();
  }

  private spawnTracer(start: THREE.Vector3, dir: THREE.Vector3, length: number) {
    const slot = this.tracers.find((t) => t.life <= 0);
    if (!slot) return;
    slot.life = 0.055;
    slot.mesh.visible = true;
    slot.mesh.position.copy(start).addScaledVector(dir, Math.min(length * 0.5, 4));
    slot.mesh.lookAt(start.x + dir.x * 10, start.y + dir.y * 10, start.z + dir.z * 10);
    slot.mesh.rotateX(Math.PI / 2);
  }

  private spawnImpactParticles(pos: THREE.Vector3, count: number) {
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        p.active = true;
        p.x = pos.x;
        p.y = pos.y;
        p.z = pos.z;
        p.vx = (Math.random() - 0.5) * 4.2;
        p.vy = 0.9 + Math.random() * 2.6;
        p.vz = (Math.random() - 0.5) * 4.2;
        p.life = 0.25 + Math.random() * 0.22;
        p.maxLife = p.life;
        p.gravity = 9.5;
        p.scale = 0.8 + Math.random() * 0.6;
        spawned++;
      }
    }
  }

  private spawnSmokePuffs(pos: THREE.Vector3, count: number, spreadScale: number) {
    let spawned = 0;
    for (let i = 0; i < this.smokePool.length && spawned < count; i++) {
      const s = this.smokePool[i];
      if (!s.active) {
        s.active = true;
        s.x = pos.x + (Math.random() - 0.5) * 0.14;
        s.y = pos.y + (Math.random() - 0.5) * 0.14;
        s.z = pos.z + (Math.random() - 0.5) * 0.14;
        s.vx = (Math.random() - 0.5) * 0.8 * spreadScale;
        s.vy = 0.45 + Math.random() * 0.65;
        s.vz = (Math.random() - 0.5) * 0.8 * spreadScale;
        s.life = 0.55 + Math.random() * 0.35;
        s.maxLife = s.life;
        spawned++;
      }
    }
  }

  private spawnBloodMist(pos: THREE.Vector3, count: number) {
    let spawned = 0;
    for (let i = 0; i < this.bloodPool.length && spawned < count; i++) {
      const b = this.bloodPool[i];
      if (!b.active) {
        b.active = true;
        b.x = pos.x;
        b.y = pos.y;
        b.z = pos.z;
        b.vx = (Math.random() - 0.5) * 3.1;
        b.vy = 0.55 + Math.random() * 1.9;
        b.vz = (Math.random() - 0.5) * 3.1;
        b.life = 0.32 + Math.random() * 0.2;
        b.maxLife = b.life;
        spawned++;
      }
    }
  }

  private spawnDecal(pos: THREE.Vector3, normal: THREE.Vector3, kind: 'bullet' | 'blood', size: number) {
    if (this.decals.length === 0) return;
    const mesh = this.decals[this.decalCursor % this.decals.length];
    this.decalCursor += 1;
    mesh.material = kind === 'blood' ? this.mats.bloodDecalMat : this.mats.bulletHoleMat;
    mesh.visible = true;
    mesh.position.copy(pos).addScaledVector(normal, 0.015);
    _vecC.copy(mesh.position).add(normal);
    mesh.lookAt(_vecC);
    mesh.rotateZ(Math.random() * Math.PI * 2);
    const s = size / 0.16;
    mesh.scale.set(s, s, 1);
  }

  private showAlert(msg: string) {
    this.alertText = msg;
    this.alertTimer = 2.4;
  }

  private tick = () => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.getElapsedTime();

    if (this.phase === 'title') {
      this.updateBarracks(dt, elapsed);
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt, elapsed);
    }

    this.renderFrame(elapsed);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private renderFrame(elapsed: number) {
    if (this.composer && !this.isSoftwareGl) {
      if (this.fisheyePass) {
        this.fisheyePass.uniforms.uTime.value = elapsed;
        this.fisheyePass.uniforms.uDistortion.value = this.phase === 'playing' ? 0.165 : 0.03;
        this.fisheyePass.uniforms.uGrain.value = this.phase === 'playing' ? 0.068 : 0.02;
        this.fisheyePass.uniforms.uNvg.value = this.phase === 'playing' && this.nvgOn ? 1.0 : 0.0;
        this.fisheyePass.uniforms.uDamage.value = this.damageFlash;
        this.fisheyePass.uniforms.uGlare.value = this.phase === 'playing' ? this.glareLevel : 0.0;
        this.fisheyePass.uniforms.uSprintBlur.value = this.phase === 'playing' && this.wasSprinting ? 1.0 : 0.0;
        (this.fisheyePass.uniforms.uTurnVel.value as THREE.Vector2).set(
          this.phase === 'playing' ? this.turnVelX : 0,
          this.phase === 'playing' ? this.turnVelY : 0,
        );
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updateBarracks(dt: number, elapsed: number) {
    if (!this.isDraggingBarracks) {
      this.barracksSpinAngle += dt * 0.35;
    }
    if (this.barracksOperator) {
      this.barracksOperator.group.rotation.y = this.barracksTurnYaw + this.barracksSpinAngle;
      this.barracksOperator.torsoGroup.position.y = 0.88 + Math.sin(elapsed * 2.1) * 0.008;
    }
  }

  private updateGameplay(dt: number, elapsed: number) {
    this.warehouseGroup.updateAtmosphere(elapsed, dt);
    this.elapsedSeconds += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    const simDt = this.hitstopTimer > 0 ? 0 : dt;

    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.gunfireNoiseTimer > 0) this.gunfireNoiseTimer = Math.max(0, this.gunfireNoiseTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    if (this.alertTimer > 0) {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) this.alertText = '';
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleLight.intensity = 0;
        this.muzzleFlashStar.visible = false;
      }
    }

    this.turnVelX = THREE.MathUtils.damp(this.turnVelX, 0, 14, dt);
    this.turnVelY = THREE.MathUtils.damp(this.turnVelY, 0, 14, dt);
    this.flinchRoll = THREE.MathUtils.damp(this.flinchRoll, 0, 10, dt);
    this.flinchPitch = THREE.MathUtils.damp(this.flinchPitch, 0, 10, dt);
    this.sprintStopDip = THREE.MathUtils.damp(this.sprintStopDip, 0, 9.5, dt);
    this.slideKick = THREE.MathUtils.damp(this.slideKick, 0, 26, dt);

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const spec = WEAPON_SPECS[this.activeWeapon];
        const store = this.ammoState[this.activeWeapon];
        const needed = spec.magSize - store.mag;
        const take = Math.min(needed, store.reserve);
        store.mag += take;
        store.reserve -= take;
        this.reloading = false;
        this.reloadTimer = 0;
      }
    }

    // Movement, Stance (keyboard + touch) & Heavy Body Inertia
    const crouching =
      this.crouchToggled || this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    if (crouching !== this.wasCrouching) {
      this.wasCrouching = crouching;
      this.audio.playGearRattle(0.35);
    }

    const adsInputActive = this.mouseRightDown || this.adsToggled;
    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprinting) &&
      !crouching &&
      !adsInputActive &&
      this.stamina > 8;

    let moveF = this.touchMoveForward;
    let moveR = this.touchMoveRight;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;

    const inputMag = Math.hypot(moveF, moveR);
    const moving = inputMag > 0.05;
    const sprinting = wantsSprint && moveF > 0.25 && moving;

    if (this.wasSprinting && !sprinting) {
      this.sprintStopDip = 0.042;
      this.audio.playGearRattle(0.7);
    }
    this.wasSprinting = sprinting;

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
      if (this.stamina < 45) {
        this.audio.playBreath(1 - this.stamina / 100);
      }
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 16);
    }

    const baseSpeed = crouching ? 2.15 : sprinting ? 5.75 : adsInputActive ? 2.45 : 3.65;
    const moveScale = Math.min(1, inputMag);
    let targetVx = 0;
    let targetVz = 0;
    if (moving) {
      const nf = moveF / inputMag;
      const nr = moveR / inputMag;
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      targetVx = (-sinY * nf + cosY * nr) * baseSpeed * moveScale;
      targetVz = (-cosY * nf - sinY * nr) * baseSpeed * moveScale;
    }

    if (simDt > 0) {
      const nextVel = stepBodyInertia(this.velX, this.velZ, targetVx, targetVz, simDt);
      this.velX = nextVel.velX;
      this.velZ = nextVel.velZ;

      const speedNow = Math.hypot(this.velX, this.velZ);
      if (speedNow > 0.04) {
        const nextX = this.playerPos.x + this.velX * simDt;
        const nextZ = this.playerPos.z + this.velZ * simDt;
        const resolved = resolveCircleMapCollision(nextX, nextZ, PLAYER_RADIUS, WAREHOUSE_WALLS);
        this.playerPos.x = resolved.x;
        this.playerPos.z = resolved.z;

        const stepDelta = speedNow * simDt;
        this.gaitPhase += stepDelta * (sprinting ? 3.2 : 2.6);
        this.stepDistAccum += stepDelta;
        const stride = sprinting ? 1.55 : crouching ? 1.1 : 1.35;
        if (this.stepDistAccum >= stride) {
          this.stepDistAccum = 0;
          const onGlass = isPositionOnBrokenGlass(this.playerPos.x, this.playerPos.z);
          this.audio.playFootstep(sprinting, crouching, onGlass);
        }
      } else {
        this.gaitPhase += dt * 1.4;
      }
    }

    this.crouchBlend = THREE.MathUtils.damp(this.crouchBlend, crouching ? 1 : 0, 12, dt);
    const targetAds = adsInputActive && !sprinting && !this.reloading ? 1 : 0;
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, targetAds, 18, dt);
    this.leanValue = stepLeanValue(this.leanValue, this.leanTarget, dt);

    if (this.adsBlend > 0.2) {
      const settle = Math.exp(-13 * this.adsBlend * dt);
      this.freeAimYaw *= settle;
      this.freeAimPitch *= settle;
    }

    const spec = WEAPON_SPECS[this.activeWeapon];
    const hipFov = this.loadout.bodycamMount === 'chest' ? 86 : 82;
    const desiredFov = THREE.MathUtils.lerp(hipFov, spec.adsFov, this.adsBlend);
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    const nextRecoil = stepRecoil(this.recoilPitch, this.recoilYaw, dt);
    this.recoilPitch = nextRecoil.pitch;
    this.recoilYaw = nextRecoil.yaw;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6);
    const shakeSq = this.cameraShake * this.cameraShake;

    const speedNorm = Math.min(1, Math.hypot(this.velX, this.velZ) / 3.6);
    const bobScale = this.loadout.bodycamMount === 'chest' ? 1.12 : 0.94;
    const bob = computeHeadBob(this.gaitPhase, Math.max(0.08, speedNorm), sprinting, this.adsBlend > 0.5);
    const breathPitch = Math.sin(elapsed * 1.65) * 0.0055 * (1 - this.adsBlend * 0.55);
    const breathY = Math.sin(elapsed * 1.65) * 0.0045;
    const camTremor = (1 - this.adsBlend * 0.65) * 0.0014;

    const standEyeY = this.loadout.bodycamMount === 'chest' ? 1.38 : 1.62;
    const crouchEyeY = this.loadout.bodycamMount === 'chest' ? 0.94 : 1.08;
    const baseEyeY = THREE.MathUtils.lerp(standEyeY, crouchEyeY, this.crouchBlend);

    const leanState = resolveLeanCameraOffset(
      this.playerPos.x,
      this.playerPos.z,
      this.yaw,
      this.leanValue,
      baseEyeY,
      WAREHOUSE_WALLS,
    );
    this.effectiveLean = leanState.effectiveLean;

    const eyeY = baseEyeY - leanState.dropY + bob.offsetY * bobScale + breathY - this.sprintStopDip * 0.45;
    const mountSideBase = this.loadout.bodycamMount === 'chest' ? 0.075 : 0.032;
    const chestSideOffset = THREE.MathUtils.lerp(mountSideBase, 0, this.adsBlend);

    this.camera.position.set(
      this.playerPos.x + Math.cos(this.yaw) * chestSideOffset + leanState.offsetX + bob.offsetX * bobScale,
      eyeY,
      this.playerPos.z - Math.sin(this.yaw) * chestSideOffset + leanState.offsetZ,
    );
    const mountTilt = this.loadout.bodycamMount === 'chest' ? 0.018 : 0.008;
    this.camera.rotation.set(
      this.pitch +
        this.recoilPitch +
        breathPitch +
        this.flinchPitch +
        Math.sin(elapsed * 17) * camTremor +
        (Math.random() - 0.5) * shakeSq * 0.08,
      this.yaw +
        this.recoilYaw +
        Math.cos(elapsed * 13) * camTremor +
        (Math.random() - 0.5) * shakeSq * 0.08,
      bob.roll * bobScale + THREE.MathUtils.lerp(mountTilt, 0, this.adsBlend) + leanState.roll + this.flinchRoll,
    );

    this.swayTargetX = THREE.MathUtils.damp(this.swayTargetX, 0, 7.5, dt);
    this.swayTargetY = THREE.MathUtils.damp(this.swayTargetY, 0, 7.5, dt);
    this.swayX = THREE.MathUtils.damp(this.swayX, this.swayTargetX, 11, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, this.swayTargetY, 11, dt);
    this.weaponKickZ = THREE.MathUtils.damp(this.weaponKickZ, 0, 15, dt);
    this.weaponKickRot = THREE.MathUtils.damp(this.weaponKickRot, 0, 15, dt);

    if (this.currentFpWeapon) {
      this.currentFpWeapon.slideOrBolt.position.z =
        (this.activeWeapon === 'm4a1' ? 0.005 : 0) + this.slideKick;
    }

    const attachments = this.loadout.weapons[this.activeWeapon];
    const cantActive = attachments.laser && this.laserOn && this.adsBlend > 0.25;

    const chestWeaponLift = this.loadout.bodycamMount === 'chest' ? 0.025 : 0;
    const hipPos =
      this.activeWeapon === 'm4a1'
        ? [0.16, -0.17 + chestWeaponLift, -0.34]
        : [0.15, -0.15 + chestWeaponLift, -0.34];
    const adsPos =
      this.activeWeapon === 'm4a1'
        ? cantActive
          ? [0.032, -0.092, -0.25]
          : [0.0, -0.098, -0.22]
        : [0.0, -0.052, -0.28];

    const reloadDipY = this.reloading ? Math.sin((this.reloadTimer / spec.reloadTime) * Math.PI) * -0.14 : 0;
    const reloadTiltZ = this.reloading ? Math.sin((this.reloadTimer / spec.reloadTime) * Math.PI) * 0.52 : 0;
    const leanRigX = this.effectiveLean * 0.018 * (1 - this.adsBlend);
    const freeAimShiftX = -this.freeAimYaw * 0.14 * (1 - this.adsBlend * 0.85);
    const freeAimShiftY = this.freeAimPitch * 0.1 * (1 - this.adsBlend * 0.85);

    this.weaponRigRoot.position.set(
      THREE.MathUtils.lerp(hipPos[0], adsPos[0], this.adsBlend) +
        this.swayX +
        bob.offsetX * 0.45 +
        leanRigX +
        freeAimShiftX,
      THREE.MathUtils.lerp(hipPos[1], adsPos[1], this.adsBlend) +
        this.swayY +
        reloadDipY -
        bob.offsetY * 0.38 -
        this.sprintStopDip +
        freeAimShiftY,
      THREE.MathUtils.lerp(hipPos[2], adsPos[2], this.adsBlend) + this.weaponKickZ,
    );

    const sprintYaw = sprinting ? 0.38 : 0;
    const sprintPitch = sprinting ? -0.24 : 0;
    const cantRoll = cantActive ? 0.45 * this.adsBlend : 0;
    const leanWeaponCant = -this.effectiveLean * 0.12 * (1 - this.adsBlend * 0.72);
    this.weaponRigRoot.rotation.set(
      this.weaponKickRot + sprintPitch + this.freeAimPitch * 0.92 - this.sprintStopDip * 1.4,
      sprintYaw + this.freeAimYaw * 0.92,
      cantRoll + reloadTiltZ + leanWeaponCant + this.flinchRoll * 0.75,
    );

    const weaponForwardEuler = new THREE.Euler(this.freeAimPitch, this.freeAimYaw, 0, 'YXZ');
    _vecB.set(0, 0, -1).applyEuler(weaponForwardEuler).applyQuaternion(this.camera.quaternion);

    const wallAhead = raycastWalls(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      _vecB.x,
      _vecB.y,
      _vecB.z,
      4.5,
      WAREHOUSE_WALLS,
    );
    const flashlightHitDist = wallAhead ? wallAhead.distance : 10;
    const sceneLum = computeLocalSceneLuminance(
      this.playerPos.x,
      this.playerPos.z,
      attachments.flashlight && this.flashlightOn,
      flashlightHitDist,
    );
    const nextExp = stepAutoExposure(this.exposure, this.adaptedLum, sceneLum, dt);
    this.exposure = nextExp.exposure;
    this.adaptedLum = nextExp.adaptedLum;
    this.glareLevel = nextExp.glare;
    this.renderer.toneMappingExposure = this.exposure;

    this.flashlightSpot.visible = attachments.flashlight && this.flashlightOn;
    if (this.flashlightSpot.visible && this.currentFpWeapon) {
      this.currentFpWeapon.flashlightAnchor.getWorldPosition(_vecA);
      this.camera.worldToLocal(_vecA);
      _vecA.z = Math.min(_vecA.z - 0.28, -0.68);
      this.flashlightSpot.position.copy(_vecA);
      this.flashlightTarget.position.set(
        Math.sin(-this.freeAimYaw) * 10,
        Math.sin(this.freeAimPitch) * 10,
        -10,
      );
    }

    const showLaser = attachments.laser && this.laserOn && !sprinting && !this.reloading;
    this.laserLine.visible = showLaser;
    this.laserDot.visible = false;
    if (showLaser && this.currentFpWeapon) {
      this.currentFpWeapon.laserAnchor.getWorldPosition(_vecA);
      const wallLaser = raycastWalls(_vecA.x, _vecA.y, _vecA.z, _vecB.x, _vecB.y, _vecB.z, 35, WAREHOUSE_WALLS);
      const laserDist = wallLaser ? wallLaser.distance : 35;
      _vecC.copy(_vecA).addScaledVector(_vecB, laserDist);

      const posAttr = this.laserLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, _vecA.x, _vecA.y, _vecA.z);
      posAttr.setXYZ(1, _vecC.x, _vecC.y, _vecC.z);
      posAttr.needsUpdate = true;

      if (wallLaser) {
        this.laserDot.visible = true;
        this.laserDot.position.copy(_vecC).addScaledVector(_vecB, -0.02);
      }
    }

    const fireHeld = this.mouseLeftDown || this.touchFireDown;
    if (spec.fireMode === 'AUTO' && (fireHeld || this.mouseLeftJustPressed)) {
      this.firePlayerWeapon();
    } else if (spec.fireMode === 'SEMI' && this.mouseLeftJustPressed) {
      this.firePlayerWeapon();
    }
    this.mouseLeftJustPressed = false;

    this.updateBots(simDt, dt);
    this.updateRemoteOperators(dt);
    this.updateParticlesAndTracers(dt);

    this.netSyncTimer += dt;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.netSyncTimer >= 0.065) {
      this.netSyncTimer = 0;
      this.ws.send(
        JSON.stringify({
          type: 'state',
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          lean: this.effectiveLean,
          crouching: this.crouchBlend > 0.5,
          weaponId: this.activeWeapon,
          flashlightOn: this.flashlightOn,
          laserOn: this.laserOn,
          hp: this.hp,
        }),
      );
    }

    // Endless Warfare Progression: spawn infinite escalating waves + tactical resupply
    const aliveBots = this.botVisuals.filter((b) => b.data.alive).length;
    if (this.hp <= 0 && this.outcome === 'none') {
      this.outcome = 'kia';
      recordMatchStats(this.wave, this.kills, false, false);
      this.setPhase('gameover');
      return;
    }
    if (aliveBots === 0 && this.botVisuals.length > 0 && this.outcome === 'none') {
      this.wave += 1;
      recordMatchStats(this.wave, this.kills, false, false);
      this.hp = Math.min(100, this.hp + 30);
      this.ammoState.m4a1.reserve = Math.min(WEAPON_SPECS.m4a1.reserveMax, this.ammoState.m4a1.reserve + 60);
      this.ammoState.glock17.reserve = Math.min(WEAPON_SPECS.glock17.reserveMax, this.ammoState.glock17.reserve + 34);
      this.spawnWaveBots(this.wave);
      this.showAlert(`OLEADA ${this.wave} · ${this.botVisuals.length} SOLDADOS HOSTILES`);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateBots(simDt: number, dt: number) {
    for (const bv of this.botVisuals) {
      const b = bv.data;
      if (!b.alive) {
        if (b.deathTimer > 0) {
          b.deathTimer = Math.max(0, b.deathTimer - dt);
          const fall = 1 - b.deathTimer / 0.45;
          bv.rig.group.rotation.x = -fall * (Math.PI * 0.48);
          bv.rig.group.position.y = -fall * 0.12;
        }
        bv.muzzleFlash.visible = false;
        continue;
      }

      if (bv.muzzleFlashTimer > 0) {
        bv.muzzleFlashTimer -= dt;
        if (bv.muzzleFlashTimer <= 0) bv.muzzleFlash.visible = false;
      }

      if (simDt <= 0) continue;

      const dist = Math.hypot(this.playerPos.x - b.x, this.playerPos.z - b.z);
      const canSee =
        dist < 34 &&
        hasLineOfSight(b.x, 1.48, b.z, this.playerPos.x, 1.42, this.playerPos.z, WAREHOUSE_WALLS);

      const decision = updateBotTacticalDecision(
        b,
        {
          playerX: this.playerPos.x,
          playerY: 1.45,
          playerZ: this.playerPos.z,
          playerYaw: this.yaw,
          playerFlashlightOn: this.flashlightOn,
          gunfireNoiseTimer: this.gunfireNoiseTimer,
          canSeePlayer: canSee,
          distToPlayer: dist,
        },
        simDt,
        WAREHOUSE_WALLS,
      );

      let isWalking = false;
      if (b.targetPos) {
        const dx = b.targetPos.x - b.x;
        const dz = b.targetPos.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.35) {
          isWalking = true;
          const step = Math.min(d, decision.moveSpeed * simDt);
          const res = resolveCircleMapCollision(
            b.x + (dx / d) * step,
            b.z + (dz / d) * step,
            0.44,
            WAREHOUSE_WALLS,
          );
          b.x = res.x;
          b.z = res.z;
          b.gaitPhase = (b.gaitPhase ?? 0) + step * 3.1;
          if (!canSee) {
            b.yaw = Math.atan2(-dx, -dz);
          }
        } else if (b.state === 'patrol') {
          b.patrolIndex = (b.patrolIndex + 1) % b.waypoints.length;
          b.targetPos = b.waypoints[b.patrolIndex];
        }
      }

      // Articulated leg stride + combat stagger animation
      const strideSwing = isWalking ? Math.sin(b.gaitPhase ?? 0) * 0.42 : 0;
      bv.rig.leftLegGroup.rotation.x = strideSwing;
      bv.rig.rightLegGroup.rotation.x = -strideSwing;
      const flinchAmt = b.hitFlashTimer > 0 ? Math.sin(b.hitFlashTimer * 40) * 0.16 : 0;
      bv.rig.torsoGroup.rotation.x = (b.state === 'engage' ? 0.08 : 0.02) + flinchAmt;
      bv.rig.torsoGroup.position.y = 0.88 + (isWalking ? Math.abs(Math.cos(b.gaitPhase ?? 0)) * 0.025 : 0);

      if (canSee || b.alertLevel > 0.45) {
        const aimDx = this.playerPos.x - b.x;
        const aimDz = this.playerPos.z - b.z;
        b.yaw = Math.atan2(-aimDx, -aimDz);
      }

      if (decision.shouldShoot && canSee) {
        bv.muzzleFlashTimer = 0.05;
        bv.muzzleFlash.visible = true;
        bv.muzzleFlash.position.set(
          b.x - Math.sin(b.yaw) * 0.72,
          1.32,
          b.z - Math.cos(b.yaw) * 0.72,
        );
        this.spawnSmokePuffs(bv.muzzleFlash.position, 1, 0.35);

        const atten = Math.max(0.15, 1 - dist / 28);
        this.audio.playGunshot('m4a1', atten * 0.75);

        const diffBonus = Math.min(0.18, (this.wave - 1) * 0.022);
        const hitChance = THREE.MathUtils.clamp(
          0.54 + diffBonus - dist * 0.015 - this.crouchBlend * 0.14,
          0.14,
          0.66,
        );
        const aimOrigin = new THREE.Vector3(b.x, 1.38, b.z);
        const aimDir = new THREE.Vector3(
          this.playerPos.x - b.x + (Math.random() - 0.5) * 0.75,
          1.35 - 1.38 + (Math.random() - 0.5) * 0.24,
          this.playerPos.z - b.z + (Math.random() - 0.5) * 0.75,
        ).normalize();
        this.spawnTracer(aimOrigin, aimDir, Math.min(dist, 24));

        if (Math.random() < hitChance) {
          const dmg = (b.archetype === 'heavy_anchor' ? 14 : 10) + Math.min(6, Math.floor((this.wave - 1) / 2));
          this.hp = Math.max(0, this.hp - dmg);
          this.damageFlash = 1.0;
          this.cameraShake = Math.min(0.55, this.cameraShake + 0.28);
          this.flinchRoll = (Math.random() > 0.5 ? 1 : -1) * 0.14;
          this.flinchPitch = -0.09;
          this.audio.playIncomingImpact();
          this.audio.playGearRattle(0.95);
        }
      }

      bv.rig.group.position.set(b.x, 0, b.z);
      bv.rig.group.rotation.y = b.yaw;
      bv.shadowDisc.position.set(b.x, 0.015, b.z);
    }
  }

  private updateRemoteOperators(dt: number) {
    for (const rv of this.remoteVisuals.values()) {
      const p = rv.payload;
      rv.rig.group.position.x = THREE.MathUtils.damp(rv.rig.group.position.x, p.x, 14, dt);
      rv.rig.group.position.z = THREE.MathUtils.damp(rv.rig.group.position.z, p.z, 14, dt);
      rv.rig.group.rotation.y = p.yaw;
      rv.rig.torsoGroup.position.y = p.crouching ? 0.56 : 0.88;
      rv.rig.torsoGroup.rotation.z = -(p.lean || 0) * 0.28;
      rv.rig.torsoGroup.position.x = (p.lean || 0) * 0.08;
      rv.shadowDisc.position.set(rv.rig.group.position.x, 0.015, rv.rig.group.position.z);
    }
  }

  private updateParticlesAndTracers(dt: number) {
    let anyActive = false;
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        _mat4.makeScale(0, 0, 0);
        this.particleInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      anyActive = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.03, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = (p.life / p.maxLife) * p.scale;
      _mat4.makeTranslation(p.x, p.y, p.z);
      _mat4.scale(_vecA.set(s, s, s));
      this.particleInstanced.setMatrixAt(i, _mat4);
    }
    if (anyActive) {
      this.particleInstanced.instanceMatrix.needsUpdate = true;
    }

    // Smoke puffs
    let smokeDirty = false;
    const smokeAttr = this.smokePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const smokeArr = smokeAttr.array as Float32Array;
    for (let i = 0; i < this.smokePool.length; i++) {
      const s = this.smokePool[i];
      if (!s.active) continue;
      smokeDirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        smokeArr[i * 3 + 1] = -80;
        continue;
      }
      s.vy -= s.gravity * dt * 0.25;
      s.vx *= Math.exp(-1.8 * dt);
      s.vz *= Math.exp(-1.8 * dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      smokeArr[i * 3] = s.x;
      smokeArr[i * 3 + 1] = s.y;
      smokeArr[i * 3 + 2] = s.z;
    }
    if (smokeDirty) smokeAttr.needsUpdate = true;

    // Blood mist
    let bloodDirty = false;
    const bloodAttr = this.bloodPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const bloodArr = bloodAttr.array as Float32Array;
    for (let i = 0; i < this.bloodPool.length; i++) {
      const b = this.bloodPool[i];
      if (!b.active) continue;
      bloodDirty = true;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        bloodArr[i * 3 + 1] = -80;
        continue;
      }
      b.vy -= b.gravity * dt;
      b.x += b.vx * dt;
      b.y = Math.max(0.04, b.y + b.vy * dt);
      b.z += b.vz * dt;
      bloodArr[i * 3] = b.x;
      bloodArr[i * 3 + 1] = b.y;
      bloodArr[i * 3 + 2] = b.z;
    }
    if (bloodDirty) bloodAttr.needsUpdate = true;

    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        if (t.life <= 0) t.mesh.visible = false;
      }
    }
  }

  private emitHud() {
    const spec = WEAPON_SPECS[this.activeWeapon];
    const store = this.ammoState[this.activeWeapon];
    const attachments = this.loadout.weapons[this.activeWeapon];
    const aliveBots = this.botVisuals.filter((b) => b.data.alive).length;
    const adsNow = this.mouseRightDown || this.adsToggled;

    document.body.dataset.ammo = String(store.mag);
    document.body.dataset.magsize = String(spec.magSize);
    document.body.dataset.hp = String(Math.round(this.hp));
    document.body.dataset.wave = String(this.wave);
    document.body.dataset.kills = String(this.kills);
    document.body.dataset.bots = String(aliveBots);
    document.body.dataset.ads = String(adsNow);
    document.body.dataset.freeaim = `${this.freeAimYaw.toFixed(3)},${this.freeAimPitch.toFixed(3)}`;
    document.body.dataset.exposure = this.exposure.toFixed(2);
    document.body.dataset.glare = this.glareLevel.toFixed(2);

    this.onHudUpdate({
      hp: Math.round(this.hp),
      stamina: Math.round(this.stamina),
      weaponId: this.activeWeapon,
      weaponName: spec.name,
      fireMode: spec.fireMode,
      ammoInMag: store.mag,
      magSize: spec.magSize,
      ammoReserve: store.reserve,
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / spec.reloadTime : 0,
      flashlightOn: attachments.flashlight && this.flashlightOn,
      laserOn: attachments.laser && this.laserOn,
      nvgOn: this.nvgOn,
      crouching: this.crouchBlend > 0.5,
      sprinting: this.wasSprinting,
      ads: this.adsBlend > 0.5,
      adsLocked: this.adsToggled,
      cantedAds: attachments.laser && this.laserOn && this.adsBlend > 0.4,
      lean: Number(this.effectiveLean.toFixed(2)),
      bodycamMount: this.loadout.bodycamMount,
      freeAimYaw: Number(this.freeAimYaw.toFixed(3)),
      freeAimPitch: Number(this.freeAimPitch.toFixed(3)),
      exposure: Number(this.exposure.toFixed(2)),
      glare: Number(this.glareLevel.toFixed(2)),
      kills: this.kills,
      botsRemaining: aliveBots,
      totalBots: this.botVisuals.length,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      elapsedSeconds: Math.round(this.elapsedSeconds),
      wave: this.wave,
      networkStatus: this.networkStatus,
      peerCount: this.remoteVisuals.size,
      outcome: this.outcome,
      damageFlash: this.damageFlash,
      hitMarker: this.hitMarker,
      alertText: this.alertText,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.ws?.close();
    this.mats.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}

const DEFAULT_REMOTE_WEAPONS: OperatorLoadout['weapons'] = {
  m4a1: { optic: 'holographic', flashlight: true, laser: true, camo: 'obsidian' },
  glock17: { optic: 'red_dot', flashlight: true, laser: false, camo: 'obsidian' },
};
