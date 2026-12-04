export enum GamePhase {
  TITLE = 'TITLE',
  PLAYING = 'PLAYING',
  GARAGE = 'GARAGE',
  PAUSED = 'PAUSED',
  WAVE_COMPLETE = 'WAVE_COMPLETE',
  RUSH_COMPLETE = 'RUSH_COMPLETE',
}

export enum GameMode {
  CAREER = 'career',
  ZEN = 'zen',
  TIME_RUSH = 'time_rush',
}

export interface GameModeDef {
  id: GameMode;
  name: string;
  subtitle: string;
  badge: string;
}

export const GAME_MODE_DEFS: GameModeDef[] = [
  {
    id: GameMode.CAREER,
    name: 'Career Waves',
    subtitle: 'Progressive storms, side tasks & garage upgrades',
    badge: 'Waves',
  },
  {
    id: GameMode.ZEN,
    name: 'Zen Mode',
    subtitle: 'Endless chill plowing as snow softly drifts back',
    badge: 'Endless',
  },
  {
    id: GameMode.TIME_RUSH,
    name: '60s Time Rush',
    subtitle: 'High-speed 60s sprint for massive combo scores',
    badge: '60s Sprint',
  },
];

export enum UpgradeId {
  BLADE_WIDTH = 'bladeWidth',
  ENGINE_TORQUE = 'engineTorque',
  SALT_SPREADER = 'saltSpreader',
  COMBO_THERMOS = 'comboThermos',
  SNOW_MAGNET = 'snowMagnet',
}

export interface UpgradeLevels {
  [UpgradeId.BLADE_WIDTH]: number;
  [UpgradeId.ENGINE_TORQUE]: number;
  [UpgradeId.SALT_SPREADER]: number;
  [UpgradeId.COMBO_THERMOS]: number;
  [UpgradeId.SNOW_MAGNET]: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  subtitle: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  effectLabel: (level: number) => string;
}

export const COMBO_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15];

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    id: UpgradeId.BLADE_WIDTH,
    name: 'Wide V-Blade',
    subtitle: 'Clears a wider snow path per pass with steel wings',
    maxLevel: 5,
    baseCost: 45,
    costMultiplier: 1.75,
    effectLabel: (lvl) => `${(2.3 + (lvl - 1) * 0.55).toFixed(1)}m Swath`,
  },
  {
    id: UpgradeId.ENGINE_TORQUE,
    name: 'Engine & Handling',
    subtitle: 'Faster top speed, tighter turning & deep-snow power',
    maxLevel: 5,
    baseCost: 50,
    costMultiplier: 1.75,
    effectLabel: (lvl) => `${Math.round(100 + (lvl - 1) * 22)}% Drive`,
  },
  {
    id: UpgradeId.COMBO_THERMOS,
    name: 'Combo & Thermos',
    subtitle: 'Longer combo window & faster climb up to 15x',
    maxLevel: 5,
    baseCost: 55,
    costMultiplier: 1.8,
    effectLabel: (lvl) => `${(2.8 + (lvl - 1) * 0.55).toFixed(1)}s Hold`,
  },
  {
    id: UpgradeId.SNOW_MAGNET,
    name: 'Magnet & Turbo',
    subtitle: 'Wider gem/coin pull radius & faster turbo boost recharge',
    maxLevel: 4,
    baseCost: 65,
    costMultiplier: 1.85,
    effectLabel: (lvl) => `${(2.6 + (lvl - 1) * 1.5).toFixed(1)}m Pull`,
  },
  {
    id: UpgradeId.SALT_SPREADER,
    name: 'Heated Salt Hopper',
    subtitle: 'Melts trailing edges & increases coin yield per tile',
    maxLevel: 5,
    baseCost: 60,
    costMultiplier: 1.85,
    effectLabel: (lvl) => `+${(lvl - 1) * 25}% Yield`,
  },
];

export enum TruckThemeId {
  CLASSIC_ORANGE = 'classic_orange',
  MINT_GREEN = 'mint_green',
  MIDNIGHT_BLUE = 'midnight_blue',
  SUNSET_RED = 'sunset_red',
  VIP_GOLDEN = 'vip_golden',
}

export interface TruckThemeDef {
  id: TruckThemeId;
  name: string;
  bodyHex: number;
  swatchCss: string;
  trimHex: number;
  cost: number;
  milestoneOnly?: boolean;
  metallic?: boolean;
}

export const TRUCK_THEMES: TruckThemeDef[] = [
  {
    id: TruckThemeId.CLASSIC_ORANGE,
    name: 'Classic Orange',
    bodyHex: 0xea6a1a,
    swatchCss: '#ea6a1a',
    trimHex: 0xf4ece1,
    cost: 0,
  },
  {
    id: TruckThemeId.MINT_GREEN,
    name: 'Mint Green',
    bodyHex: 0x2fb386,
    swatchCss: '#2fb386',
    trimHex: 0xf1f7f5,
    cost: 40,
  },
  {
    id: TruckThemeId.MIDNIGHT_BLUE,
    name: 'Midnight Blue',
    bodyHex: 0x2b55a3,
    swatchCss: '#2b55a3',
    trimHex: 0xf5e8c8,
    cost: 60,
  },
  {
    id: TruckThemeId.SUNSET_RED,
    name: 'Sunset Red',
    bodyHex: 0xd93a38,
    swatchCss: '#d93a38',
    trimHex: 0xf6ebd8,
    cost: 80,
  },
  {
    id: TruckThemeId.VIP_GOLDEN,
    name: 'VIP Golden Plow',
    bodyHex: 0xf5b82e,
    swatchCss: '#f5b82e',
    trimHex: 0xfff8dc,
    cost: 0,
    milestoneOnly: true,
    metallic: true,
  },
];

export enum PowerUpId {
  GIANT_TRUCK = 'giant_truck',
  MAGNET_STORM = 'magnet_storm',
  COMBO_FREEZE = 'combo_freeze',
}

export interface ActivePowerUps {
  lavaFrenzy: number;   // seconds remaining (0 = inactive)
  giantTruck: number;   // seconds remaining
  magnetStorm: number;  // seconds remaining
  comboFreeze: number;  // seconds remaining
  cocoaHappyHour: number; // seconds remaining
}

export enum MapId {
  CABIN_YARD = 'cabin_yard',
  FROZEN_LAKE = 'frozen_lake',
  SKI_LODGE = 'ski_lodge',
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  accentCss: string;
  skyHex: number;
}

export const MAP_DEFS: MapDef[] = [
  {
    id: MapId.CABIN_YARD,
    name: 'Cozy Cabin Yard',
    subtitle: 'Warm timber cabins, pine groves & glowing yard lights',
    accentCss: '#f59e0b',
    skyHex: 0x9fc2e8,
  },
  {
    id: MapId.FROZEN_LAKE,
    name: 'Frozen Lake Park',
    subtitle: 'Wooden bridges, park benches & shoreline ice lanterns',
    accentCss: '#38bdf8',
    skyHex: 0x95c6eb,
  },
  {
    id: MapId.SKI_LODGE,
    name: 'Mountain Ski Lodge',
    subtitle: 'Alpine chalets, ski racks & winding snowy switchbacks',
    accentCss: '#34d399',
    skyHex: 0xa6c5ea,
  },
];

export interface SideMissionSnapshot {
  id: string;
  label: string;
  progress: number;
  target: number;
  rewardCoins: number;
  completed: boolean;
}

export function getUpgradeCost(
  def: UpgradeDef,
  currentLevel: number,
  flashDealUpgradeId?: UpgradeId | null,
): number {
  if (currentLevel >= def.maxLevel) return Infinity;
  const base = Math.round((def.baseCost * Math.pow(def.costMultiplier, currentLevel - 1)) / 5) * 5;
  if (flashDealUpgradeId && flashDealUpgradeId === def.id) {
    return Math.max(10, Math.round((base * 0.5) / 5) * 5);
  }
  return base;
}

export interface WaveInfo {
  wave: number;
  title: string;
  targetPercent: number;
  driftDensity: number;
  deepBankChance: number;
  iceChance: number;
  pickupCount: number;
  goldenDriftCount: number;
  mysteryCrateCount: number;
  clearBonus: number;
}

export const WAVE_TITLES = [
  'First Morning Dusting',
  'Cocoa Lane Flurry',
  'Lantern Square Drift',
  'Alpine Squall',
  'Fireside Blizzard',
  'Evergreen Whiteout',
];

export function getWaveConfig(wave: number): WaveInfo {
  const idx = Math.min(wave - 1, WAVE_TITLES.length - 1);
  const title =
    wave <= WAVE_TITLES.length
      ? WAVE_TITLES[idx]
      : `Endless Storm #${wave - WAVE_TITLES.length}`;
  return {
    wave,
    title,
    targetPercent: Math.min(94, 82 + (wave - 1) * 2),
    driftDensity: Math.min(1, 0.74 + (wave - 1) * 0.06),
    deepBankChance: Math.min(0.55, 0.16 + (wave - 1) * 0.07),
    iceChance: Math.min(0.22, wave >= 2 ? 0.05 + (wave - 2) * 0.035 : 0),
    pickupCount: 9 + Math.min(10, wave * 2),
    goldenDriftCount: wave === 1 ? 1 : 2,
    mysteryCrateCount: wave === 1 ? 2 : 3,
    clearBonus: 80 + wave * 35,
  };
}

export interface FloatingPop {
  id: number;
  text: string;
  x: number;
  y: number;
  tone: 'snow' | 'combo' | 'star' | 'bank';
}

export type GraphicsQuality = 'high' | 'fast';

export interface HudSnapshot {
  phase: GamePhase;
  gameMode: GameMode;
  mapId: MapId;
  score: number;
  bestScore: number;
  rushBestScore: number;
  isNewBest: boolean;
  coins: number;
  combo: number;
  maxComboReached: number;
  maxComboCap: number;
  comboTimerRatio: number;
  streakCount: number;
  wave: number;
  waveTitle: string;
  clearedPercent: number;
  targetPercent: number;
  timeRemaining: number;
  boostCharge: number; // 0..1
  isBoosting: boolean;
  nearGarage: boolean;
  upgrades: UpgradeLevels;
  flashDealUpgradeId: UpgradeId | null;
  consecutiveWavesCleared: number;
  activePowerUps: ActivePowerUps;
  selectedTheme: TruckThemeId;
  unlockedThemes: TruckThemeId[];
  fairyLightsLit: number;
  fairyLightsTotal: number;
  sideMissions: SideMissionSnapshot[];
  photoMode: boolean;
  filter8k: boolean;
  graphicsQuality: GraphicsQuality;
  muted: boolean; // SFX muted
  musicMuted: boolean;
  totalTilesCleared: number;
  waveCoinsEarned: number;
  timeOfDayLabel: string;
}
