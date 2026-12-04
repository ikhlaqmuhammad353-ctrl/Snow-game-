import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { synthAudio } from '../audio/synthAudio';
import {
  COMBO_STEPS,
  FloatingPop,
  GameMode,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  MAP_DEFS,
  MapId,
  PowerUpId,
  SideMissionSnapshot,
  TRUCK_THEMES,
  TruckThemeId,
  UPGRADE_DEFS,
  UpgradeId,
  UpgradeLevels,
  getUpgradeCost,
  getWaveConfig,
} from '../types/game';
import {
  createBuriedPickupMesh,
  createCottage,
  createFairyLightStrand,
  createFencesInstanced,
  createGarageWorkshop,
  createGoldenDriftMesh,
  createIceLantern,
  createKnockableProp,
  createMysteryCrateMesh,
  createParkBench,
  createPineForestInstanced,
  createSkiLodgeChalet,
  createSkiRack,
  createSnowBird,
  createSnowman,
  createSnowplowTruck,
  createStreetLamp,
  createVillageMonument,
  createWinterDog,
  createWoodenBridge,
  SnowplowRig,
} from './models';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  buildVillageLayout,
  CELL_SIZE,
  CellSurface,
  FairyLightZone,
  generateWaveSnow,
  GRID_SIZE,
  gridToWorld,
  HALF_SPAN,
  SnowKind,
  VillageLayout,
  worldToGrid,
} from './villageLayout';

// Pre-allocated scratch objects to guarantee zero GC inside animation loop
const _vec3A = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _scaleA = new THREE.Vector3();
const _mat4A = new THREE.Matrix4();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _upAxis = new THREE.Vector3(0, 1, 0);

// Day-to-evening-to-night palette keyframes
const SKY_MORNING = new THREE.Color(0x9fc2e8);
const SKY_EVENING = new THREE.Color(0xc98b78);
const SKY_TWILIGHT = new THREE.Color(0x3a4268);
const SKY_NIGHT = new THREE.Color(0x141f38);

const SUN_MORNING = new THREE.Color(0xfff1dc);
const SUN_EVENING = new THREE.Color(0xffaa6e);
const SUN_NIGHT = new THREE.Color(0x7ca2db);

const HEMI_SKY_DAY = new THREE.Color(0xc4e0ff);
const HEMI_SKY_NIGHT = new THREE.Color(0x5272a8);
const HEMI_GND_DAY = new THREE.Color(0x6b7c96);
const HEMI_GND_NIGHT = new THREE.Color(0x28344d);
const SKY_COCOA_SUNSET = new THREE.Color(0xf6b36d);
const SUN_COCOA_WARM = new THREE.Color(0xffca6b);

interface SprayParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  size: number;
  life: number;
  maxLife: number;
  colorHex: number;
}

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface SnowPileMound {
  active: boolean;
  x: number;
  z: number;
  scale: number;
  life: number;
  maxLife: number;
}

interface BuriedPickup {
  active: boolean;
  uncovered: boolean;
  kind: 'gem' | 'boost';
  cellIdx: number;
  x: number;
  y: number;
  z: number;
  phase: number;
  mesh: THREE.Group;
}

interface GoldenDrift {
  active: boolean;
  x: number;
  z: number;
  phase: number;
  mesh: THREE.Group;
}

interface MysteryCrate {
  active: boolean;
  x: number;
  z: number;
  phase: number;
  mesh: THREE.Group;
}

interface FairyLightZoneState {
  zone: FairyLightZone;
  cellIndices: number[];
  lit: boolean;
  glowLevel: number;
  bulbMat: THREE.MeshStandardMaterial;
}

interface SnowBirdActor {
  mesh: THREE.Group;
  anchorX: number;
  anchorZ: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  hopProgress: number;
  waitTimer: number;
  hopping: boolean;
}

interface KnockableProp {
  active: boolean;
  knocked: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotZ: number;
  life: number;
  mesh: THREE.Group;
}

interface SideMissionInternal {
  id: string;
  kind: 'zone' | 'props' | 'combo' | 'golden';
  label: string;
  progress: number;
  target: number;
  rewardCoins: number;
  completed: boolean;
  zoneCells?: number[];
}

const BEST_SCORE_STORAGE_KEY = 'hearth_plow_best_score_v1';
const RUSH_BEST_STORAGE_KEY = 'hearth_plow_rush_best_v1';
const THEME_STORAGE_KEY = 'hearth_plow_themes_v1';
const MAP_STORAGE_KEY = 'hearth_plow_map_v1';
const GFX_STORAGE_KEY = 'hearth_plow_gfx_v1';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onFloatingPop: (pop: FloatingPop) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export class SnowPlowEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private textures!: ProceduralTextureSet;
  private layout!: VillageLayout;
  private truck!: SnowplowRig;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private garageRingMat!: THREE.MeshBasicMaterial;

  // Dynamic lighting & living world targets
  private mapGroup = new THREE.Group();
  private warmGlowMats: THREE.MeshStandardMaterial[] = [];
  private pineForestGroup: THREE.Group | null = null;
  private fairyZones: FairyLightZoneState[] = [];
  private winterDog: THREE.Group | null = null;
  private dogAngle = 0;
  private snowBirds: SnowBirdActor[] = [];
  private dayCycleSeconds = 12; // Starts in pleasant winter morning, glides into sunset & cozy night

  // Snow grid state
  private snowDepths = new Float32Array(GRID_SIZE * GRID_SIZE);
  private snowKinds = new Uint8Array(GRID_SIZE * GRID_SIZE);
  private snowInst!: THREE.InstancedMesh;
  private totalWaveSnowCells = 1;
  private clearedWaveSnowCells = 0;

  // Pooled particles & mounds
  private sprayPool: SprayParticle[] = [];
  private sprayInst!: THREE.InstancedMesh;
  private sprayCursor = 0;
  private sprayColorDirty = false;

  private moundPool: SnowPileMound[] = [];
  private moundInst!: THREE.InstancedMesh;
  private moundCursor = 0;

  private smokePool: SmokePuff[] = [];
  private smokeInst!: THREE.InstancedMesh;
  private smokeCursor = 0;
  private chimneyPositions: THREE.Vector3[] = [];
  private chimneySpawnTimer = 0;

  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowVel!: Float32Array;
  private activeSnowCount = 480;

  private pickups: BuriedPickup[] = [];
  private goldenDrifts: GoldenDrift[] = [];
  private mysteryCrates: MysteryCrate[] = [];
  private knockables: KnockableProp[] = [];
  private sideMissions: SideMissionInternal[] = [];

  // Input state
  private heldKeys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchThrottle = 0; // -1 brake/reverse, +1 gas
  private touchSteer = 0;    // -1 left, +1 right
  private touchBoost = false;

  // Game & truck physics state
  private phase: GamePhase = GamePhase.TITLE;
  private gameMode: GameMode = GameMode.CAREER;
  private mapId: MapId = MapId.CABIN_YARD;
  private truckPos = new THREE.Vector3(0, 0, 5.2);
  private truckHeading = Math.PI * 0.5;
  private truckSpeed = 0;
  private steerVisual = 0;
  private bodyRoll = 0;
  private bladeBounce = 0;

  private boostCharge = 1.0;
  private isBoosting = false;
  private boostCooldownLock = false;

  // Camera & visual mode state
  private camTarget = new THREE.Vector3(0, 0, 0);
  private camZoom = 0.96;
  private targetCamZoom = 0.96;
  private prePhotoZoom = 0.96;
  private photoMode = false;
  private filter8k = false;
  private graphicsQuality: GraphicsQuality = 'high';
  private shadowFrameCounter = 0;
  private shadowForceDirty = true;
  private shakeTrauma = 0;
  private frustumHalfHeight = 13.0;
  private isLandscapeView = true;
  private resizeObserver: ResizeObserver | null = null;
  private orientationTimer = 0;

  // Progression, themes & combo state
  private score = 0;
  private bestScore = 0;
  private rushBestScore = 0;
  private isNewBest = false;
  private timeRemaining = 60;
  private zenRegrowTimer = 0;
  private coins = 0;
  private waveCoinsEarned = 0;
  private totalTilesCleared = 0;
  private wave = 1;
  private comboStepIdx = 0;
  private combo = 1;
  private maxComboReached = 1;
  private comboTimer = 0;
  private streakCount = 0;
  private upgrades: UpgradeLevels = {
    [UpgradeId.BLADE_WIDTH]: 1,
    [UpgradeId.ENGINE_TORQUE]: 1,
    [UpgradeId.SALT_SPREADER]: 1,
    [UpgradeId.COMBO_THERMOS]: 1,
    [UpgradeId.SNOW_MAGNET]: 1,
  };
  private selectedTheme: TruckThemeId = TruckThemeId.CLASSIC_ORANGE;
  private unlockedThemes: TruckThemeId[] = [TruckThemeId.CLASSIC_ORANGE];

  // Crazy Cozy power-ups, bonus events, flash deals & milestones
  private lavaFrenzyTimer = 0;
  private giantTruckTimer = 0;
  private magnetStormTimer = 0;
  private comboFreezeTimer = 0;
  private cocoaHappyHourTimer = 0;
  private cocoaNextEventTimer = 28;
  private cocoaBlend = 0;
  private cocoaSparkleTimer = 0;
  private frenzySmokeTimer = 0;
  private flashDealUpgradeId: UpgradeId | null = null;
  private consecutiveWavesCleared = 0;
  private truckVisualScale = 1.0;

  // Loop & timing
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitTimer = 0;
  private popIdCounter = 1;
  private disposed = false;
  private nearGarage = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.loadPersistentProgress();

    this.initScene();
    this.setupWave(1, false);
    this.bindEvents();
    this.updateDayNightLighting(0);
    this.emitHud(true);

    this.lastTime = performance.now();
    this.startLoop();
  }

  private loadPersistentProgress(): void {
    try {
      const savedBest = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      if (savedBest) {
        const parsed = Number.parseInt(savedBest, 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          this.bestScore = parsed;
        }
      }
      const savedRushBest = localStorage.getItem(RUSH_BEST_STORAGE_KEY);
      if (savedRushBest) {
        const parsed = Number.parseInt(savedRushBest, 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          this.rushBestScore = parsed;
        }
      }
      const savedThemes = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedThemes) {
        const parsed = JSON.parse(savedThemes) as {
          selected?: TruckThemeId;
          unlocked?: TruckThemeId[];
        };
        if (Array.isArray(parsed.unlocked) && parsed.unlocked.length > 0) {
          const validIds = new Set(TRUCK_THEMES.map((t) => t.id));
          const filtered = parsed.unlocked.filter((id) => validIds.has(id));
          if (!filtered.includes(TruckThemeId.CLASSIC_ORANGE)) {
            filtered.unshift(TruckThemeId.CLASSIC_ORANGE);
          }
          this.unlockedThemes = filtered;
        }
        if (parsed.selected && this.unlockedThemes.includes(parsed.selected)) {
          this.selectedTheme = parsed.selected;
        }
      }
      const savedMap = localStorage.getItem(MAP_STORAGE_KEY) as MapId | null;
      if (savedMap && MAP_DEFS.some((m) => m.id === savedMap)) {
        this.mapId = savedMap;
      }
      const savedGfx = localStorage.getItem(GFX_STORAGE_KEY);
      if (savedGfx === 'high' || savedGfx === 'fast') {
        this.graphicsQuality = savedGfx;
      } else {
        const isCoarse =
          typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
        const lowCores =
          typeof navigator !== 'undefined' &&
          typeof navigator.hardwareConcurrency === 'number' &&
          navigator.hardwareConcurrency <= 4;
        this.graphicsQuality = this.isSoftwareGl || isCoarse || lowCores ? 'fast' : 'high';
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  private saveBestScore(): void {
    try {
      localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(this.bestScore));
    } catch {
      // Ignore
    }
  }

  private saveRushBestScore(): void {
    try {
      localStorage.setItem(RUSH_BEST_STORAGE_KEY, String(this.rushBestScore));
    } catch {
      // Ignore
    }
  }

  private saveThemes(): void {
    try {
      localStorage.setItem(
        THEME_STORAGE_KEY,
        JSON.stringify({ selected: this.selectedTheme, unlocked: this.unlockedThemes }),
      );
    } catch {
      // Ignore
    }
  }

  private addScore(points: number): void {
    this.score += points;
    if (this.gameMode === GameMode.TIME_RUSH) {
      if (this.score > this.rushBestScore) {
        this.rushBestScore = this.score;
        this.isNewBest = true;
        this.saveRushBestScore();
      }
    } else if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
      this.saveBestScore();
    }
  }

  private initScene(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.outline = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = SKY_MORNING.clone();
    this.scene.fog = new THREE.FogExp2(SKY_MORNING.getHex(), 0.0095);

    // Studio environment reflection via RoomEnvironment on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Orthographic Isometric Camera tuned for wide landscape sightlines & adaptive portrait view
    this.isLandscapeView = aspect >= 1.15;
    this.frustumHalfHeight = this.computeAdaptiveHalfHeight(aspect);
    const defaultZoom = this.isLandscapeView ? 0.94 : 1.0;
    this.camZoom = defaultZoom;
    this.targetCamZoom = defaultZoom;
    this.prePhotoZoom = defaultZoom;

    this.camera = new THREE.OrthographicCamera(
      -this.frustumHalfHeight * aspect,
      this.frustumHalfHeight * aspect,
      this.frustumHalfHeight,
      -this.frustumHalfHeight,
      -20,
      210,
    );
    this.camera.position.set(30, 24.5, 30);
    this.camera.lookAt(0, 0, 0);

    // Warm/cool 3-point lighting rig (1 shadow caster)
    this.hemiLight = new THREE.HemisphereLight(0xc4e0ff, 0x6b7c96, 1.0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 2.0);
    this.keyLight.position.set(22, 32, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(this.isSoftwareGl ? 512 : 1024, this.isSoftwareGl ? 512 : 1024);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 90;
    const d = 28;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x88b4ef, 0.45);
    rimLight.position.set(-24, 16, -22);
    this.scene.add(rimLight);

    // Procedural Textures & Village Layout
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.scene.add(this.mapGroup);
    this.layout = buildVillageLayout(this.mapId);

    this.buildEnvironmentMeshes();
    this.buildSnowGridMesh();
    this.buildParticlePools();
    this.buildSnowfallPoints();

    // Hero Snowplow Truck
    this.truck = createSnowplowTruck(this.textures);
    this.truck.applyUpgrades(this.upgrades);
    const activeTheme =
      TRUCK_THEMES.find((t) => t.id === this.selectedTheme) ?? TRUCK_THEMES[0];
    this.truck.applyTheme(activeTheme);
    this.truck.root.position.copy(this.truckPos);
    this.truck.root.rotation.y = this.truckHeading;
    this.scene.add(this.truck.root);

    this.applyRendererQuality();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private disposeObject3D(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !mesh.geometry.userData?.shared) {
          mesh.geometry.dispose();
        }
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  }

  private clearMapGroup(): void {
    this.warmGlowMats = [];
    this.chimneyPositions = [];
    this.fairyZones = [];
    this.snowBirds = [];
    this.winterDog = null;
    this.pineForestGroup = null;

    this.disposeObject3D(this.mapGroup);
    while (this.mapGroup.children.length > 0) {
      this.mapGroup.remove(this.mapGroup.children[0]);
    }
    this.shadowForceDirty = true;
  }

  private buildEnvironmentMeshes(): void {
    // 1. Extended snow terrain floor (240x240 so world never shows empty void)
    const outerGroundGeo = new THREE.PlaneGeometry(240, 240);
    outerGroundGeo.rotateX(-Math.PI / 2);
    const outerGroundMat = new THREE.MeshStandardMaterial({
      map: this.textures.outerSnowMap,
      roughness: 0.72,
      metalness: 0.02,
    });
    const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
    outerGround.position.y = -0.02;
    outerGround.receiveShadow = false;
    this.mapGroup.add(outerGround);

    // 2. Cobblestone Village Road Base (56x56 at y=0.0, exposed when snow is plowed)
    const cobbleGeo = new THREE.PlaneGeometry(56, 56);
    cobbleGeo.rotateX(-Math.PI / 2);
    const cobbleMat = new THREE.MeshStandardMaterial({
      map: this.textures.cobblestoneMap,
      bumpMap: this.textures.cobblestoneBump,
      bumpScale: 0.04,
      roughness: 0.44,
      metalness: 0.12,
    });
    const cobblePlane = new THREE.Mesh(cobbleGeo, cobbleMat);
    cobblePlane.position.y = 0.0;
    cobblePlane.receiveShadow = true;
    this.mapGroup.add(cobblePlane);

    // 3. Frozen Scenic Ponds / Lakes
    for (const ps of this.layout.pondSurfaces) {
      const pondGeo = new THREE.CircleGeometry(1, 32);
      pondGeo.rotateX(-Math.PI / 2);
      pondGeo.scale(ps.rx, 1, ps.rz);
      const pondMat = new THREE.MeshPhysicalMaterial({
        color: 0x7cbde8,
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const pondMesh = new THREE.Mesh(pondGeo, pondMat);
      pondMesh.position.set(ps.x, 0.022, ps.z);
      pondMesh.receiveShadow = true;
      this.mapGroup.add(pondMesh);

      const pondRimGeo = new THREE.TorusGeometry(1, 0.065, 8, 32);
      pondRimGeo.rotateX(Math.PI / 2);
      pondRimGeo.scale(ps.rx, 0.34, ps.rz);
      const pondRim = new THREE.Mesh(
        pondRimGeo,
        new THREE.MeshStandardMaterial({ color: 0xe9f2ff, roughness: 0.68 }),
      );
      pondRim.position.set(ps.x, 0.05, ps.z);
      pondRim.receiveShadow = true;
      this.mapGroup.add(pondRim);
    }

    // 4. Glowing Amber Garage Service Pad
    const ringGeo = new THREE.RingGeometry(1.75, 2.2, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.garageRingMat = new THREE.MeshBasicMaterial({
      color: 0xffbe42,
      transparent: true,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const garageRing = new THREE.Mesh(ringGeo, this.garageRingMat);
    garageRing.position.set(this.layout.garageZone.x, 0.03, this.layout.garageZone.z);
    this.mapGroup.add(garageRing);

    // 5. Structures (Cottages, Chalets, Bridges, Benches, Ice Lanterns, Ski Racks, Garage, Monument, Snowmen, Streetlamps)
    for (const s of this.layout.structures) {
      let obj: THREE.Group;
      if (s.kind === 'cottage') {
        obj = createCottage(s.variant ?? 0, this.textures);
        if (obj.userData.glowMat) {
          this.warmGlowMats.push(obj.userData.glowMat as THREE.MeshStandardMaterial);
        }
        const localChimney = new THREE.Vector3(1.2, 4.95, -0.8);
        localChimney.applyAxisAngle(_upAxis, s.rotationY);
        localChimney.add(new THREE.Vector3(s.x, 0, s.z));
        this.chimneyPositions.push(localChimney);
      } else if (s.kind === 'chalet') {
        obj = createSkiLodgeChalet(s.variant ?? 0, this.textures);
        if (obj.userData.glowMat) {
          this.warmGlowMats.push(obj.userData.glowMat as THREE.MeshStandardMaterial);
        }
        const localCh = (obj.userData.chimneyLocal as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(1.65, 5.8, -1.0);
        localCh.applyAxisAngle(_upAxis, s.rotationY);
        localCh.add(new THREE.Vector3(s.x, 0, s.z));
        this.chimneyPositions.push(localCh);
      } else if (s.kind === 'bridge') {
        obj = createWoodenBridge(this.textures);
      } else if (s.kind === 'bench') {
        obj = createParkBench(this.textures);
      } else if (s.kind === 'skiRack') {
        obj = createSkiRack(this.textures);
      } else if (s.kind === 'iceLantern') {
        obj = createIceLantern(this.textures);
        if (obj.userData.glowMat) {
          this.warmGlowMats.push(obj.userData.glowMat as THREE.MeshStandardMaterial);
        }
      } else if (s.kind === 'garage') {
        obj = createGarageWorkshop(this.textures);
      } else if (s.kind === 'monument') {
        obj = createVillageMonument(this.textures);
      } else if (s.kind === 'snowman') {
        obj = createSnowman(this.textures);
      } else {
        obj = createStreetLamp(this.textures);
        if (obj.userData.glowMat) {
          this.warmGlowMats.push(obj.userData.glowMat as THREE.MeshStandardMaterial);
        }
      }
      obj.position.set(s.x, 0, s.z);
      obj.rotation.y = s.rotationY;
      this.mapGroup.add(obj);
    }

    // 6. Instanced Frosted Pine Forest & Perimeter Split-Rail Fences
    this.pineForestGroup = createPineForestInstanced(this.layout.treePositions);
    this.mapGroup.add(this.pineForestGroup);
    this.mapGroup.add(createFencesInstanced(this.layout.fenceSegments));

    // 7. Cozy Yard Fairy Light Strands (ignite when adjacent zone is cleared)
    for (const z of this.layout.fairyLightZones) {
      const strand = createFairyLightStrand(z);
      this.mapGroup.add(strand);

      const cellIndices: number[] = [];
      for (const idx of this.layout.plowableIndices) {
        const gx = idx % GRID_SIZE;
        const gz = Math.floor(idx / GRID_SIZE);
        const pt = gridToWorld(gx, gz);
        if (Math.hypot(pt.x - z.checkX, pt.z - z.checkZ) <= z.checkRadius) {
          cellIndices.push(idx);
        }
      }

      this.fairyZones.push({
        zone: z,
        cellIndices,
        lit: false,
        glowLevel: 0,
        bulbMat: strand.userData.bulbMat as THREE.MeshStandardMaterial,
      });
    }

    // 8. Living Cozy Critters: Fluffy Winter Pup + Hopping Snow Birds
    this.winterDog = createWinterDog(this.textures);
    this.winterDog.position.set(this.layout.dogOrbit.x + this.layout.dogOrbit.rx, 0, this.layout.dogOrbit.z);
    this.mapGroup.add(this.winterDog);

    this.layout.birdAnchors.forEach(([bx, bz], i) => {
      const mesh = createSnowBird(i, this.textures);
      mesh.position.set(bx, 0, bz);
      this.mapGroup.add(mesh);
      this.snowBirds.push({
        mesh,
        anchorX: bx,
        anchorZ: bz,
        x: bx,
        z: bz,
        targetX: bx,
        targetZ: bz,
        hopProgress: 0,
        waitTimer: 0.4 + i * 0.55,
        hopping: false,
      });
    });
  }

  private buildSnowGridMesh(): void {
    const cellGeo = new THREE.BoxGeometry(CELL_SIZE * 1.08, 0.36, CELL_SIZE * 1.08);
    cellGeo.translate(0, 0.18, 0);
    const cellMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.02,
    });

    const total = GRID_SIZE * GRID_SIZE;
    this.snowInst = new THREE.InstancedMesh(cellGeo, cellMat, total);
    this.snowInst.castShadow = false;
    this.snowInst.receiveShadow = true;
    this.snowInst.frustumCulled = false;

    this.resetParkSnowGrid();
    this.snowInst.computeBoundingSphere();
    this.scene.add(this.snowInst);
  }

  private resetParkSnowGrid(): void {
    const total = GRID_SIZE * GRID_SIZE;
    for (let idx = 0; idx < total; idx++) {
      const surf = this.layout.surfaces[idx];
      if (surf === CellSurface.PARK) {
        const hash = Math.abs(Math.sin(idx * 91.7) * 43758.5) % 1;
        this.snowDepths[idx] = 0.52 + hash * 0.28;
        this.snowKinds[idx] = SnowKind.LIGHT;
      } else {
        this.snowDepths[idx] = 0;
        this.snowKinds[idx] = SnowKind.NONE;
      }
      this.updateSnowCellInstance(idx);
    }
    this.snowInst.instanceMatrix.needsUpdate = true;
    if (this.snowInst.instanceColor) this.snowInst.instanceColor.needsUpdate = true;
  }

  private updateSnowCellInstance(idx: number): void {
    const depth = this.snowDepths[idx];
    const gx = idx % GRID_SIZE;
    const gz = Math.floor(idx / GRID_SIZE);
    const { x, z } = gridToWorld(gx, gz);

    if (depth <= 0.01) {
      _vec3A.set(x, -1, z);
      _quatA.identity();
      _scaleA.set(0, 0, 0);
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.snowInst.setMatrixAt(idx, _mat4A);
      return;
    }

    const surf = this.layout.surfaces[idx];
    const kind = this.snowKinds[idx];
    const heightScale =
      surf === CellSurface.PARK
        ? 0.9 + depth * 0.65
        : kind === SnowKind.DEEP
        ? 1.15 + depth * 0.75
        : kind === SnowKind.ICE
        ? 0.42
        : 0.55 + depth * 0.48;

    _vec3A.set(x, 0.008, z);
    _quatA.identity();
    _scaleA.set(1.0, heightScale, 1.0);
    _mat4A.compose(_vec3A, _quatA, _scaleA);
    this.snowInst.setMatrixAt(idx, _mat4A);

    if (kind === SnowKind.ICE) {
      _colorA.setHex(0x9bd2f8);
    } else if (kind === SnowKind.DEEP) {
      _colorA.setHex(0xdce8fa);
    } else if (surf === CellSurface.PARK) {
      _colorA.setHex(0xedf4ff);
    } else {
      _colorA.setHex(0xf5f9ff);
    }
    this.snowInst.setColorAt(idx, _colorA);
  }

  private buildParticlePools(): void {
    // 1. Snow Spray Pool (160 chunks optimized for 60 FPS across desktop & mobile)
    const sprayCount = 160;
    const sprayGeo = new THREE.IcosahedronGeometry(0.16, 0);
    const sprayMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.5,
    });
    this.sprayInst = new THREE.InstancedMesh(sprayGeo, sprayMat, sprayCount);
    this.sprayInst.frustumCulled = false;

    for (let i = 0; i < sprayCount; i++) {
      this.sprayPool.push({
        active: false,
        x: 0,
        y: -5,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        size: 1,
        life: 0,
        maxLife: 0.5,
        colorHex: 0xf4f9ff,
      });
      _vec3A.set(0, -10, 0);
      _quatA.identity();
      _scaleA.set(0, 0, 0);
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.sprayInst.setMatrixAt(i, _mat4A);
      _colorA.setHex(0xf4f9ff);
      this.sprayInst.setColorAt(i, _colorA);
    }
    this.sprayInst.instanceMatrix.needsUpdate = true;
    if (this.sprayInst.instanceColor) this.sprayInst.instanceColor.needsUpdate = true;
    this.scene.add(this.sprayInst);

    // 2. Soft Snow-Pile Berm Mounds left alongside the plow blade edge (72 mounds)
    const moundCount = 72;
    const moundGeo = new THREE.SphereGeometry(0.28, 10, 8);
    moundGeo.scale(1.2, 0.58, 1.2);
    const moundMat = new THREE.MeshStandardMaterial({
      color: 0xeaf2ff,
      roughness: 0.65,
    });
    this.moundInst = new THREE.InstancedMesh(moundGeo, moundMat, moundCount);
    this.moundInst.frustumCulled = false;
    this.moundInst.receiveShadow = true;

    for (let i = 0; i < moundCount; i++) {
      this.moundPool.push({
        active: false,
        x: 0,
        z: 0,
        scale: 1,
        life: 0,
        maxLife: 7,
      });
      _vec3A.set(0, -10, 0);
      _scaleA.set(0, 0, 0);
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.moundInst.setMatrixAt(i, _mat4A);
    }
    this.moundInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this.moundInst);

    // 3. Cozy Smoke / Steam Pool (56 puffs)
    const smokeCount = 56;
    const smokeGeo = new THREE.IcosahedronGeometry(0.26, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf7,
      roughness: 0.95,
      transparent: true,
      opacity: 0.6,
    });
    this.smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
    this.smokeInst.frustumCulled = false;
    for (let i = 0; i < smokeCount; i++) {
      this.smokePool.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vy: 0,
        vx: 0,
        vz: 0,
        life: 0,
        maxLife: 2,
        baseScale: 1,
      });
      _vec3A.set(0, -10, 0);
      _scaleA.set(0, 0, 0);
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.smokeInst.setMatrixAt(i, _mat4A);
    }
    this.smokeInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this.smokeInst);
  }

  private buildSnowfallPoints(): void {
    const count = 480;
    const geo = new THREE.BufferGeometry();
    this.snowPositions = new Float32Array(count * 3);
    this.snowVel = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 76;
      this.snowPositions[i * 3 + 1] = Math.random() * 24;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 76;
      this.snowVel[i] = 1.6 + Math.random() * 1.8;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.textures.snowflakeSprite,
      size: 0.44,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      color: 0xf4f9ff,
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.scene.add(this.snowPoints);
  }

  // setupWave merged into chunk above
  private resetTransientPools(resetMoundsOnly = false): void {
    for (let i = 0; i < this.moundPool.length; i++) {
      this.moundPool[i].active = false;
      _vec3A.set(0, -10, 0);
      _quatA.identity();
      _scaleA.set(0, 0, 0);
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.moundInst.setMatrixAt(i, _mat4A);
    }
    this.moundInst.instanceMatrix.needsUpdate = true;

    if (resetMoundsOnly) return;

    for (let i = 0; i < this.sprayPool.length; i++) {
      this.sprayPool[i].active = false;
      _vec3A.set(0, -10, 0);
      _quatA.identity();
      _scaleA.set(0, 0, 0);
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.sprayInst.setMatrixAt(i, _mat4A);
    }
    this.sprayInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.smokePool.length; i++) {
      this.smokePool[i].active = false;
      _vec3A.set(0, -10, 0);
      _quatA.identity();
      _scaleA.set(0, 0, 0);
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.smokeInst.setMatrixAt(i, _mat4A);
    }
    this.smokeInst.instanceMatrix.needsUpdate = true;
  }

  private setupWave(waveNum: number, keepTruckPos: boolean): void {
    this.wave = waveNum;
    this.waveCoinsEarned = 0;
    const waveCfg = getWaveConfig(waveNum);

    this.totalWaveSnowCells = Math.max(
      1,
      generateWaveSnow(this.layout, waveCfg, this.snowDepths, this.snowKinds),
    );
    this.clearedWaveSnowCells = 0;

    for (let i = 0; i < this.layout.plowableIndices.length; i++) {
      this.updateSnowCellInstance(this.layout.plowableIndices[i]);
    }
    this.snowInst.instanceMatrix.needsUpdate = true;
    if (this.snowInst.instanceColor) this.snowInst.instanceColor.needsUpdate = true;

    this.resetTransientPools(keepTruckPos);

    // Reset yard fairy lights for the new snowfall wave
    for (const fz of this.fairyZones) {
      fz.lit = false;
      fz.glowLevel = 0;
      fz.bulbMat.emissiveIntensity = 0.08;
    }

    // Spawn 1–2 Golden Mega Snow Drifts per wave
    for (const gd of this.goldenDrifts) {
      this.disposeObject3D(gd.mesh);
      this.scene.remove(gd.mesh);
    }
    this.goldenDrifts = [];

    const roadCells = this.layout.plowableIndices.filter(
      (idx) => this.layout.surfaces[idx] === CellSurface.ROAD,
    );
    let goldenPlaced = 0;
    let goldenGuard = 0;
    while (goldenPlaced < waveCfg.goldenDriftCount && goldenGuard < 400 && roadCells.length > 0) {
      goldenGuard++;
      const cellIdx = roadCells[Math.floor(Math.random() * roadCells.length)];
      const gx = cellIdx % GRID_SIZE;
      const gz = Math.floor(cellIdx / GRID_SIZE);
      const { x, z } = gridToWorld(gx, gz);
      if (Math.hypot(x - this.truckPos.x, z - this.truckPos.z) < 9.5) continue;
      if (this.goldenDrifts.some((g) => Math.hypot(g.x - x, g.z - z) < 12.0)) continue;

      // Ensure a lush 3x3 snow drift cluster beneath the Golden Mega Drift
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          const ngx = gx + ox;
          const ngz = gz + oz;
          if (ngx < 0 || ngx >= GRID_SIZE || ngz < 0 || ngz >= GRID_SIZE) continue;
          const nIdx = ngz * GRID_SIZE + ngx;
          if (this.layout.surfaces[nIdx] === CellSurface.ROAD) {
            if (this.snowDepths[nIdx] <= 0.01) {
              this.totalWaveSnowCells++;
            }
            this.snowDepths[nIdx] = 0.96;
            this.snowKinds[nIdx] = SnowKind.DEEP;
            this.updateSnowCellInstance(nIdx);
          }
        }
      }

      const mesh = createGoldenDriftMesh();
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);
      this.goldenDrifts.push({
        active: true,
        x,
        z,
        phase: Math.random() * Math.PI * 2,
        mesh,
      });
      goldenPlaced++;
    }
    this.snowInst.instanceMatrix.needsUpdate = true;
    if (this.snowInst.instanceColor) this.snowInst.instanceColor.needsUpdate = true;

    // Spawn 2–3 Glowing Mystery Ice Crates per wave
    for (const mc of this.mysteryCrates) {
      this.disposeObject3D(mc.mesh);
      this.scene.remove(mc.mesh);
    }
    this.mysteryCrates = [];

    let cratePlaced = 0;
    let crateGuard = 0;
    while (cratePlaced < waveCfg.mysteryCrateCount && crateGuard < 400 && roadCells.length > 0) {
      crateGuard++;
      const cellIdx = roadCells[Math.floor(Math.random() * roadCells.length)];
      const gx = cellIdx % GRID_SIZE;
      const gz = Math.floor(cellIdx / GRID_SIZE);
      const { x, z } = gridToWorld(gx, gz);
      if (Math.hypot(x - this.truckPos.x, z - this.truckPos.z) < 6.5) continue;
      if (this.goldenDrifts.some((g) => Math.hypot(g.x - x, g.z - z) < 5.0)) continue;
      if (this.mysteryCrates.some((c) => Math.hypot(c.x - x, c.z - z) < 9.5)) continue;

      const mesh = createMysteryCrateMesh(this.textures);
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);
      this.mysteryCrates.push({
        active: true,
        x,
        z,
        phase: Math.random() * Math.PI * 2,
        mesh,
      });
      cratePlaced++;
    }

    // Spawn buried gems & boost pickups under snowdrifts!
    for (const pk of this.pickups) {
      this.disposeObject3D(pk.mesh);
      this.scene.remove(pk.mesh);
    }
    this.pickups = [];

    const snowCoveredCells = this.layout.plowableIndices.filter(
      (idx) => this.snowDepths[idx] > 0.35,
    );
    let placed = 0;
    let guard = 0;
    while (placed < waveCfg.pickupCount && guard < 600 && snowCoveredCells.length > 0) {
      guard++;
      const cellIdx = snowCoveredCells[Math.floor(Math.random() * snowCoveredCells.length)];
      const gx = cellIdx % GRID_SIZE;
      const gz = Math.floor(cellIdx / GRID_SIZE);
      const { x, z } = gridToWorld(gx, gz);
      if (Math.hypot(x - this.truckPos.x, z - this.truckPos.z) < 5.5) continue;
      if (this.pickups.some((p) => Math.hypot(p.x - x, p.z - z) < 4.5)) continue;
      if (this.goldenDrifts.some((g) => Math.hypot(g.x - x, g.z - z) < 3.2)) continue;

      const kind: 'gem' | 'boost' = placed % 4 === 3 ? 'boost' : 'gem';
      const mesh = createBuriedPickupMesh(kind);
      // Buried beneath the snow drift, just barely glittering at the top!
      mesh.position.set(x, 0.24, z);
      mesh.scale.setScalar(0.38);
      this.scene.add(mesh);
      this.pickups.push({
        active: true,
        uncovered: false,
        kind,
        cellIdx,
        x,
        y: 0.24,
        z,
        phase: Math.random() * Math.PI * 2,
        mesh,
      });
      placed++;
    }

    // Spawn knockable snow props
    for (const kp of this.knockables) {
      this.disposeObject3D(kp.mesh);
      this.scene.remove(kp.mesh);
    }
    this.knockables = [];
    for (const sp of this.layout.knockableSpawns) {
      const mesh = createKnockableProp(sp.kind, this.textures);
      mesh.position.set(sp.x, 0, sp.z);
      mesh.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(mesh);
      this.knockables.push({
        active: true,
        knocked: false,
        x: sp.x,
        y: 0,
        z: sp.z,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotZ: 0,
        life: 0,
        mesh,
      });
    }

    if (!keepTruckPos) {
      this.truckPos.set(this.layout.spawnPos.x, 0, this.layout.spawnPos.z);
      this.truckHeading = this.layout.spawnPos.heading;
      this.truckSpeed = 0;
      this.truck.root.position.copy(this.truckPos);
      this.truck.root.rotation.y = this.truckHeading;
      this.camTarget.copy(this.truckPos);
    }

    this.initWaveSideMissions(waveNum);
  }

  private initWaveSideMissions(waveNum: number): void {
    if (this.gameMode !== GameMode.CAREER) {
      this.sideMissions = [];
      return;
    }
    const zone = this.layout.missionZone;
    const zoneCells: number[] = [];
    for (const idx of this.layout.plowableIndices) {
      const gx = idx % GRID_SIZE;
      const gz = Math.floor(idx / GRID_SIZE);
      const pt = gridToWorld(gx, gz);
      if (
        this.snowDepths[idx] > 0.02 &&
        Math.hypot(pt.x - zone.x, pt.z - zone.z) <= zone.radius
      ) {
        zoneCells.push(idx);
      }
    }
    const zoneTarget = Math.max(1, Math.round(zoneCells.length * 0.78));

    const areaMission: SideMissionInternal = {
      id: `zone-${waveNum}`,
      kind: 'zone',
      label: zone.label,
      progress: 0,
      target: zoneTarget,
      rewardCoins: 40,
      completed: false,
      zoneCells,
    };

    const actionMode = waveNum % 3;
    let actionMission: SideMissionInternal;
    if (actionMode === 1) {
      actionMission = {
        id: `props-${waveNum}`,
        kind: 'props',
        label: 'Smash 3 Snow Props',
        progress: 0,
        target: 3,
        rewardCoins: 35,
        completed: false,
      };
    } else if (actionMode === 2) {
      const comboGoal = waveNum <= 2 ? 3 : 4;
      actionMission = {
        id: `combo-${waveNum}`,
        kind: 'combo',
        label: `Hit a ${comboGoal}x Combo`,
        progress: Math.floor(this.combo),
        target: comboGoal,
        rewardCoins: 45,
        completed: false,
      };
    } else {
      actionMission = {
        id: `golden-${waveNum}`,
        kind: 'golden',
        label: 'Crack a Golden Drift',
        progress: 0,
        target: 1,
        rewardCoins: 50,
        completed: false,
      };
    }

    this.sideMissions = [areaMission, actionMission];
  }

  private awardPointsAndCoins(basePoints: number, baseCoins: number): { pts: number; coins: number } {
    const happyMult = this.cocoaHappyHourTimer > 0 ? 2 : 1;
    const pts = Math.round(basePoints * happyMult);
    const coins = Math.round(baseCoins * happyMult);
    if (pts > 0) this.addScore(pts);
    if (coins > 0) {
      this.coins += coins;
      this.waveCoinsEarned += coins;
    }
    return { pts, coins };
  }

  private completeSideMission(m: SideMissionInternal): void {
    if (m.completed) return;
    m.completed = true;
    m.progress = m.target;
    const { coins } = this.awardPointsAndCoins(m.rewardCoins * 8, m.rewardCoins);
    synthAudio.playFairyLightsOn();
    this.spawnFloatingPop(`MISSION DONE! +${coins} Coins`, this.truckPos, 'star');
    this.emitHud(true);
  }

  private rollFlashDeal(): void {
    const candidates = UPGRADE_DEFS.filter((d) => this.upgrades[d.id] < d.maxLevel);
    if (candidates.length === 0) {
      this.flashDealUpgradeId = null;
      return;
    }
    const pool =
      candidates.length > 1 && this.flashDealUpgradeId
        ? candidates.filter((d) => d.id !== this.flashDealUpgradeId)
        : candidates;
    this.flashDealUpgradeId = pool[Math.floor(Math.random() * pool.length)].id;
  }

  private unlockVipGoldenTheme(): void {
    if (this.unlockedThemes.includes(TruckThemeId.VIP_GOLDEN)) return;
    const vipTheme = TRUCK_THEMES.find((t) => t.id === TruckThemeId.VIP_GOLDEN);
    if (!vipTheme) return;

    this.unlockedThemes = [...this.unlockedThemes, TruckThemeId.VIP_GOLDEN];
    this.selectedTheme = TruckThemeId.VIP_GOLDEN;
    this.truck.applyTheme(vipTheme);
    this.saveThemes();
    synthAudio.playVipUnlock();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
    this.spawnFloatingPop('VIP GOLDEN PLOW UNLOCKED!', this.truckPos, 'star');
    this.emitHud(true);
  }

  private computeAdaptiveHalfHeight(aspect: number): number {
    // Wide landscape framing keeps vertical FOV tight & horizontal sightlines broad;
    // Portrait smoothly expands vertical frustum so left/right roads never clip.
    if (aspect >= 1.2) {
      return 12.8;
    }
    return THREE.MathUtils.clamp(15.6 / Math.max(aspect, 0.52), 14.0, 23.5);
  }

  private bindEvents(): void {
    synthAudio.bindGestureUnlock();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('keydown', this.handleKeyDown, { capture: true });
    window.addEventListener('keyup', this.handleKeyUp, { capture: true });
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleContextRestored = (): void => {
    this.shadowForceDirty = true;
    this.applyRendererQuality();
  };

  private applyRendererQuality(): void {
    const isFast = this.isSoftwareGl || this.graphicsQuality === 'fast';
    const dpr = window.devicePixelRatio || 1;
    const baseDpr = isFast ? 1 : Math.min(dpr, 1.5);
    const targetDpr = isFast
      ? this.filter8k
        ? Math.min(dpr, 1.25)
        : 1
      : this.filter8k
      ? Math.min(dpr * 1.25, 2.0)
      : baseDpr;
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.toneMappingExposure = this.filter8k ? 1.18 : 1.1;
    this.scene.environmentIntensity = this.filter8k ? 1.3 : 1.0;

    // Scale active falling snow particles & shadow map resolution cleanly
    this.activeSnowCount = isFast ? 240 : 480;
    if (this.snowPoints?.geometry) {
      this.snowPoints.geometry.setDrawRange(0, this.activeSnowCount);
    }

    const desiredShadowSize = isFast ? 512 : 1024;
    if (this.keyLight && this.keyLight.shadow.mapSize.x !== desiredShadowSize) {
      this.keyLight.shadow.mapSize.set(desiredShadowSize, desiredShadowSize);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
      this.shadowForceDirty = true;
    }
  }

  private handleOrientationChange = (): void => {
    this.handleResize();
    clearTimeout(this.orientationTimer);
    this.orientationTimer = window.setTimeout(() => this.handleResize(), 160);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;

    this.isLandscapeView = aspect >= 1.15;
    this.frustumHalfHeight = this.computeAdaptiveHalfHeight(aspect);

    this.camera.left = -this.frustumHalfHeight * aspect;
    this.camera.right = this.frustumHalfHeight * aspect;
    this.camera.top = this.frustumHalfHeight;
    this.camera.bottom = -this.frustumHalfHeight;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.applyRendererQuality();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (
      e.code === 'Space' ||
      e.code.startsWith('Arrow') ||
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD'
    ) {
      e.preventDefault();
    }
    this.heldKeys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.heldKeys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.touchThrottle = 0;
    this.touchSteer = 0;
    this.touchBoost = false;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.handleWindowBlur();
      if (this.phase === GamePhase.PLAYING) {
        this.setPhase(GamePhase.PAUSED);
      }
    } else {
      this.lastTime = performance.now();
      synthAudio.unlock();
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    const delta = Math.sign(e.deltaY) * -0.08;
    this.targetCamZoom = THREE.MathUtils.clamp(this.targetCamZoom + delta, 0.72, 1.65);
  };

  // Public API for React UI
  public startGame(): void {
    this.restartRun();
  }

  private resetPowerUpsAndCombo(): void {
    this.comboStepIdx = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.streakCount = 0;
    this.lavaFrenzyTimer = 0;
    this.giantTruckTimer = 0;
    this.magnetStormTimer = 0;
    this.comboFreezeTimer = 0;
    this.cocoaHappyHourTimer = 0;
    this.cocoaBlend = 0;
    this.truckVisualScale = 1.0;
    this.truck.root.scale.setScalar(1.0);
    this.truck.setLavaFrenzy(false, 0);
  }

  public setGameMode(nextMode: GameMode, startPlaying = false): void {
    this.gameMode = nextMode;
    this.timeRemaining = 60;
    this.zenRegrowTimer = 0;
    this.resetPowerUpsAndCombo();
    this.cocoaNextEventTimer = nextMode === GameMode.TIME_RUSH ? 18 : 28;
    if (startPlaying) {
      this.restartRun();
      return;
    }
    this.initWaveSideMissions(this.wave);
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.photoMode = false;
    this.heldKeys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.touchThrottle = 0;
    this.touchSteer = 0;
    this.touchBoost = false;
    synthAudio.updateContinuous(false, 0, 0, false);
    this.phase = GamePhase.TITLE;
    this.emitHud(true);
  }

  public setPhase(next: GamePhase): void {
    if (next === GamePhase.PLAYING) {
      synthAudio.unlock();
    }
    this.phase = next;
    if (next !== GamePhase.PLAYING) {
      this.heldKeys.clear();
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.touchThrottle = 0;
      this.touchSteer = 0;
      this.touchBoost = false;
      synthAudio.updateContinuous(false, 0, 0, false);
    }
    this.emitHud(true);
  }

  public selectMap(nextMapId: MapId, startPlaying = false, advanceWave = false): void {
    if (this.mapId === nextMapId && !startPlaying) return;
    this.mapId = nextMapId;
    try {
      localStorage.setItem(MAP_STORAGE_KEY, nextMapId);
    } catch {
      // Ignore
    }

    this.clearMapGroup();
    this.layout = buildVillageLayout(nextMapId);
    this.buildEnvironmentMeshes();
    this.resetParkSnowGrid();

    this.resetPowerUpsAndCombo();
    this.boostCharge = 1.0;
    this.boostCooldownLock = false;
    this.nearGarage = false;

    const targetWave = advanceWave ? this.wave + 1 : 1;
    if (!advanceWave) {
      this.timeRemaining = 60;
      this.zenRegrowTimer = 0;
      this.cocoaNextEventTimer = this.gameMode === GameMode.TIME_RUSH ? 18 : 28;
    }
    this.setupWave(targetWave, false);
    this.updateDayNightLighting(0);
    this.shadowForceDirty = true;

    if (startPlaying) {
      synthAudio.unlock();
      this.photoMode = false;
      this.phase = GamePhase.PLAYING;
    }
    this.emitHud(true);
  }

  public togglePhotoMode(force?: boolean): void {
    const next = force !== undefined ? force : !this.photoMode;
    if (next === this.photoMode) return;
    this.photoMode = next;
    if (next) {
      this.prePhotoZoom = this.targetCamZoom;
      this.targetCamZoom = 0.74;
      this.heldKeys.clear();
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.touchThrottle = 0;
      this.touchSteer = 0;
      this.touchBoost = false;
      synthAudio.updateContinuous(false, 0, 0, false);
    } else {
      this.targetCamZoom = this.prePhotoZoom;
    }
    this.emitHud(true);
  }

  public toggle8kFilter(force?: boolean): void {
    this.filter8k = force !== undefined ? force : !this.filter8k;
    this.applyRendererQuality();
    this.emitHud(true);
  }

  public toggleGraphicsQuality(force?: GraphicsQuality): void {
    this.graphicsQuality = force ?? (this.graphicsQuality === 'high' ? 'fast' : 'high');
    try {
      localStorage.setItem(GFX_STORAGE_KEY, this.graphicsQuality);
    } catch {
      // Ignore
    }
    this.applyRendererQuality();
    this.emitHud(true);
  }

  public unstuckTruck(): void {
    synthAudio.unlock();
    this.heldKeys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.touchThrottle = 0;
    this.touchSteer = 0;
    this.touchBoost = false;
    this.truckSpeed = 0;

    this.truckPos.set(this.layout.spawnPos.x, 0, this.layout.spawnPos.z);
    this.truckHeading = this.layout.spawnPos.heading;
    this.resolveTruckCollisions(this.truckPos.x, this.truckPos.z, 0, 1);

    this.truck.root.position.copy(this.truckPos);
    this.truck.root.rotation.y = this.truckHeading;
    this.camTarget.copy(this.truckPos);
    this.shadowForceDirty = true;

    if (this.phase === GamePhase.PAUSED) {
      this.phase = GamePhase.PLAYING;
    }
    synthAudio.playBoost();
    this.spawnFloatingPop('PLOW RESET TO CLEAR ROAD!', this.truckPos, 'combo');
    this.emitHud(true);
  }

  public adjustZoom(delta: number): void {
    this.targetCamZoom = THREE.MathUtils.clamp(this.targetCamZoom + delta, 0.68, 1.65);
  }

  public setTouchInput(
    x: number,
    y: number,
    boost: boolean,
    throttle = 0,
    steer = 0,
  ): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
    this.touchBoost = boost;
    this.touchThrottle = throttle;
    this.touchSteer = steer;
  }

  public toggleMute(): boolean {
    synthAudio.unlock();
    const m = synthAudio.toggleMute();
    this.emitHud(true);
    return m;
  }

  public toggleMusicMute(): boolean {
    synthAudio.unlock();
    const m = synthAudio.toggleMusicMute();
    this.emitHud(true);
    return m;
  }

  public buyUpgrade(id: UpgradeId): boolean {
    const def = UPGRADE_DEFS.find((u) => u.id === id);
    if (!def) return false;
    const lvl = this.upgrades[id];
    const cost = getUpgradeCost(def, lvl, this.flashDealUpgradeId);
    if (lvl >= def.maxLevel || this.coins < cost) return false;

    synthAudio.unlock();
    this.coins -= cost;
    const claimedDeal = this.flashDealUpgradeId === id;
    if (claimedDeal) {
      this.flashDealUpgradeId = null;
    }
    this.upgrades = { ...this.upgrades, [id]: lvl + 1 };
    this.truck.applyUpgrades(this.upgrades);
    synthAudio.playUpgrade();
    this.spawnFloatingPop(
      claimedDeal ? `50% DEAL! ${def.name}` : `Upgraded ${def.name}!`,
      this.truckPos,
      'star',
    );
    this.emitHud(true);
    return true;
  }

  public selectOrUnlockTheme(id: TruckThemeId): boolean {
    const theme = TRUCK_THEMES.find((t) => t.id === id);
    if (!theme) return false;

    const isUnlocked = this.unlockedThemes.includes(id);
    if (!isUnlocked) {
      if (theme.milestoneOnly || this.coins < theme.cost) return false;
      this.coins -= theme.cost;
      this.unlockedThemes = [...this.unlockedThemes, id];
      synthAudio.playUpgrade();
      this.spawnFloatingPop(`Unlocked ${theme.name}!`, this.truckPos, 'star');
    } else {
      synthAudio.playComboChime(4);
    }

    synthAudio.unlock();
    this.selectedTheme = id;
    this.truck.applyTheme(theme);
    this.saveThemes();
    this.emitHud(true);
    return true;
  }

  public startNextWave(): void {
    synthAudio.unlock();
    this.setupWave(this.wave + 1, true);
    this.phase = GamePhase.PLAYING;
    this.emitHud(true);
  }

  public restartRun(): void {
    synthAudio.unlock();
    this.photoMode = false;
    this.score = 0;
    this.isNewBest = false;
    this.timeRemaining = 60;
    this.zenRegrowTimer = 0;
    this.coins = 0;
    this.comboStepIdx = 0;
    this.combo = 1;
    this.maxComboReached = 1;
    this.comboTimer = 0;
    this.streakCount = 0;
    this.totalTilesCleared = 0;
    this.dayCycleSeconds = 12;
    this.lavaFrenzyTimer = 0;
    this.giantTruckTimer = 0;
    this.magnetStormTimer = 0;
    this.comboFreezeTimer = 0;
    this.cocoaHappyHourTimer = 0;
    this.cocoaNextEventTimer = this.gameMode === GameMode.TIME_RUSH ? 18 : 28;
    this.cocoaBlend = 0;
    this.flashDealUpgradeId = null;
    this.consecutiveWavesCleared = 0;
    this.truckVisualScale = 1.0;
    this.truck.root.scale.setScalar(1.0);
    this.truck.setLavaFrenzy(false, 0);
    this.upgrades = {
      [UpgradeId.BLADE_WIDTH]: 1,
      [UpgradeId.ENGINE_TORQUE]: 1,
      [UpgradeId.SALT_SPREADER]: 1,
      [UpgradeId.COMBO_THERMOS]: 1,
      [UpgradeId.SNOW_MAGNET]: 1,
    };
    this.truck.applyUpgrades(this.upgrades);
    this.setupWave(1, false);
    this.phase = GamePhase.PLAYING;
    this.emitHud(true);
  }

  private getMaxComboStepIndex(): number {
    return Math.min(COMBO_STEPS.length - 1, 3 + this.upgrades[UpgradeId.COMBO_THERMOS]);
  }

  private getComboWindowSeconds(): number {
    return 2.5 + (this.upgrades[UpgradeId.COMBO_THERMOS] - 1) * 0.55;
  }

  private getTimeOfDayLabel(phase01: number): string {
    if (phase01 < 0.28) return 'Winter Morning';
    if (phase01 < 0.46) return 'Golden Dusk';
    if (phase01 < 0.62) return 'Blue Twilight';
    if (phase01 < 0.88) return 'Starry Night';
    return 'Frosty Dawn';
  }

  private updateDayNightLighting(dt: number): void {
    // Smooth 96-second day -> golden evening -> twilight -> cozy starry night loop
    const CYCLE_DURATION = 96;
    this.dayCycleSeconds = (this.dayCycleSeconds + dt) % CYCLE_DURATION;
    const t = this.dayCycleSeconds / CYCLE_DURATION; // 0..1

    let sunIntensity = 2.0;
    let hemiIntensity = 0.95;
    let warmGlowIntensity = 0.45;
    let lampIntensity = 0.15;

    if (t < 0.28) {
      // Crisp pastel winter morning
      _colorA.copy(SKY_MORNING);
      _colorB.copy(SUN_MORNING);
      sunIntensity = 2.05;
      hemiIntensity = 1.05;
      warmGlowIntensity = 0.4;
      lampIntensity = 0.1;
    } else if (t < 0.45) {
      // Transition morning -> warm golden evening
      const u = (t - 0.28) / 0.17;
      _colorA.copy(SKY_MORNING).lerp(SKY_EVENING, u);
      _colorB.copy(SUN_MORNING).lerp(SUN_EVENING, u);
      sunIntensity = THREE.MathUtils.lerp(2.05, 1.75, u);
      hemiIntensity = THREE.MathUtils.lerp(1.05, 0.88, u);
      warmGlowIntensity = THREE.MathUtils.lerp(0.4, 1.35, u);
      lampIntensity = THREE.MathUtils.lerp(0.1, 0.95, u);
    } else if (t < 0.60) {
      // Transition golden evening -> blue twilight
      const u = (t - 0.45) / 0.15;
      _colorA.copy(SKY_EVENING).lerp(SKY_TWILIGHT, u);
      _colorB.copy(SUN_EVENING).lerp(SUN_NIGHT, u);
      sunIntensity = THREE.MathUtils.lerp(1.75, 1.15, u);
      hemiIntensity = THREE.MathUtils.lerp(0.88, 0.72, u);
      warmGlowIntensity = THREE.MathUtils.lerp(1.35, 1.85, u);
      lampIntensity = THREE.MathUtils.lerp(0.95, 1.65, u);
    } else if (t < 0.84) {
      // Cozy starry night
      const u = Math.min(1, (t - 0.60) / 0.1);
      _colorA.copy(SKY_TWILIGHT).lerp(SKY_NIGHT, u);
      _colorB.copy(SUN_NIGHT);
      sunIntensity = 0.92;
      hemiIntensity = 0.66;
      warmGlowIntensity = 2.15;
      lampIntensity = 2.1;
    } else {
      // Starry night -> dawn morning
      const u = (t - 0.84) / 0.16;
      _colorA.copy(SKY_NIGHT).lerp(SKY_MORNING, u);
      _colorB.copy(SUN_NIGHT).lerp(SUN_MORNING, u);
      sunIntensity = THREE.MathUtils.lerp(0.92, 2.05, u);
      hemiIntensity = THREE.MathUtils.lerp(0.66, 1.05, u);
      warmGlowIntensity = THREE.MathUtils.lerp(2.15, 0.4, u);
      lampIntensity = THREE.MathUtils.lerp(2.1, 0.1, u);
    }

    // Blend smoothly into warm golden sunset lighting during Hot Cocoa Happy Hour
    const targetCocoa = this.cocoaHappyHourTimer > 0 ? 1 : 0;
    this.cocoaBlend = THREE.MathUtils.damp(this.cocoaBlend, targetCocoa, 3.2, dt);
    if (this.cocoaBlend > 0.01) {
      _colorA.lerp(SKY_COCOA_SUNSET, this.cocoaBlend * 0.72);
      _colorB.lerp(SUN_COCOA_WARM, this.cocoaBlend * 0.85);
      sunIntensity = THREE.MathUtils.lerp(sunIntensity, 2.25, this.cocoaBlend);
      warmGlowIntensity = THREE.MathUtils.lerp(warmGlowIntensity, 1.95, this.cocoaBlend);
    }

    (this.scene.background as THREE.Color).copy(_colorA);
    if (this.scene.fog) {
      this.scene.fog.color.copy(_colorA);
    }

    this.keyLight.color.copy(_colorB);
    this.keyLight.intensity = sunIntensity;

    const nightFactor = THREE.MathUtils.clamp((warmGlowIntensity - 0.4) / 1.75, 0, 1);
    this.hemiLight.color.copy(HEMI_SKY_DAY).lerp(HEMI_SKY_NIGHT, nightFactor);
    this.hemiLight.groundColor.copy(HEMI_GND_DAY).lerp(HEMI_GND_NIGHT, nightFactor);
    this.hemiLight.intensity = hemiIntensity;

    for (const mat of this.warmGlowMats) {
      mat.emissiveIntensity = warmGlowIntensity;
    }
    this.truck.headlightMat.emissiveIntensity = 1.0 + nightFactor * 1.4;
  }

  private spawnSpray(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    colorHex = 0xf4f9ff,
  ): void {
    const idx = this.sprayCursor;
    const p = this.sprayPool[idx];
    this.sprayCursor = (this.sprayCursor + 1) % this.sprayPool.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.rx = Math.random() * Math.PI;
    p.size = size;
    p.life = 0;
    p.maxLife = 0.36 + Math.random() * 0.28;
    p.colorHex = colorHex;
    _colorA.setHex(colorHex);
    this.sprayInst.setColorAt(idx, _colorA);
    this.sprayColorDirty = true;
  }

  private spawnSideMound(x: number, z: number, scale: number): void {
    const m = this.moundPool[this.moundCursor];
    this.moundCursor = (this.moundCursor + 1) % this.moundPool.length;
    m.active = true;
    m.x = x;
    m.z = z;
    m.scale = scale;
    m.life = 0;
    m.maxLife = 6.5 + Math.random() * 3.0;
  }

  private spawnSmoke(x: number, y: number, z: number, vy: number, baseScale: number): void {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = (Math.random() - 0.5) * 0.35;
    p.vz = (Math.random() - 0.5) * 0.35;
    p.vy = vy;
    p.life = 0;
    p.maxLife = 1.6 + Math.random() * 0.9;
    p.baseScale = baseScale;
  }

  private spawnFloatingPop(text: string, worldPos: THREE.Vector3, tone: FloatingPop['tone']): void {
    _vec3A.copy(worldPos);
    _vec3A.y += 2.2;
    _vec3A.project(this.camera);

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const x = (_vec3A.x * 0.5 + 0.5) * width;
    const y = (-_vec3A.y * 0.5 + 0.5) * height;

    this.callbacks.onFloatingPop({
      id: this.popIdCounter++,
      text,
      x,
      y,
      tone,
    });
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);

      // Throttle dynamic shadow map passes to preserve 60 FPS on mobile/low-end GPUs
      if (this.renderer.shadowMap.enabled) {
        this.shadowFrameCounter++;
        const isFast = this.graphicsQuality === 'fast';
        const moving = Math.abs(this.truckSpeed) > 0.12 || this.phase === GamePhase.TITLE;
        const interval = isFast ? 3 : moving ? 1 : 4;
        if (this.shadowForceDirty || this.shadowFrameCounter % interval === 0) {
          this.renderer.shadowMap.needsUpdate = true;
          this.shadowForceDirty = false;
        }
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    if (this.phase !== GamePhase.PAUSED) {
      this.updateSnowfall(dt);
      this.updateParticles(dt);
      this.updatePickupsVisuals(dt);
      this.updateGoldenDriftsVisuals(dt);
      this.updateMysteryCratesVisuals(dt);
      this.updateFairyLightsVisuals(dt);
      this.updateLivingCritters(dt);
      this.updateKnockables(dt);
      this.pineForestGroup?.userData.updateSway?.(this.elapsed);
    }

    if (this.phase === GamePhase.PLAYING && !this.photoMode) {
      this.updateDayNightLighting(dt);
      this.updateGameplay(dt);
    } else if (this.phase === GamePhase.TITLE) {
      const orbitAngle = this.elapsed * 0.14;
      _vec3A.set(Math.sin(orbitAngle) * 4.5, 0, Math.cos(orbitAngle) * 4.5);
      this.camTarget.lerp(_vec3A, 1 - Math.exp(-2.5 * dt));
      this.targetCamZoom = 0.92;
      synthAudio.updateContinuous(false, 0, 0, false);
    } else {
      if (this.photoMode) {
        this.camTarget.lerp(this.truckPos, 1 - Math.exp(-4.0 * dt));
      }
      synthAudio.updateContinuous(false, 0, 0, false);
    }

    this.truck.beaconCore.rotation.y += dt * 4.5;
    this.truck.beaconLight.intensity = 1.4 + Math.sin(this.elapsed * 6.5) * 0.5;
    this.garageRingMat.opacity = 0.65 + Math.sin(this.elapsed * 3.5) * 0.25;

    this.camZoom = THREE.MathUtils.damp(this.camZoom, this.targetCamZoom, 7.5, dt);
    this.camera.zoom = this.camZoom;
    this.camera.updateProjectionMatrix();

    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
    const shakeMag = this.shakeTrauma * this.shakeTrauma * 0.42;
    const sx = (Math.random() - 0.5) * shakeMag;
    const sz = (Math.random() - 0.5) * shakeMag;

    const camOffsetXZ = this.isLandscapeView ? 30 : 28;
    const camHeight = this.isLandscapeView ? 24.5 : 25.5;
    this.camera.position.set(
      this.camTarget.x + camOffsetXZ + sx,
      camHeight,
      this.camTarget.z + camOffsetXZ + sz,
    );
    this.camera.lookAt(this.camTarget.x + sx * 0.5, 0.5, this.camTarget.z + sz * 0.5);

    this.keyLight.target.position.copy(this.camTarget);
    this.keyLight.position.set(this.camTarget.x + 22, 32, this.camTarget.z + 16);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.095) {
      this.hudEmitTimer = 0;
      this.emitHud(false);
    }
  }

  private updateGameplay(dt: number): void {
    // 1. Tick Crazy Cozy Power-Ups & Hot Cocoa Happy Hour
    if (this.lavaFrenzyTimer > 0) {
      this.lavaFrenzyTimer = Math.max(0, this.lavaFrenzyTimer - dt);
    }
    if (this.giantTruckTimer > 0) {
      this.giantTruckTimer = Math.max(0, this.giantTruckTimer - dt);
    }
    if (this.magnetStormTimer > 0) {
      this.magnetStormTimer = Math.max(0, this.magnetStormTimer - dt);
    }
    if (this.comboFreezeTimer > 0) {
      this.comboFreezeTimer = Math.max(0, this.comboFreezeTimer - dt);
    }

    if (this.cocoaHappyHourTimer > 0) {
      this.cocoaHappyHourTimer = Math.max(0, this.cocoaHappyHourTimer - dt);
      this.cocoaSparkleTimer += dt;
      if (this.cocoaSparkleTimer >= 0.14) {
        this.cocoaSparkleTimer = 0;
        const ang = Math.random() * Math.PI * 2;
        const dist = 1.4 + Math.random() * 2.8;
        this.spawnSpray(
          this.truckPos.x + Math.cos(ang) * dist,
          0.35,
          this.truckPos.z + Math.sin(ang) * dist,
          (Math.random() - 0.5) * 0.7,
          3.4 + Math.random() * 1.4,
          (Math.random() - 0.5) * 0.7,
          0.75,
          0xffd54f,
        );
      }
    } else {
      this.cocoaNextEventTimer -= dt;
      if (this.cocoaNextEventTimer <= 0) {
        this.cocoaHappyHourTimer = 20;
        this.cocoaNextEventTimer = 54;
        synthAudio.playCocoaHappyHour();
        this.spawnFloatingPop('HOT COCOA HAPPY HOUR! 2x COINS & SCORE', this.truckPos, 'star');
        this.emitHud(true);
      }
    }

    // Smoothly scale truck for Giant Truck power-up (1.5x) & apply Heated Lava Blade visuals
    const targetScale = this.giantTruckTimer > 0 ? 1.5 : 1.0;
    this.truckVisualScale = THREE.MathUtils.damp(this.truckVisualScale, targetScale, 8.5, dt);
    this.truck.root.scale.setScalar(this.truckVisualScale);

    const lavaActive = this.lavaFrenzyTimer > 0;
    this.truck.setLavaFrenzy(lavaActive, 0.5 + 0.5 * Math.sin(this.elapsed * 12));

    let screenX = this.touchMove.x;
    let screenY = this.touchMove.y;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) screenX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) screenX += 1;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) screenY -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) screenY += 1;

    const inputLen = Math.hypot(screenX, screenY);
    if (inputLen > 1) {
      screenX /= inputLen;
      screenY /= inputLen;
    }

    const invSqrt2 = Math.SQRT1_2;
    const worldDirX = (screenX + screenY) * invSqrt2;
    const worldDirZ = (-screenX + screenY) * invSqrt2;
    const hasDirInput = inputLen > 0.08;
    const hasPedalInput = Math.abs(this.touchThrottle) > 0.05;
    const hasSteerInput = Math.abs(this.touchSteer) > 0.05;
    const hasMoveInput = hasDirInput || hasPedalInput;

    // Boost logic (Space or Shift or Touch Turbo)
    const boostPressed =
      this.heldKeys.has('Space') ||
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight') ||
      this.touchBoost;
    const magnetLvl = this.upgrades[UpgradeId.SNOW_MAGNET];
    const rechargeRate = 0.24 + (magnetLvl - 1) * 0.07;

    if (boostPressed && !this.boostCooldownLock && this.boostCharge > 0.06 && (hasMoveInput || this.touchBoost)) {
      if (!this.isBoosting) {
        synthAudio.playBoost();
      }
      this.isBoosting = true;
      this.boostCharge = Math.max(0, this.boostCharge - dt * 0.55);
      if (this.boostCharge <= 0.02) {
        this.boostCooldownLock = true;
        this.isBoosting = false;
      }
    } else {
      this.isBoosting = false;
      this.boostCharge = Math.min(1, this.boostCharge + dt * rechargeRate);
      if (this.boostCharge > 0.24) {
        this.boostCooldownLock = false;
      }
    }

    // Snappy, Smooth Truck Steering & Speed (supports 360 stick/WASD & two-thumb Gas/Brake + L/R Steer)
    const torqueLvl = this.upgrades[UpgradeId.ENGINE_TORQUE];
    const lavaSpeedMult = lavaActive ? 1.28 : 1.0;
    const maxBaseSpeed = (9.6 + (torqueLvl - 1) * 1.65) * lavaSpeedMult;
    const boostMult = this.isBoosting ? 1.5 : 1.0;
    const turnRate = (9.6 + (torqueLvl - 1) * 0.72) * (lavaActive ? 1.15 : 1.0);

    let targetSpeed = 0;

    if (hasDirInput && this.touchThrottle >= 0) {
      // Isometric directional drive (WASD / Arrows / 360 Joystick)
      const desiredHeading = Math.atan2(worldDirX, worldDirZ);
      const angleDiff = normalizeAngle(desiredHeading - this.truckHeading);

      // Tight U-turn assist: pivot fast & trim forward drift when reversing >100 deg
      const isSharpTurn = Math.abs(angleDiff) > Math.PI * 0.55;
      const effectiveTurnRate = isSharpTurn ? turnRate * 1.68 : turnRate;
      const maxStep = effectiveTurnRate * dt;
      if (Math.abs(angleDiff) <= maxStep) {
        this.truckHeading = desiredHeading;
      } else {
        this.truckHeading = normalizeAngle(this.truckHeading + Math.sign(angleDiff) * maxStep);
      }

      const alignFactor = isSharpTurn ? 0.22 : Math.max(0.58, Math.cos(angleDiff * 0.5));
      const driveMag = hasPedalInput ? Math.max(Math.min(1, inputLen), this.touchThrottle) : Math.min(1, inputLen);
      targetSpeed = maxBaseSpeed * boostMult * driveMag * alignFactor;
      this.steerVisual = THREE.MathUtils.damp(
        this.steerVisual,
        THREE.MathUtils.clamp(angleDiff * 0.72, -0.48, 0.48),
        14,
        dt,
      );
      this.bodyRoll = THREE.MathUtils.damp(
        this.bodyRoll,
        THREE.MathUtils.clamp(-angleDiff * 0.14, -0.14, 0.14),
        12,
        dt,
      );
    } else if (hasPedalInput || hasSteerInput) {
      // Two-thumb vehicle-relative Gas/Brake + Left/Right steering
      if (hasSteerInput) {
        const steerSign = this.touchThrottle < -0.05 ? 1 : -1;
        const steerScale = hasPedalInput ? 0.58 : 0.72;
        this.truckHeading = normalizeAngle(
          this.truckHeading + steerSign * this.touchSteer * turnRate * steerScale * dt,
        );
      }

      if (this.touchThrottle > 0.05) {
        targetSpeed = maxBaseSpeed * boostMult * this.touchThrottle;
      } else if (this.touchThrottle < -0.05) {
        targetSpeed = -maxBaseSpeed * 0.58 * Math.abs(this.touchThrottle);
      } else {
        targetSpeed = 0;
      }

      this.steerVisual = THREE.MathUtils.damp(
        this.steerVisual,
        THREE.MathUtils.clamp(-this.touchSteer * 0.45, -0.45, 0.45),
        14,
        dt,
      );
      this.bodyRoll = THREE.MathUtils.damp(
        this.bodyRoll,
        THREE.MathUtils.clamp(this.touchSteer * 0.12, -0.12, 0.12),
        12,
        dt,
      );
    } else if (this.isBoosting) {
      targetSpeed = maxBaseSpeed * boostMult;
      this.steerVisual = THREE.MathUtils.damp(this.steerVisual, 0, 12, dt);
      this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, 0, 12, dt);
    } else {
      this.steerVisual = THREE.MathUtils.damp(this.steerVisual, 0, 12, dt);
      this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, 0, 12, dt);
    }

    // Brake taillights brighten when decelerating or reversing
    const isBraking =
      this.touchThrottle < -0.05 || (!hasMoveInput && !this.isBoosting && this.truckSpeed > 1.2);
    this.truck.taillightMat.emissiveIntensity = isBraking ? 2.5 : 0.65;

    const forwardX = Math.sin(this.truckHeading);
    const forwardZ = Math.cos(this.truckHeading);
    const sampleIdx = this.getGridIndexAt(
      this.truckPos.x + forwardX * 1.9,
      this.truckPos.z + forwardZ * 1.9,
    );
    let snowDrag = 1.0;
    if (sampleIdx >= 0 && this.snowDepths[sampleIdx] > 0.05 && this.giantTruckTimer <= 0 && !lavaActive) {
      const kind = this.snowKinds[sampleIdx];
      const torqueRelief = 1 - (torqueLvl - 1) * 0.15;
      if (kind === SnowKind.DEEP && !this.isBoosting) {
        snowDrag = 1 - 0.3 * torqueRelief;
      } else if (kind === SnowKind.ICE && !this.isBoosting) {
        snowDrag = 1 - 0.22 * torqueRelief;
      } else {
        snowDrag = 1 - 0.08 * torqueRelief;
      }
    }

    const accel = hasMoveInput ? 28 + (torqueLvl - 1) * 3.5 : 22;
    this.truckSpeed = THREE.MathUtils.damp(this.truckSpeed, targetSpeed * snowDrag, accel * 0.55, dt);

    const nextX = this.truckPos.x + forwardX * this.truckSpeed * dt;
    const nextZ = this.truckPos.z + forwardZ * this.truckSpeed * dt;
    const { headOn } = this.resolveTruckCollisions(nextX, nextZ, forwardX, forwardZ);

    if (headOn && Math.abs(this.truckSpeed) > 4.2) {
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
      synthAudio.playBump();
      this.truckSpeed *= 0.65;
    }

    // Carve snow, check knockables, golden drifts & mystery ice crates
    const carved = this.carveSnowUnderPlow(forwardX, forwardZ, dt);
    if (carved > 0) {
      this.checkFairyLightZones();
      this.updateZoneMissionProgress();
    }
    this.checkKnockableHits(forwardX, forwardZ);
    this.checkGoldenDriftHits(forwardX, forwardZ);
    this.checkMysteryCrateHits(forwardX, forwardZ);

    // Emit warm steam & ember puffs from the Heated Lava Blade
    if (lavaActive) {
      this.frenzySmokeTimer += dt;
      if (this.frenzySmokeTimer >= 0.085) {
        this.frenzySmokeTimer = 0;
        const bx = this.truckPos.x + forwardX * 2.0 * this.truckVisualScale;
        const bz = this.truckPos.z + forwardZ * 2.0 * this.truckVisualScale;
        const rx = -forwardZ * (Math.random() - 0.5) * 2.2;
        const rz = forwardX * (Math.random() - 0.5) * 2.2;
        this.spawnSmoke(bx + rx, 0.45, bz + rz, 1.85, 0.58);
      }
    }

    // Update truck visual transform & wheel spin
    this.truck.root.position.copy(this.truckPos);
    this.truck.root.rotation.y = this.truckHeading;
    this.truck.bodyGroup.rotation.z = this.bodyRoll;
    this.truck.bodyGroup.rotation.x = THREE.MathUtils.damp(
      this.truck.bodyGroup.rotation.x,
      this.isBoosting ? -0.045 : isBraking ? 0.03 : 0,
      10,
      dt,
    );

    this.bladeBounce = THREE.MathUtils.damp(this.bladeBounce, carved > 0 ? 0.04 : 0, 14, dt);
    this.truck.bladeGroup.position.y =
      0.44 + Math.sin(this.elapsed * 32) * this.bladeBounce;

    this.truck.frontLeftPivot.rotation.y = this.steerVisual;
    this.truck.frontRightPivot.rotation.y = this.steerVisual;
    const wheelSpin = (this.truckSpeed / 0.42) * dt;
    for (const w of this.truck.wheelMeshes) {
      w.rotation.x += wheelSpin;
    }
    this.truck.spreaderSpinner.rotation.y += dt * (4 + this.upgrades[UpgradeId.SALT_SPREADER] * 2.5);

    if ((this.isBoosting || this.truckSpeed > 2) && Math.random() < (this.isBoosting ? 0.55 : 0.14)) {
      this.truck.exhaustTip.getWorldPosition(_vec3A);
      this.spawnSmoke(_vec3A.x, _vec3A.y, _vec3A.z, 1.4, this.isBoosting ? 0.65 : 0.4);
    }

    // Combo Decay Timer (paused while Combo Freeze power-up is active)
    if ((this.comboStepIdx > 0 || this.streakCount > 0) && this.comboFreezeTimer <= 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboStepIdx = 0;
        this.combo = 1;
        this.streakCount = 0;
        this.comboTimer = 0;
      }
    }

    // Garage Zone Proximity
    const gdx = this.truckPos.x - this.layout.garageZone.x;
    const gdz = this.truckPos.z - this.layout.garageZone.z;
    this.nearGarage = gdx * gdx + gdz * gdz < this.layout.garageZone.radius * this.layout.garageZone.radius;

    // Collect & Magnetize Uncovered Pickups
    this.collectPickups(dt);

    // Update Camera Target with generous forward look-ahead in landscape
    const lookAheadFactor = this.isLandscapeView ? 0.34 : 0.2;
    _vec3A.set(
      this.truckPos.x + forwardX * (this.truckSpeed * lookAheadFactor),
      0,
      this.truckPos.z + forwardZ * (this.truckSpeed * lookAheadFactor),
    );
    this.camTarget.lerp(_vec3A, 1 - Math.exp(-7.5 * dt));

    // Continuous Web Audio Feedback
    const speedRatio = Math.abs(this.truckSpeed) / 10;
    const carveIntensity = Math.min(1, carved / 5);
    synthAudio.updateContinuous(true, speedRatio, carveIntensity, this.isBoosting || lavaActive);

    const clearedPct = (this.clearedWaveSnowCells / this.totalWaveSnowCells) * 100;

    if (this.gameMode === GameMode.ZEN) {
      // Zen Mode: gentle snowfall regrows cleared tiles slowly for endless pressure-free plowing
      this.zenRegrowSnow(dt);
    } else if (this.gameMode === GameMode.TIME_RUSH) {
      // 60s Time Rush: fast-paced sprint countdown + automatic storm refresh if board is cleared
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.heldKeys.clear();
        this.touchMove.x = 0;
        this.touchMove.y = 0;
        this.touchThrottle = 0;
        this.touchSteer = 0;
        this.touchBoost = false;
        synthAudio.updateContinuous(false, 0, 0, false);
        this.phase = GamePhase.RUSH_COMPLETE;
        synthAudio.playWaveComplete();
        this.emitHud(true);
        return;
      }
      if (clearedPct >= 92) {
        const { coins } = this.awardPointsAndCoins(400, 80);
        synthAudio.playFairyLightsOn();
        this.spawnFloatingPop(`STORM REFRESH! +${coins} Coins`, this.truckPos, 'star');
        this.setupWave(this.wave + 1, true);
      }
    } else {
      // Career Waves: progressive snow-clearing goal
      const waveCfg = getWaveConfig(this.wave);
      if (clearedPct >= waveCfg.targetPercent) {
        this.awardPointsAndCoins(waveCfg.clearBonus * 10, waveCfg.clearBonus);
        this.consecutiveWavesCleared++;
        this.rollFlashDeal();
        if (this.consecutiveWavesCleared >= 3) {
          this.unlockVipGoldenTheme();
        }
        this.phase = GamePhase.WAVE_COMPLETE;
        synthAudio.playWaveComplete();
        this.emitHud(true);
      }
    }
  }

  private zenRegrowSnow(dt: number): void {
    this.zenRegrowTimer += dt;
    if (this.zenRegrowTimer < 0.28) return;
    this.zenRegrowTimer = 0;

    const indices = this.layout.plowableIndices;
    if (indices.length === 0) return;

    let regrown = 0;
    let guard = 0;
    while (regrown < 2 && guard < 24) {
      guard++;
      const idx = indices[Math.floor(Math.random() * indices.length)];
      if (this.snowDepths[idx] > 0.02) continue;
      const gx = idx % GRID_SIZE;
      const gz = Math.floor(idx / GRID_SIZE);
      const { x, z } = gridToWorld(gx, gz);
      if (Math.hypot(x - this.truckPos.x, z - this.truckPos.z) < 4.6) continue;
      if (Math.hypot(x - this.layout.garageZone.x, z - this.layout.garageZone.z) < 3.6) continue;

      this.snowDepths[idx] = 0.48;
      this.snowKinds[idx] = SnowKind.LIGHT;
      this.clearedWaveSnowCells = Math.max(0, this.clearedWaveSnowCells - 1);
      this.updateSnowCellInstance(idx);
      regrown++;
    }

    if (regrown > 0) {
      this.snowInst.instanceMatrix.needsUpdate = true;
      if (this.snowInst.instanceColor) this.snowInst.instanceColor.needsUpdate = true;
    }
  }

  private getGridIndexAt(wx: number, wz: number): number {
    const { gx, gz } = worldToGrid(wx, wz);
    if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) return -1;
    return gz * GRID_SIZE + gx;
  }

  private resolveTruckCollisions(
    nx: number,
    nz: number,
    forwardX: number,
    forwardZ: number,
  ): { hit: boolean; headOn: boolean } {
    const r = this.giantTruckTimer > 0 ? 1.45 : 1.15;
    let x = THREE.MathUtils.clamp(nx, -22.7, 22.7);
    let z = THREE.MathUtils.clamp(nz, -22.7, 22.7);
    let hit = x !== nx || z !== nz;
    let headOn =
      hit &&
      ((Math.abs(nx - x) > 0.01 && Math.sign(nx - x) === Math.sign(forwardX)) ||
        (Math.abs(nz - z) > 0.01 && Math.sign(nz - z) === Math.sign(forwardZ)));

    // Two solver passes guarantee smooth sliding without corner wedging
    for (let iter = 0; iter < 2; iter++) {
      for (const box of this.layout.boxObstacles) {
        const closestX = THREE.MathUtils.clamp(x, box.minX, box.maxX);
        const closestZ = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
        const dx = x - closestX;
        const dz = z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r) {
          hit = true;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = r - dist;
            const pnx = dx / dist;
            const pnz = dz / dist;
            x += pnx * push;
            z += pnz * push;
            if (forwardX * pnx + forwardZ * pnz < -0.52) headOn = true;
          } else {
            z += r;
            headOn = true;
          }
        }
      }

      for (const c of this.layout.circleObstacles) {
        const dx = x - c.x;
        const dz = z - c.z;
        const minDist = r + c.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          hit = true;
          const dist = Math.sqrt(distSq) || 0.001;
          const push = minDist - dist;
          const pnx = dx / dist;
          const pnz = dz / dist;
          x += pnx * push;
          z += pnz * push;
          if (forwardX * pnx + forwardZ * pnz < -0.52) headOn = true;
        }
      }

      x = THREE.MathUtils.clamp(x, -22.7, 22.7);
      z = THREE.MathUtils.clamp(z, -22.7, 22.7);
    }

    this.truckPos.x = x;
    this.truckPos.z = z;
    return { hit, headOn };
  }

  private advanceCombo(streakGain: number): boolean {
    this.streakCount += streakGain;
    this.comboTimer = this.getComboWindowSeconds();
    const maxStep = this.getMaxComboStepIndex();
    const targetStep = Math.min(maxStep, Math.floor(this.streakCount / 11));
    if (targetStep > this.comboStepIdx) {
      this.comboStepIdx = targetStep;
      this.combo = COMBO_STEPS[this.comboStepIdx];
      this.maxComboReached = Math.max(this.maxComboReached, this.combo);
      synthAudio.playComboChime(this.comboStepIdx + 1);
      this.spawnFloatingPop(`COMBO ${this.combo}x!`, this.truckPos, 'combo');
      this.updateActionMission('combo', Math.floor(this.combo));

      // Trigger or refresh 10-second Heated Lava-Blade Frenzy at 10x+ combo!
      if (this.combo >= 10) {
        const wasFrenzy = this.lavaFrenzyTimer > 0;
        this.lavaFrenzyTimer = 10;
        if (!wasFrenzy) {
          synthAudio.playLavaFrenzyRiff();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
          this.spawnFloatingPop('HEATED LAVA BLADE FRENZY!', this.truckPos, 'star');
        }
      }

      // Milestone Reward: Unlock VIP Golden Plow on 15x Combo!
      if (this.combo >= 15) {
        this.unlockVipGoldenTheme();
      }
      return true;
    }
    return false;
  }

  private updateZoneMissionProgress(): void {
    for (const m of this.sideMissions) {
      if (m.completed || m.kind !== 'zone' || !m.zoneCells) continue;
      let cleared = 0;
      for (let i = 0; i < m.zoneCells.length; i++) {
        if (this.snowDepths[m.zoneCells[i]] <= 0.02) cleared++;
      }
      m.progress = Math.min(m.target, cleared);
      if (cleared >= m.target) {
        this.completeSideMission(m);
      }
    }
  }

  private updateActionMission(kind: 'props' | 'combo' | 'golden', valueOrDelta: number): void {
    for (const m of this.sideMissions) {
      if (m.completed || m.kind !== kind) continue;
      if (kind === 'combo') {
        m.progress = Math.max(m.progress, Math.min(m.target, valueOrDelta));
      } else {
        m.progress = Math.min(m.target, m.progress + valueOrDelta);
      }
      if (m.progress >= m.target) {
        this.completeSideMission(m);
      }
    }
  }

  private checkKnockableHits(forwardX: number, forwardZ: number): void {
    const bladeCenterX = this.truckPos.x + forwardX * 1.6 * this.truckVisualScale;
    const bladeCenterZ = this.truckPos.z + forwardZ * 1.6 * this.truckVisualScale;
    const hitRadius =
      (1.45 + (this.upgrades[UpgradeId.BLADE_WIDTH] - 1) * 0.2) *
      (this.giantTruckTimer > 0 ? 1.4 : 1.0);

    for (const kp of this.knockables) {
      if (!kp.active || kp.knocked) continue;
      const dx = kp.x - bladeCenterX;
      const dz = kp.z - bladeCenterZ;
      const dist = Math.hypot(dx, dz);
      if (dist < hitRadius) {
        kp.knocked = true;
        const pushX = dist > 0.01 ? dx / dist : forwardX;
        const pushZ = dist > 0.01 ? dz / dist : forwardZ;
        const launchSpeed = Math.max(5.5, Math.abs(this.truckSpeed) * 0.95);
        kp.vx = (pushX * 0.65 + forwardX * 0.55) * launchSpeed;
        kp.vz = (pushZ * 0.65 + forwardZ * 0.55) * launchSpeed;
        kp.vy = 4.6 + Math.random() * 1.8;

        this.advanceCombo(6);
        this.updateActionMission('props', 1);
        const basePts = Math.round(50 * this.combo);
        const baseCoins = Math.max(3, Math.round(4 * (1 + (this.combo - 1) * 0.2)));
        const { pts } = this.awardPointsAndCoins(basePts, baseCoins);

        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
        synthAudio.playDeepBankPop();
        this.spawnFloatingPop(`+${pts} (${this.combo}x)`, kp.mesh.position, 'bank');

        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          this.spawnSpray(kp.x, 0.4, kp.z, Math.cos(ang) * 3.0, 3.2, Math.sin(ang) * 3.0, 0.9);
        }
      }
    }
  }

  private checkGoldenDriftHits(forwardX: number, forwardZ: number): void {
    const bladeCenterX = this.truckPos.x + forwardX * 1.65 * this.truckVisualScale;
    const bladeCenterZ = this.truckPos.z + forwardZ * 1.65 * this.truckVisualScale;
    const hitRadius =
      (1.9 + (this.upgrades[UpgradeId.BLADE_WIDTH] - 1) * 0.28) *
      (this.giantTruckTimer > 0 ? 1.35 : 1.0);

    for (const gd of this.goldenDrifts) {
      if (!gd.active) continue;
      const dist = Math.hypot(gd.x - bladeCenterX, gd.z - bladeCenterZ);
      if (dist < hitRadius) {
        gd.active = false;
        gd.mesh.visible = false;

        this.advanceCombo(24);
        this.updateActionMission('golden', 1);
        const baseCoins = 38 + this.wave * 10;
        const baseScore = Math.round(320 * this.combo);
        const { coins } = this.awardPointsAndCoins(baseScore, baseCoins);
        this.boostCharge = Math.min(1, this.boostCharge + 0.55);
        this.boostCooldownLock = false;

        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.34);
        synthAudio.playGoldenDriftBurst();
        this.spawnFloatingPop(
          `GOLDEN DRIFT! +${coins} Coins · ${this.combo}x`,
          gd.mesh.position,
          'star',
        );

        for (let i = 0; i < 18; i++) {
          const ang = (i / 18) * Math.PI * 2;
          const spd = 2.6 + (i % 3) * 1.1;
          this.spawnSpray(
            gd.x,
            0.55,
            gd.z,
            Math.cos(ang) * spd,
            3.6 + (i % 2) * 1.4,
            Math.sin(ang) * spd,
            1.25,
            i % 2 === 0 ? 0xffd54f : 0xfff3b0,
          );
        }
      }
    }
  }

  private checkMysteryCrateHits(forwardX: number, forwardZ: number): void {
    const bladeCenterX = this.truckPos.x + forwardX * 1.4 * this.truckVisualScale;
    const bladeCenterZ = this.truckPos.z + forwardZ * 1.4 * this.truckVisualScale;
    const hitRadius = 1.95 * (this.giantTruckTimer > 0 ? 1.35 : 1.0);

    for (const mc of this.mysteryCrates) {
      if (!mc.active) continue;
      const dist = Math.hypot(mc.x - bladeCenterX, mc.z - bladeCenterZ);
      if (dist < hitRadius) {
        mc.active = false;
        mc.mesh.visible = false;

        synthAudio.playIceCrateShatter();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
        this.advanceCombo(10);
        const { coins } = this.awardPointsAndCoins(Math.round(180 * this.combo), 25);

        const options: PowerUpId[] = [
          PowerUpId.GIANT_TRUCK,
          PowerUpId.MAGNET_STORM,
          PowerUpId.COMBO_FREEZE,
        ];
        const chosen = options[Math.floor(Math.random() * options.length)];
        if (chosen === PowerUpId.GIANT_TRUCK) {
          this.giantTruckTimer = 12;
          this.spawnFloatingPop(`GIANT TRUCK 1.5x! +${coins}`, mc.mesh.position, 'star');
        } else if (chosen === PowerUpId.MAGNET_STORM) {
          this.magnetStormTimer = 12;
          this.spawnFloatingPop(`COIN MAGNET STORM! +${coins}`, mc.mesh.position, 'combo');
        } else {
          this.comboFreezeTimer = 12;
          this.comboTimer = Math.max(this.comboTimer, this.getComboWindowSeconds());
          this.spawnFloatingPop(`COMBO FREEZE! +${coins}`, mc.mesh.position, 'combo');
        }

        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2;
          const spd = 2.8 + (i % 3) * 1.1;
          this.spawnSpray(
            mc.x,
            0.65,
            mc.z,
            Math.cos(ang) * spd,
            3.6 + (i % 2) * 1.3,
            Math.sin(ang) * spd,
            1.15,
            i % 2 === 0 ? 0x7dd3fc : 0xe0f7ff,
          );
        }
        this.emitHud(true);
      }
    }
  }

  private checkFairyLightZones(): void {
    for (const fz of this.fairyZones) {
      if (fz.lit || fz.cellIndices.length === 0) continue;
      let cleared = 0;
      for (let i = 0; i < fz.cellIndices.length; i++) {
        if (this.snowDepths[fz.cellIndices[i]] <= 0.02) {
          cleared++;
        }
      }
      if (cleared / fz.cellIndices.length >= 0.7) {
        fz.lit = true;
        const { coins } = this.awardPointsAndCoins(Math.round(160 * this.combo), 25);
        synthAudio.playFairyLightsOn();
        _vec3A.set(fz.zone.lightX, 1.8, fz.zone.lightZ);
        this.spawnFloatingPop(`${fz.zone.label} Lit! +${coins}`, _vec3A, 'combo');
      }
    }
  }

  private carveSnowUnderPlow(forwardX: number, forwardZ: number, dt: number): number {
    const bladeLvl = this.upgrades[UpgradeId.BLADE_WIDTH];
    const saltLvl = this.upgrades[UpgradeId.SALT_SPREADER];
    const torqueLvl = this.upgrades[UpgradeId.ENGINE_TORQUE];

    const giantMult = this.giantTruckTimer > 0 ? 1.45 : 1.0;
    const lavaBonus = this.lavaFrenzyTimer > 0 ? 1.15 : 0;
    const halfWidth = ((2.3 + (bladeLvl - 1) * 0.55) * giantMult + lavaBonus) * 0.5;
    const bladeCenterX = this.truckPos.x + forwardX * (1.88 * this.truckVisualScale);
    const bladeCenterZ = this.truckPos.z + forwardZ * (1.88 * this.truckVisualScale);

    const rightX = -forwardZ;
    const rightZ = forwardX;

    let cellsCarvedThisFrame = 0;
    let deepCleared = false;
    let pointsGained = 0;
    let coinsGained = 0;
    let dirtyMatrix = false;

    const minGx = Math.max(0, Math.floor((bladeCenterX - halfWidth - 1.2 + HALF_SPAN) / CELL_SIZE));
    const maxGx = Math.min(GRID_SIZE - 1, Math.floor((bladeCenterX + halfWidth + 1.2 + HALF_SPAN) / CELL_SIZE));
    const minGz = Math.max(0, Math.floor((bladeCenterZ - halfWidth - 1.2 + HALF_SPAN) / CELL_SIZE));
    const maxGz = Math.min(GRID_SIZE - 1, Math.floor((bladeCenterZ + halfWidth + 1.2 + HALF_SPAN) / CELL_SIZE));

    const saltYieldMult = 1 + (saltLvl - 1) * 0.25;
    const powerBonus = (this.isBoosting ? 1.5 : 0) + (this.lavaFrenzyTimer > 0 ? 2.2 : 0) + (this.giantTruckTimer > 0 ? 1.5 : 0);
    const carvePower = (1.6 + (torqueLvl - 1) * 0.4 + powerBonus) * dt * 18;
    const alongSpan = this.lavaFrenzyTimer > 0 ? 0.96 : 0.78;

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const idx = gz * GRID_SIZE + gx;
        const surf = this.layout.surfaces[idx];
        if (surf !== CellSurface.ROAD && surf !== CellSurface.DRIVEWAY) continue;
        if (this.snowDepths[idx] <= 0.01) continue;

        const { x, z } = gridToWorld(gx, gz);
        const dx = x - bladeCenterX;
        const dz = z - bladeCenterZ;

        const along = dx * forwardX + dz * forwardZ;
        const across = dx * rightX + dz * rightZ;

        if (Math.abs(along) < alongSpan && Math.abs(across) <= halfWidth) {
          const prevKind = this.snowKinds[idx];
          this.snowDepths[idx] -= carvePower;

          if (this.snowDepths[idx] <= 0.02) {
            this.snowDepths[idx] = 0;
            this.snowKinds[idx] = SnowKind.NONE;
            this.clearedWaveSnowCells++;
            this.totalTilesCleared++;
            cellsCarvedThisFrame++;

            if (prevKind === SnowKind.DEEP) {
              deepCleared = true;
              pointsGained += 22;
              coinsGained += 3 * saltYieldMult;
            } else if (prevKind === SnowKind.ICE) {
              pointsGained += 26;
              coinsGained += 4 * saltYieldMult;
            } else {
              pointsGained += 10;
              coinsGained += 1.4 * saltYieldMult;
            }

            // Spray snow particles outward off the angled plow side
            const sideSign = across >= 0 ? 1 : -1;
            const sprayVx = rightX * sideSign * (2.6 + Math.random() * 2.4) + forwardX * 2.2;
            const sprayVz = rightZ * sideSign * (2.6 + Math.random() * 2.4) + forwardZ * 2.2;
            this.spawnSpray(
              x,
              0.35,
              z,
              sprayVx,
              2.6 + Math.random() * 2.2,
              sprayVz,
              prevKind === SnowKind.DEEP ? 1.35 : 0.95,
            );

            // Occasionally leave soft snow-pile berm mounds right outside the outer blade edge
            if (Math.random() < (prevKind === SnowKind.DEEP ? 0.45 : 0.18)) {
              const edgeOffset = halfWidth + 0.35;
              const mx = bladeCenterX + rightX * sideSign * edgeOffset;
              const mz = bladeCenterZ + rightZ * sideSign * edgeOffset;
              this.spawnSideMound(mx, mz, prevKind === SnowKind.DEEP ? 1.15 : 0.8);
            }
          }

          this.updateSnowCellInstance(idx);
          dirtyMatrix = true;
        }
      }
    }

    // Heated Salt Hopper rear melt trail (Level 2+)
    if (saltLvl >= 2 && Math.abs(this.truckSpeed) > 1.0) {
      const saltRadius = 0.85 + (saltLvl - 2) * 0.3;
      const rearX = this.truckPos.x - forwardX * 1.4;
      const rearZ = this.truckPos.z - forwardZ * 1.4;
      const { gx: cx, gz: cz } = worldToGrid(rearX, rearZ);
      for (let oz = -2; oz <= 2; oz++) {
        for (let ox = -2; ox <= 2; ox++) {
          const gx = cx + ox;
          const gz = cz + oz;
          if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) continue;
          const idx = gz * GRID_SIZE + gx;
          const surf = this.layout.surfaces[idx];
          if (surf !== CellSurface.ROAD && surf !== CellSurface.DRIVEWAY) continue;
          if (this.snowDepths[idx] <= 0.01) continue;
          const { x, z } = gridToWorld(gx, gz);
          if (Math.hypot(x - rearX, z - rearZ) <= saltRadius) {
            this.snowDepths[idx] = 0;
            this.snowKinds[idx] = SnowKind.NONE;
            this.clearedWaveSnowCells++;
            this.totalTilesCleared++;
            cellsCarvedThisFrame++;
            pointsGained += 10;
            coinsGained += 1.5 * saltYieldMult;
            this.updateSnowCellInstance(idx);
            dirtyMatrix = true;
          }
        }
      }
    }

    if (dirtyMatrix) {
      this.snowInst.instanceMatrix.needsUpdate = true;
      if (this.snowInst.instanceColor) this.snowInst.instanceColor.needsUpdate = true;
    }

    if (cellsCarvedThisFrame > 0) {
      const climbed = this.advanceCombo(cellsCarvedThisFrame);
      if (deepCleared) {
        synthAudio.playDeepBankPop();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.15);
      }

      const basePoints = Math.round(pointsGained * this.combo);
      const baseCoins = Math.max(1, Math.round(coinsGained * (1 + (this.combo - 1) * 0.18)));
      const { pts } = this.awardPointsAndCoins(basePoints, baseCoins);

      if (!climbed && deepCleared) {
        this.spawnFloatingPop(`+${pts}`, this.truckPos, 'bank');
      }
    }

    return cellsCarvedThisFrame;
  }

  private collectPickups(dt: number): void {
    const magnetLvl = this.upgrades[UpgradeId.SNOW_MAGNET];
    const stormActive = this.magnetStormTimer > 0;
    const pullRadius = stormActive ? 14.5 : 2.6 + (magnetLvl - 1) * 1.5;
    const collectRadius = stormActive ? 2.0 : 1.65;

    for (const pk of this.pickups) {
      if (!pk.active) continue;

      // Uncover buried pickup when the snow drift over it is plowed!
      if (!pk.uncovered && this.snowDepths[pk.cellIdx] <= 0.02) {
        pk.uncovered = true;
        synthAudio.playComboChime(Math.max(2, this.comboStepIdx + 2));
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          this.spawnSpray(pk.x, 0.4, pk.z, Math.cos(ang) * 2.2, 3.0, Math.sin(ang) * 2.2, 0.75);
        }
      }

      if (!pk.uncovered) continue;

      const dx = this.truckPos.x - pk.x;
      const dz = this.truckPos.z - pk.z;
      const dist = Math.hypot(dx, dz);

      if (dist < pullRadius && dist > 0.05) {
        const pullSpeed = stormActive ? 18.5 : 7.8 + magnetLvl * 1.8;
        pk.x += (dx / dist) * pullSpeed * dt;
        pk.z += (dz / dist) * pullSpeed * dt;
        pk.mesh.position.x = pk.x;
        pk.mesh.position.z = pk.z;
      }

      if (dist < collectRadius) {
        pk.active = false;
        pk.mesh.visible = false;

        this.advanceCombo(12);
        const baseCoins = pk.kind === 'gem' ? 20 + this.wave * 4 : 12 + this.wave * 2;
        const baseScore = Math.round(140 * this.combo);
        const { coins } = this.awardPointsAndCoins(baseScore, baseCoins);

        if (pk.kind === 'boost') {
          this.boostCharge = 1.0;
          this.boostCooldownLock = false;
          this.spawnFloatingPop(`TURBO FULL · +${coins}`, pk.mesh.position, 'combo');
        } else {
          this.boostCharge = Math.min(1, this.boostCharge + 0.35);
          this.spawnFloatingPop(`+${coins} Coins · ${this.combo}x!`, pk.mesh.position, 'star');
        }

        synthAudio.playStarCollect(this.comboStepIdx + 1);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.2);

        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          this.spawnSpray(pk.x, 0.8, pk.z, Math.cos(ang) * 3.5, 3.8, Math.sin(ang) * 3.5, 0.85);
        }
      }
    }
  }

  private updatePickupsVisuals(dt: number): void {
    for (const pk of this.pickups) {
      if (!pk.active) continue;
      pk.phase += dt * 3.0;
      pk.mesh.rotation.y += dt * (pk.uncovered ? 2.4 : 0.8);

      if (pk.uncovered) {
        pk.y = THREE.MathUtils.damp(pk.y, 0.84 + Math.sin(pk.phase) * 0.14, 9, dt);
        const s = THREE.MathUtils.damp(pk.mesh.scale.x, 1.0, 10, dt);
        pk.mesh.scale.setScalar(s);
      } else {
        pk.y = 0.24 + Math.sin(pk.phase * 1.5) * 0.03;
      }
      pk.mesh.position.y = pk.y;
    }
  }

  private updateGoldenDriftsVisuals(dt: number): void {
    for (const gd of this.goldenDrifts) {
      if (!gd.active) continue;
      gd.phase += dt * 2.6;
      const spire = gd.mesh.userData.spire as THREE.Mesh | undefined;
      const ring = gd.mesh.userData.ring as THREE.Mesh | undefined;
      if (spire) {
        spire.rotation.y += dt * 2.0;
        spire.position.y = 1.15 + Math.sin(gd.phase) * 0.14;
      }
      if (ring) {
        ring.rotation.z += dt * 1.4;
        const rs = 0.94 + Math.sin(gd.phase * 1.3) * 0.08;
        ring.scale.set(rs, rs, 1);
      }
    }
  }

  private updateMysteryCratesVisuals(dt: number): void {
    for (const mc of this.mysteryCrates) {
      if (!mc.active) continue;
      mc.phase += dt * 2.4;
      mc.mesh.rotation.y += dt * 0.95;
      const core = mc.mesh.userData.core as THREE.Mesh | undefined;
      const ring = mc.mesh.userData.ring as THREE.Mesh | undefined;
      if (core) {
        core.rotation.y -= dt * 2.6;
        core.position.y = 0.68 + Math.sin(mc.phase) * 0.12;
      }
      if (ring) {
        ring.rotation.z -= dt * 1.8;
        const rs = 0.94 + Math.sin(mc.phase * 1.4) * 0.09;
        ring.scale.set(rs, rs, 1);
      }
    }
  }

  private updateFairyLightsVisuals(dt: number): void {
    for (let i = 0; i < this.fairyZones.length; i++) {
      const fz = this.fairyZones[i];
      const target = fz.lit ? 1 : 0;
      fz.glowLevel = THREE.MathUtils.damp(fz.glowLevel, target, 6.5, dt);
      const twinkle = 0.88 + Math.sin(this.elapsed * 4.5 + i * 1.9) * 0.12;
      fz.bulbMat.emissiveIntensity = 0.08 + fz.glowLevel * 2.35 * twinkle;
    }
  }

  private updateLivingCritters(dt: number): void {
    // 1. Fluffy winter pup trotting playfully around layout orbit
    if (this.winterDog) {
      this.dogAngle += dt * 0.55;
      const cx = this.layout.dogOrbit.x;
      const cz = this.layout.dogOrbit.z;
      const rx = this.layout.dogOrbit.rx;
      const rz = this.layout.dogOrbit.rz;
      const nx = cx + Math.cos(this.dogAngle) * rx;
      const nz = cz + Math.sin(this.dogAngle) * rz;
      const dx = -Math.sin(this.dogAngle) * rx;
      const dz = Math.cos(this.dogAngle) * rz;

      this.winterDog.position.set(nx, Math.abs(Math.sin(this.elapsed * 9.5)) * 0.07, nz);
      this.winterDog.rotation.y = Math.atan2(dx, dz);

      const tailPivot = this.winterDog.userData.tailPivot as THREE.Group | undefined;
      const headGroup = this.winterDog.userData.headGroup as THREE.Group | undefined;
      const legs = this.winterDog.userData.legs as THREE.Mesh[] | undefined;
      if (tailPivot) {
        tailPivot.rotation.z = Math.sin(this.elapsed * 14) * 0.45;
      }
      if (headGroup) {
        headGroup.rotation.z = Math.sin(this.elapsed * 4.2) * 0.09;
      }
      if (legs && legs.length === 4) {
        const gait = Math.sin(this.elapsed * 11) * 0.42;
        legs[0].rotation.x = gait;
        legs[1].rotation.x = -gait;
        legs[2].rotation.x = -gait;
        legs[3].rotation.x = gait;
      }
    }

    // 2. Hopping snow birds around village clearings & pond
    for (let i = 0; i < this.snowBirds.length; i++) {
      const b = this.snowBirds[i];
      const bodyGroup = b.mesh.userData.bodyGroup as THREE.Group | undefined;
      const leftWing = b.mesh.userData.leftWing as THREE.Mesh | undefined;
      const rightWing = b.mesh.userData.rightWing as THREE.Mesh | undefined;

      if (!b.hopping) {
        b.waitTimer -= dt;
        if (b.waitTimer <= 0) {
          b.hopping = true;
          b.hopProgress = 0;
          const ang = Math.random() * Math.PI * 2;
          const r = 0.6 + Math.random() * 1.1;
          b.targetX = b.anchorX + Math.cos(ang) * r;
          b.targetZ = b.anchorZ + Math.sin(ang) * r;
          b.mesh.rotation.y = Math.atan2(b.targetX - b.x, b.targetZ - b.z);
        } else if (bodyGroup) {
          // Little head-tilt peck while perched
          bodyGroup.rotation.x = Math.sin(this.elapsed * 5 + i) > 0.75 ? 0.28 : 0;
        }
      } else {
        b.hopProgress += dt * 2.6;
        const t = Math.min(1, b.hopProgress);
        const curX = THREE.MathUtils.lerp(b.x, b.targetX, t);
        const curZ = THREE.MathUtils.lerp(b.z, b.targetZ, t);
        const hopY = Math.sin(t * Math.PI) * 0.42;
        b.mesh.position.set(curX, hopY, curZ);

        const flap = Math.sin(t * Math.PI * 3) * 0.75;
        if (leftWing) leftWing.rotation.z = flap;
        if (rightWing) rightWing.rotation.z = -flap;

        if (t >= 1) {
          b.hopping = false;
          b.x = b.targetX;
          b.z = b.targetZ;
          b.mesh.position.set(b.x, 0, b.z);
          b.waitTimer = 0.7 + Math.random() * 1.5;
          if (leftWing) leftWing.rotation.z = 0;
          if (rightWing) rightWing.rotation.z = 0;
        }
      }
    }
  }

  private updateKnockables(dt: number): void {
    for (const kp of this.knockables) {
      if (!kp.active || !kp.knocked) continue;
      kp.life += dt;
      if (kp.life > 1.4) {
        kp.active = false;
        kp.mesh.visible = false;
        continue;
      }

      kp.vy -= 14.5 * dt;
      kp.x += kp.vx * dt;
      kp.y += kp.vy * dt;
      kp.z += kp.vz * dt;
      if (kp.y < 0) {
        kp.y = 0;
        kp.vy *= -0.35;
        kp.vx *= 0.72;
        kp.vz *= 0.72;
      }

      kp.rotX += dt * 7.5;
      kp.rotZ += dt * 5.2;

      const fadeScale = kp.life > 0.95 ? Math.max(0.01, 1 - (kp.life - 0.95) / 0.45) : 1;
      kp.mesh.position.set(kp.x, kp.y, kp.z);
      kp.mesh.rotation.set(kp.rotX, kp.mesh.rotation.y, kp.rotZ);
      kp.mesh.scale.setScalar(fadeScale);
    }
  }

  private updateParticles(dt: number): void {
    // 1. Update Snow Spray Pool
    let sprayDirty = false;
    for (let i = 0; i < this.sprayPool.length; i++) {
      const p = this.sprayPool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _vec3A.set(0, -10, 0);
        _scaleA.set(0, 0, 0);
        _mat4A.compose(_vec3A, _quatA, _scaleA);
        this.sprayInst.setMatrixAt(i, _mat4A);
        sprayDirty = true;
        continue;
      }

      p.vy -= 12.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.25;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }

      const lifeRatio = 1 - p.life / p.maxLife;
      const s = p.size * Math.sin(Math.min(1, lifeRatio * 1.4) * Math.PI * 0.5);
      _vec3A.set(p.x, p.y, p.z);
      _quatA.setFromAxisAngle(_upAxis, p.rx + p.life * 6);
      _scaleA.setScalar(Math.max(0.01, s));
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.sprayInst.setMatrixAt(i, _mat4A);
      sprayDirty = true;
    }
    if (sprayDirty) {
      this.sprayInst.instanceMatrix.needsUpdate = true;
    }
    if (this.sprayColorDirty && this.sprayInst.instanceColor) {
      this.sprayInst.instanceColor.needsUpdate = true;
      this.sprayColorDirty = false;
    }

    // 2. Update Side Snow-Pile Mounds
    let moundDirty = false;
    for (let i = 0; i < this.moundPool.length; i++) {
      const m = this.moundPool[i];
      if (!m.active) continue;
      m.life += dt;
      if (m.life >= m.maxLife) {
        m.active = false;
        _vec3A.set(0, -10, 0);
        _scaleA.set(0, 0, 0);
        _mat4A.compose(_vec3A, _quatA, _scaleA);
        this.moundInst.setMatrixAt(i, _mat4A);
        moundDirty = true;
        continue;
      }

      const growIn = Math.min(1, m.life * 5.0);
      const fadeOut = m.life > m.maxLife - 1.5 ? Math.max(0.01, (m.maxLife - m.life) / 1.5) : 1;
      const s = m.scale * growIn * fadeOut;
      _vec3A.set(m.x, 0.05, m.z);
      _quatA.identity();
      _scaleA.setScalar(Math.max(0.01, s));
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.moundInst.setMatrixAt(i, _mat4A);
      moundDirty = true;
    }
    if (moundDirty) {
      this.moundInst.instanceMatrix.needsUpdate = true;
    }

    // 3. Spawn cozy cottage chimney smoke
    this.chimneySpawnTimer += dt;
    if (this.chimneySpawnTimer >= 0.36) {
      this.chimneySpawnTimer = 0;
      for (const ch of this.chimneyPositions) {
        this.spawnSmoke(ch.x, ch.y, ch.z, 1.15, 0.85);
      }
    }

    // 4. Update Smoke Pool
    let smokeDirty = false;
    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _vec3A.set(0, -10, 0);
        _scaleA.set(0, 0, 0);
        _mat4A.compose(_vec3A, _quatA, _scaleA);
        this.smokeInst.setMatrixAt(i, _mat4A);
        smokeDirty = true;
        continue;
      }

      p.x += (p.vx + Math.sin(this.elapsed + i) * 0.2) * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = p.life / p.maxLife;
      const s = p.baseScale * (0.45 + t * 1.1) * (1 - t * 0.85);
      _vec3A.set(p.x, p.y, p.z);
      _quatA.identity();
      _scaleA.setScalar(Math.max(0.01, s));
      _mat4A.compose(_vec3A, _quatA, _scaleA);
      this.smokeInst.setMatrixAt(i, _mat4A);
      smokeDirty = true;
    }
    if (smokeDirty) {
      this.smokeInst.instanceMatrix.needsUpdate = true;
    }
  }

  private updateSnowfall(dt: number): void {
    const count = Math.min(this.activeSnowCount, this.snowVel.length);
    const posAttr = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
    const windX = Math.sin(this.elapsed * 0.35) * 0.9;

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      this.snowPositions[ix] += (windX + Math.sin(this.elapsed * 1.4 + i) * 0.35) * dt;
      this.snowPositions[ix + 1] -= this.snowVel[i] * dt;

      if (this.snowPositions[ix + 1] < 0) {
        this.snowPositions[ix] = this.camTarget.x + (Math.random() - 0.5) * 70;
        this.snowPositions[ix + 1] = 22 + Math.random() * 4;
        this.snowPositions[ix + 2] = this.camTarget.z + (Math.random() - 0.5) * 70;
      }
    }
    posAttr.needsUpdate = true;
  }

  private emitHud(force: boolean): void {
    if (this.disposed) return;
    const waveCfg = getWaveConfig(this.wave);
    const maxCap = COMBO_STEPS[this.getMaxComboStepIndex()];
    const comboWin = this.getComboWindowSeconds();
    const clearedPct = Math.min(100, (this.clearedWaveSnowCells / this.totalWaveSnowCells) * 100);
    const cyclePhase = (this.dayCycleSeconds / 96) % 1;
    const fairyLitCount = this.fairyZones.reduce((acc, z) => acc + (z.lit ? 1 : 0), 0);

    if (!force && this.phase === GamePhase.TITLE) return;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      gameMode: this.gameMode,
      mapId: this.mapId,
      score: this.score,
      bestScore: this.bestScore,
      rushBestScore: this.rushBestScore,
      isNewBest: this.isNewBest,
      coins: this.coins,
      combo: this.combo,
      maxComboReached: this.maxComboReached,
      maxComboCap: maxCap,
      comboTimerRatio: comboWin > 0 ? Math.max(0, Math.min(1, this.comboTimer / comboWin)) : 0,
      streakCount: this.streakCount,
      wave: this.wave,
      waveTitle: waveCfg.title,
      clearedPercent: clearedPct,
      targetPercent: waveCfg.targetPercent,
      timeRemaining: this.timeRemaining,
      boostCharge: this.boostCharge,
      isBoosting: this.isBoosting,
      nearGarage: this.nearGarage,
      upgrades: { ...this.upgrades },
      flashDealUpgradeId: this.flashDealUpgradeId,
      consecutiveWavesCleared: this.consecutiveWavesCleared,
      activePowerUps: {
        lavaFrenzy: this.lavaFrenzyTimer,
        giantTruck: this.giantTruckTimer,
        magnetStorm: this.magnetStormTimer,
        comboFreeze: this.comboFreezeTimer,
        cocoaHappyHour: this.cocoaHappyHourTimer,
      },
      selectedTheme: this.selectedTheme,
      unlockedThemes: [...this.unlockedThemes],
      fairyLightsLit: fairyLitCount,
      fairyLightsTotal: this.fairyZones.length,
      sideMissions: this.sideMissions.map((m) => ({
        id: m.id,
        label: m.label,
        progress: m.progress,
        target: m.target,
        rewardCoins: m.rewardCoins,
        completed: m.completed,
      })),
      photoMode: this.photoMode,
      filter8k: this.filter8k,
      graphicsQuality: this.graphicsQuality,
      muted: synthAudio.isMuted(),
      musicMuted: synthAudio.isMusicMuted(),
      totalTilesCleared: this.totalTilesCleared,
      waveCoinsEarned: this.waveCoinsEarned,
      timeOfDayLabel: this.getTimeOfDayLabel(cyclePhase),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    clearTimeout(this.orientationTimer);

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown, { capture: true });
    window.removeEventListener('keyup', this.handleKeyUp, { capture: true });
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    synthAudio.updateContinuous(false, 0, 0, false);
    this.textures.dispose();

    this.disposeObject3D(this.scene);
    this.snowPoints?.geometry.dispose();
    if (this.snowPoints?.material) {
      (this.snowPoints.material as THREE.Material).dispose();
    }

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
