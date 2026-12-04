import { MapId, WaveInfo } from '../types/game';

export const GRID_SIZE = 64;
export const WORLD_SPAN = 56; // -28 .. +28
export const CELL_SIZE = WORLD_SPAN / GRID_SIZE; // 0.875
export const HALF_SPAN = WORLD_SPAN / 2;

export enum CellSurface {
  PARK = 0,     // Non-drivable scenic snow/lawn
  ROAD = 1,     // Main cobblestone road / plaza / bridge deck
  DRIVEWAY = 2, // Cottage driveway, lodge apron, or garage apron
  POND = 3,     // Frozen scenic pond/lake
}

export enum SnowKind {
  NONE = 0,
  LIGHT = 1,
  DEEP = 2,
  ICE = 3,
}

export interface ObstacleCircle {
  x: number;
  z: number;
  radius: number;
}

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface VillageStructure {
  kind:
    | 'cottage'
    | 'garage'
    | 'snowman'
    | 'lamp'
    | 'monument'
    | 'bridge'
    | 'bench'
    | 'iceLantern'
    | 'chalet'
    | 'skiRack';
  x: number;
  z: number;
  rotationY: number;
  variant?: number;
}

export interface FairyLightZone {
  id: string;
  label: string;
  posts: Array<{ x: number; z: number }>;
  checkX: number;
  checkZ: number;
  checkRadius: number;
  lightX: number;
  lightZ: number;
}

export interface PondSurfaceDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export interface VillageLayout {
  mapId: MapId;
  surfaces: Uint8Array; // GRID_SIZE * GRID_SIZE
  plowableIndices: number[];
  boxObstacles: ObstacleBox[];
  circleObstacles: ObstacleCircle[];
  structures: VillageStructure[];
  treePositions: Array<{ x: number; z: number; scale: number }>;
  fenceSegments: Array<{ x: number; z: number; rotationY: number }>;
  knockableSpawns: Array<{ x: number; z: number; kind: 'miniSnowman' | 'snowCone' | 'snowCrate' }>;
  fairyLightZones: FairyLightZone[];
  garageZone: { x: number; z: number; radius: number };
  pondSurfaces: PondSurfaceDef[];
  spawnPos: { x: number; z: number; heading: number };
  missionZone: { label: string; x: number; z: number; radius: number };
  dogOrbit: { x: number; z: number; rx: number; rz: number };
  birdAnchors: Array<[number, number]>;
}

export function gridToWorld(gx: number, gz: number): { x: number; z: number } {
  return {
    x: -HALF_SPAN + (gx + 0.5) * CELL_SIZE,
    z: -HALF_SPAN + (gz + 0.5) * CELL_SIZE,
  };
}

export function worldToGrid(wx: number, wz: number): { gx: number; gz: number } {
  return {
    gx: Math.floor((wx + HALF_SPAN) / CELL_SIZE),
    gz: Math.floor((wz + HALF_SPAN) / CELL_SIZE),
  };
}

function createRng(seedInit: number) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function addOuterPineForest(
  treePositions: Array<{ x: number; z: number; scale: number }>,
  circleObstacles: ObstacleCircle[],
  rand: () => number,
) {
  for (let i = 0; i < 84; i++) {
    const angle = (i / 84) * Math.PI * 2 + (rand() - 0.5) * 0.05;
    const dist = 26.2 + rand() * 14.0;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    const scale = 0.85 + rand() * 0.45;
    treePositions.push({ x: tx, z: tz, scale });
    if (dist < 29.0) {
      circleObstacles.push({ x: tx, z: tz, radius: 0.85 * scale });
    }
  }
  for (let i = 0; i < 42; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 42 + rand() * 32;
    treePositions.push({
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      scale: 0.9 + rand() * 0.5,
    });
  }
}

function addPerimeterFences(fenceSegments: Array<{ x: number; z: number; rotationY: number }>) {
  for (let d = -22; d <= 22; d += 4) {
    fenceSegments.push({ x: d, z: -24.2, rotationY: 0 });
    fenceSegments.push({ x: d, z: 24.2, rotationY: 0 });
    fenceSegments.push({ x: -24.2, z: d, rotationY: Math.PI / 2 });
    fenceSegments.push({ x: 24.2, z: d, rotationY: Math.PI / 2 });
  }
}

// ---------------------------------------------------------------------------
// 1. COZY CABIN YARD
// ---------------------------------------------------------------------------
function surfaceCabinYard(x: number, z: number): CellSurface {
  const pondDx = (x - 10.5) / 5.2;
  const pondDz = (z - 10.5) / 4.2;
  if (pondDx * pondDx + pondDz * pondDz < 1.0) return CellSurface.POND;

  const rCenter = Math.hypot(x, z);
  if (rCenter < 7.6 && rCenter > 2.0) return CellSurface.ROAD;

  if (Math.abs(x) < 3.1 && Math.abs(z) < 22.8) return CellSurface.ROAD;
  if (Math.abs(z) < 3.1 && Math.abs(x) < 22.8) return CellSurface.ROAD;

  const ax = Math.abs(x);
  const az = Math.abs(z);
  if ((ax > 16.6 && ax < 22.4 && az < 22.4) || (az > 16.6 && az < 22.4 && ax < 22.4)) {
    return CellSurface.ROAD;
  }

  if (x > -16.8 && x < -9.2 && z > -13.5 && z < -9.8) return CellSurface.DRIVEWAY;
  if (x > 9.2 && x < 16.8 && z > -13.5 && z < -9.8) return CellSurface.DRIVEWAY;
  if (x > -16.8 && x < -9.2 && z > 9.8 && z < 13.5) return CellSurface.DRIVEWAY;
  if (x > -16.6 && x < -9.0 && z > 2.8 && z < 7.6) return CellSurface.DRIVEWAY;

  return CellSurface.PARK;
}

function buildCabinYardLayout(): VillageLayout {
  const surfaces = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const plowableIndices: number[] = [];
  for (let gz = 0; gz < GRID_SIZE; gz++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const idx = gz * GRID_SIZE + gx;
      const { x, z } = gridToWorld(gx, gz);
      const surf = surfaceCabinYard(x, z);
      surfaces[idx] = surf;
      if (surf === CellSurface.ROAD || surf === CellSurface.DRIVEWAY) {
        plowableIndices.push(idx);
      }
    }
  }

  const boxObstacles: ObstacleBox[] = [];
  const circleObstacles: ObstacleCircle[] = [];
  const structures: VillageStructure[] = [];

  structures.push({ kind: 'monument', x: 0, z: 0, rotationY: 0 });
  circleObstacles.push({ x: 0, z: 0, radius: 1.95 });

  const cottages = [
    { x: -11.5, z: -13.8, rot: 0, variant: 0 },
    { x: 11.5, z: -13.8, rot: Math.PI * 0.5, variant: 1 },
    { x: -11.5, z: 13.8, rot: -Math.PI * 0.5, variant: 2 },
  ];
  for (const c of cottages) {
    structures.push({ kind: 'cottage', x: c.x, z: c.z, rotationY: c.rot, variant: c.variant });
    boxObstacles.push({ minX: c.x - 2.6, maxX: c.x + 2.6, minZ: c.z - 2.4, maxZ: c.z + 2.4 });
  }

  const garagePos = { x: -12.8, z: 9.2 };
  structures.push({ kind: 'garage', x: garagePos.x, z: garagePos.z, rotationY: Math.PI });
  boxObstacles.push({
    minX: garagePos.x - 2.7,
    maxX: garagePos.x + 2.7,
    minZ: garagePos.z - 2.1,
    maxZ: garagePos.z + 2.1,
  });

  circleObstacles.push({ x: 10.5, z: 10.5, radius: 3.9 });

  const snowmen = [
    { x: 5.6, z: 8.8, rot: -0.6 },
    { x: -6.2, z: -6.4, rot: 0.8 },
    { x: 7.2, z: -7.4, rot: -2.2 },
  ];
  for (const sm of snowmen) {
    structures.push({ kind: 'snowman', x: sm.x, z: sm.z, rotationY: sm.rot });
    circleObstacles.push({ x: sm.x, z: sm.z, radius: 0.72 });
  }

  const lamps = [
    { x: -3.5, z: -3.5, rot: Math.PI * 0.25 },
    { x: 3.5, z: -3.5, rot: -Math.PI * 0.25 },
    { x: -3.5, z: 3.5, rot: Math.PI * 0.75 },
    { x: 3.5, z: 3.5, rot: -Math.PI * 0.75 },
    { x: -16.2, z: -3.5, rot: 0 },
    { x: 16.2, z: 3.5, rot: Math.PI },
    { x: 3.5, z: -16.2, rot: -Math.PI * 0.5 },
    { x: -3.5, z: 16.2, rot: Math.PI * 0.5 },
  ];
  for (const lp of lamps) {
    structures.push({ kind: 'lamp', x: lp.x, z: lp.z, rotationY: lp.rot });
    circleObstacles.push({ x: lp.x, z: lp.z, radius: 0.38 });
  }

  const rand = createRng(4242);
  const treePositions: Array<{ x: number; z: number; scale: number }> = [];
  const parkTreeCandidates = [
    [-7.5, -11.5], [-14.2, -7.2], [-7.2, -14.8],
    [7.5, -11.2], [14.2, -7.2], [7.2, -14.6],
    [14.2, 6.2], [6.4, 14.5], [14.6, 14.6],
    [-7.2, 13.8], [-14.2, 14.2], [-6.8, 7.2],
  ];
  for (const [tx, tz] of parkTreeCandidates) {
    const scale = 0.86 + rand() * 0.28;
    treePositions.push({ x: tx, z: tz, scale });
    circleObstacles.push({ x: tx, z: tz, radius: 0.78 * scale });
  }
  addOuterPineForest(treePositions, circleObstacles, rand);

  const fenceSegments: Array<{ x: number; z: number; rotationY: number }> = [];
  addPerimeterFences(fenceSegments);

  const knockableSpawns: VillageLayout['knockableSpawns'] = [
    { x: -4.2, z: -1.8, kind: 'snowCone' },
    { x: 4.5, z: 1.9, kind: 'snowCone' },
    { x: -1.8, z: -11.2, kind: 'miniSnowman' },
    { x: 2.1, z: 12.4, kind: 'miniSnowman' },
    { x: 14.5, z: -1.8, kind: 'snowCrate' },
    { x: -14.8, z: 1.4, kind: 'snowCrate' },
    { x: -19.2, z: -11.5, kind: 'snowCone' },
    { x: 19.4, z: -12.2, kind: 'miniSnowman' },
    { x: 19.1, z: 11.8, kind: 'snowCrate' },
    { x: 10.8, z: -19.2, kind: 'miniSnowman' },
    { x: -9.8, z: -19.5, kind: 'snowCrate' },
    { x: 11.4, z: 19.2, kind: 'snowCone' },
  ];

  const fairyLightZones: FairyLightZone[] = [
    {
      id: 'nw-cottage',
      label: 'Maple Cottage Lights',
      posts: [{ x: -14.8, z: -9.4 }, { x: -11.8, z: -9.4 }, { x: -8.8, z: -9.4 }],
      checkX: -13.5,
      checkZ: -11.2,
      checkRadius: 5.2,
      lightX: -11.8,
      lightZ: -9.4,
    },
    {
      id: 'ne-cottage',
      label: 'Pinehurst Yard Lights',
      posts: [{ x: 8.6, z: -15.6 }, { x: 8.6, z: -12.5 }, { x: 8.6, z: -9.4 }],
      checkX: 13.0,
      checkZ: -11.2,
      checkRadius: 5.2,
      lightX: 8.6,
      lightZ: -12.5,
    },
    {
      id: 'sw-cottage',
      label: 'Hearthside Yard Lights',
      posts: [{ x: -8.6, z: 9.4 }, { x: -8.6, z: 12.6 }, { x: -8.6, z: 15.8 }],
      checkX: -13.0,
      checkZ: 11.2,
      checkRadius: 5.2,
      lightX: -8.6,
      lightZ: 12.6,
    },
    {
      id: 'se-pond',
      label: 'Pond Walk Lights',
      posts: [{ x: 5.0, z: 6.8 }, { x: 5.2, z: 10.5 }, { x: 5.0, z: 14.2 }],
      checkX: 2.2,
      checkZ: 4.8,
      checkRadius: 5.4,
      lightX: 5.2,
      lightZ: 10.5,
    },
  ];

  return {
    mapId: MapId.CABIN_YARD,
    surfaces,
    plowableIndices,
    boxObstacles,
    circleObstacles,
    structures,
    treePositions,
    fenceSegments,
    knockableSpawns,
    fairyLightZones,
    garageZone: { x: -12.8, z: 5.4, radius: 2.3 },
    pondSurfaces: [{ x: 10.5, z: 10.5, rx: 5.15, rz: 4.14 }],
    spawnPos: { x: 0, z: 5.4, heading: Math.PI * 0.5 },
    missionZone: { label: 'Clear Maple Cottage Driveway', x: -13.0, z: -11.5, radius: 4.5 },
    dogOrbit: { x: 10.5, z: 10.5, rx: 5.45, rz: 4.45 },
    birdAnchors: [[1.8, 1.5], [-1.7, 1.4], [6.2, 9.8], [-6.5, -5.8]],
  };
}

// ---------------------------------------------------------------------------
// 2. FROZEN LAKE PARK (Wooden Bridges, Park Benches, Glowing Ice Lanterns)
// ---------------------------------------------------------------------------
function surfaceFrozenLake(x: number, z: number): CellSurface {
  // Twin drivable wooden bridges crossing the central frozen lake at x = -6.0 and x = +6.0
  if ((Math.abs(x + 6.0) < 2.25 || Math.abs(x - 6.0) < 2.25) && z > -6.5 && z < 8.5) {
    return CellSurface.ROAD;
  }

  // Expansive Frozen Lake oval in center
  const lx = x / 13.5;
  const lz = (z - 1.0) / 6.2;
  if (lx * lx + lz * lz < 1.0) {
    return CellSurface.POND;
  }

  // Lakeside Promenade Ring & Outer Park Loop
  const ax = Math.abs(x);
  const az = Math.abs(z);
  // Inner shoreline ring
  if (Math.abs(z + 9.2) < 2.8 && ax < 20.5) return CellSurface.ROAD;
  if (Math.abs(z - 11.2) < 2.8 && ax < 20.5) return CellSurface.ROAD;
  if (ax > 14.5 && ax < 20.5 && z > -12.0 && z < 14.0) return CellSurface.ROAD;

  // Outer Scenic Park Boulevard
  if ((ax > 18.2 && ax < 22.8 && az < 22.8) || (az > 18.0 && az < 22.8 && ax < 22.8)) {
    return CellSurface.ROAD;
  }

  // North & South Park Connector Paths + Garage Apron
  if (Math.abs(x) < 2.9 && (z < -8.0 || z > 10.0) && az < 22.8) return CellSurface.ROAD;
  if (x > -15.2 && x < -9.2 && z > -18.0 && z < -11.5) return CellSurface.DRIVEWAY;

  return CellSurface.PARK;
}

function buildFrozenLakeLayout(): VillageLayout {
  const surfaces = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const plowableIndices: number[] = [];
  for (let gz = 0; gz < GRID_SIZE; gz++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const idx = gz * GRID_SIZE + gx;
      const { x, z } = gridToWorld(gx, gz);
      const surf = surfaceFrozenLake(x, z);
      surfaces[idx] = surf;
      if (surf === CellSurface.ROAD || surf === CellSurface.DRIVEWAY) {
        plowableIndices.push(idx);
      }
    }
  }

  const boxObstacles: ObstacleBox[] = [];
  const circleObstacles: ObstacleCircle[] = [];
  const structures: VillageStructure[] = [];

  // Two drivable Wooden Bridges spanning the lake at x = -6 and x = +6
  for (const bx of [-6.0, 6.0]) {
    structures.push({ kind: 'bridge', x: bx, z: 1.0, rotationY: 0 });
    // Thin side-rail collision boxes so truck stays smoothly inside bridge deck!
    boxObstacles.push({ minX: bx - 2.65, maxX: bx - 2.15, minZ: -4.6, maxZ: 6.6 });
    boxObstacles.push({ minX: bx + 2.15, maxX: bx + 2.65, minZ: -4.6, maxZ: 6.6 });
  }

  // Open water lake obstacles (center island + flanks between/outside bridges)
  boxObstacles.push({ minX: -3.2, maxX: 3.2, minZ: -4.8, maxZ: 6.8 });
  circleObstacles.push({ x: -10.8, z: 1.0, radius: 2.5 });
  circleObstacles.push({ x: 10.8, z: 1.0, radius: 2.5 });

  // Center lake monument on icy island between the two bridges
  structures.push({ kind: 'monument', x: 0, z: 1.0, rotationY: 0 });

  // Cozy Park Garage at NW lakeside pocket
  const garagePos = { x: -12.4, z: -15.8 };
  structures.push({ kind: 'garage', x: garagePos.x, z: garagePos.z, rotationY: 0 });
  boxObstacles.push({
    minX: garagePos.x - 2.7,
    maxX: garagePos.x + 2.7,
    minZ: garagePos.z - 2.1,
    maxZ: garagePos.z + 2.1,
  });

  // Lakeside Warming Cottage (NE corner)
  structures.push({ kind: 'cottage', x: 12.2, z: -15.6, rotationY: 0, variant: 1 });
  boxObstacles.push({ minX: 9.6, maxX: 14.8, minZ: -18.0, maxZ: -13.2 });

  // Park Benches along north & south lakeside promenades
  const benches = [
    { x: -1.8, z: -6.2, rot: 0 },
    { x: 1.8, z: -6.2, rot: 0 },
    { x: -1.8, z: 8.2, rot: Math.PI },
    { x: 1.8, z: 8.2, rot: Math.PI },
    { x: -12.2, z: 15.0, rot: Math.PI * 0.5 },
    { x: 12.2, z: 15.0, rot: -Math.PI * 0.5 },
  ];
  for (const b of benches) {
    structures.push({ kind: 'bench', x: b.x, z: b.z, rotationY: b.rot });
    circleObstacles.push({ x: b.x, z: b.z, radius: 0.72 });
  }

  // Glowing Ice Lanterns lining shorelines & bridge entrances
  const lanterns = [
    { x: -8.8, z: -6.0 },
    { x: -3.2, z: -6.0 },
    { x: 3.2, z: -6.0 },
    { x: 8.8, z: -6.0 },
    { x: -8.8, z: 8.0 },
    { x: -3.2, z: 8.0 },
    { x: 3.2, z: 8.0 },
    { x: 8.8, z: 8.0 },
    { x: -14.0, z: 1.0 },
    { x: 14.0, z: 1.0 },
  ];
  for (const l of lanterns) {
    structures.push({ kind: 'iceLantern', x: l.x, z: l.z, rotationY: 0 });
    circleObstacles.push({ x: l.x, z: l.z, radius: 0.45 });
  }

  const rand = createRng(7319);
  const treePositions: Array<{ x: number; z: number; scale: number }> = [];
  const parkTrees = [
    [-7.2, -15.5], [7.2, -15.5], [-16.2, -15.2], [16.5, -15.2],
    [-8.0, 15.4], [8.0, 15.4], [-15.8, 15.8], [15.8, 15.8],
    [0, 16.0], [-4.2, 16.2], [4.2, 16.2],
  ];
  for (const [tx, tz] of parkTrees) {
    const scale = 0.85 + rand() * 0.3;
    treePositions.push({ x: tx, z: tz, scale });
    circleObstacles.push({ x: tx, z: tz, radius: 0.78 * scale });
  }
  addOuterPineForest(treePositions, circleObstacles, rand);

  const fenceSegments: Array<{ x: number; z: number; rotationY: number }> = [];
  addPerimeterFences(fenceSegments);

  const knockableSpawns: VillageLayout['knockableSpawns'] = [
    { x: -6.0, z: 1.0, kind: 'snowCone' },
    { x: 6.0, z: 1.0, kind: 'snowCone' },
    { x: 0, z: -9.5, kind: 'miniSnowman' },
    { x: 0, z: 11.5, kind: 'miniSnowman' },
    { x: -17.5, z: -3.5, kind: 'snowCrate' },
    { x: 17.5, z: 3.5, kind: 'snowCrate' },
    { x: -11.5, z: 11.2, kind: 'miniSnowman' },
    { x: 11.5, z: -9.2, kind: 'snowCone' },
    { x: -19.5, z: -19.5, kind: 'snowCrate' },
    { x: 19.5, z: 19.5, kind: 'miniSnowman' },
    { x: -9.5, z: 20.2, kind: 'snowCone' },
    { x: 9.5, z: -20.2, kind: 'miniSnowman' },
  ];

  const fairyLightZones: FairyLightZone[] = [
    {
      id: 'west-bridge',
      label: 'West Bridge Lanterns',
      posts: [{ x: -8.6, z: -5.4 }, { x: -8.6, z: 1.0 }, { x: -8.6, z: 7.4 }],
      checkX: -6.0,
      checkZ: 1.0,
      checkRadius: 5.2,
      lightX: -8.6,
      lightZ: 1.0,
    },
    {
      id: 'east-bridge',
      label: 'East Bridge Lanterns',
      posts: [{ x: 8.6, z: -5.4 }, { x: 8.6, z: 1.0 }, { x: 8.6, z: 7.4 }],
      checkX: 6.0,
      checkZ: 1.0,
      checkRadius: 5.2,
      lightX: 8.6,
      lightZ: 1.0,
    },
    {
      id: 'north-shore',
      label: 'North Shore Walk',
      posts: [{ x: -3.5, z: -6.8 }, { x: 0, z: -6.8 }, { x: 3.5, z: -6.8 }],
      checkX: 0,
      checkZ: -9.2,
      checkRadius: 4.8,
      lightX: 0,
      lightZ: -6.8,
    },
    {
      id: 'south-shore',
      label: 'South Shore Walk',
      posts: [{ x: -3.5, z: 8.8 }, { x: 0, z: 8.8 }, { x: 3.5, z: 8.8 }],
      checkX: 0,
      checkZ: 11.2,
      checkRadius: 4.8,
      lightX: 0,
      lightZ: 8.8,
    },
  ];

  return {
    mapId: MapId.FROZEN_LAKE,
    surfaces,
    plowableIndices,
    boxObstacles,
    circleObstacles,
    structures,
    treePositions,
    fenceSegments,
    knockableSpawns,
    fairyLightZones,
    garageZone: { x: -12.4, z: -12.2, radius: 2.3 },
    pondSurfaces: [{ x: 0, z: 1.0, rx: 13.4, rz: 6.1 }],
    spawnPos: { x: 0, z: -9.5, heading: Math.PI * 0.5 },
    missionZone: { label: 'Clear Twin Lake Bridges', x: 6.0, z: 1.0, radius: 5.2 },
    dogOrbit: { x: 0, z: 11.2, rx: 4.2, rz: 1.4 },
    birdAnchors: [[-3.5, -7.2], [3.5, -7.2], [-3.5, 9.2], [3.5, 9.2]],
  };
}

// ---------------------------------------------------------------------------
// 3. MOUNTAIN SKI LODGE (Chalets, Ski Racks, Winding Switchback Paths)
// ---------------------------------------------------------------------------
function surfaceSkiLodge(x: number, z: number): CellSurface {
  // Winding alpine S-curve switchbacks across the mountainside
  const curveZ1 = Math.sin(x * 0.16) * 4.2 - 8.5;
  const curveZ2 = Math.sin(-x * 0.16) * 4.2 + 7.5;
  if (Math.abs(z - curveZ1) < 2.65 && Math.abs(x) < 21.5) return CellSurface.ROAD;
  if (Math.abs(z - curveZ2) < 2.65 && Math.abs(x) < 21.5) return CellSurface.ROAD;

  // Hairpin switchback connectors at West (-19.2) and East (+19.2) + Central Lift Spur
  if (Math.abs(x + 18.8) < 2.8 && z > -15.5 && z < 16.5) return CellSurface.ROAD;
  if (Math.abs(x - 18.8) < 2.8 && z > -15.5 && z < 16.5) return CellSurface.ROAD;
  if (Math.abs(x) < 2.8 && z > -13.0 && z < 12.5) return CellSurface.ROAD;

  // Top & Bottom Lodge Courtyards
  if (Math.abs(z + 18.5) < 2.6 && Math.abs(x) < 21.0) return CellSurface.ROAD;
  if (Math.abs(z - 18.5) < 2.6 && Math.abs(x) < 21.0) return CellSurface.ROAD;

  // Main Grand Ski Lodge Courtyard Apron (center-north)
  if (x > -8.5 && x < 8.5 && z > -4.8 && z < 3.6) return CellSurface.DRIVEWAY;

  // Garage Bay Apron (SW corner)
  if (x > -15.8 && x < -9.2 && z > 12.2 && z < 17.0) return CellSurface.DRIVEWAY;

  return CellSurface.PARK;
}

function buildSkiLodgeLayout(): VillageLayout {
  const surfaces = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const plowableIndices: number[] = [];
  for (let gz = 0; gz < GRID_SIZE; gz++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const idx = gz * GRID_SIZE + gx;
      const { x, z } = gridToWorld(gx, gz);
      const surf = surfaceSkiLodge(x, z);
      surfaces[idx] = surf;
      if (surf === CellSurface.ROAD || surf === CellSurface.DRIVEWAY) {
        plowableIndices.push(idx);
      }
    }
  }

  const boxObstacles: ObstacleBox[] = [];
  const circleObstacles: ObstacleCircle[] = [];
  const structures: VillageStructure[] = [];

  // Two Grand Alpine Ski Lodge Chalets
  const chalets = [
    { x: 0, z: -13.6, rot: 0, variant: 0 },
    { x: -11.2, z: -0.6, rot: Math.PI * 0.25, variant: 1 },
  ];
  for (const ch of chalets) {
    structures.push({ kind: 'chalet', x: ch.x, z: ch.z, rotationY: ch.rot, variant: ch.variant });
    boxObstacles.push({ minX: ch.x - 3.0, maxX: ch.x + 3.0, minZ: ch.z - 2.6, maxZ: ch.z + 2.6 });
  }

  // Cozy Timber Warming Hut (East side)
  structures.push({ kind: 'cottage', x: 11.8, z: -0.5, rotationY: -Math.PI * 0.5, variant: 2 });
  boxObstacles.push({ minX: 9.2, maxX: 14.4, minZ: -2.9, maxZ: 1.9 });

  // Garage Workshop in SW Alpine Pocket
  const garagePos = { x: -12.6, z: 14.8 };
  structures.push({ kind: 'garage', x: garagePos.x, z: garagePos.z, rotationY: Math.PI });
  boxObstacles.push({
    minX: garagePos.x - 2.7,
    maxX: garagePos.x + 2.7,
    minZ: garagePos.z - 2.1,
    maxZ: garagePos.z + 2.1,
  });

  // Colorful Ski Racks outside Chalets & Apron
  const skiRacks = [
    { x: -5.4, z: -4.2, rot: 0.15 },
    { x: 5.4, z: -4.2, rot: -0.15 },
    { x: 11.0, z: 12.6, rot: 0.4 },
    { x: -5.6, z: 13.6, rot: 0 },
  ];
  for (const sr of skiRacks) {
    structures.push({ kind: 'skiRack', x: sr.x, z: sr.z, rotationY: sr.rot });
    circleObstacles.push({ x: sr.x, z: sr.z, radius: 1.15 });
  }

  // Festive Monument & Lamps along switchbacks
  structures.push({ kind: 'monument', x: 0, z: 12.8, rotationY: 0 });
  circleObstacles.push({ x: 0, z: 12.8, radius: 1.95 });

  const lamps = [
    { x: -7.5, z: -0.8, rot: 0 },
    { x: 7.5, z: -0.8, rot: Math.PI },
    { x: -15.4, z: -8.5, rot: 0 },
    { x: 15.4, z: -8.5, rot: Math.PI },
    { x: -15.4, z: 7.5, rot: 0 },
    { x: 15.4, z: 7.5, rot: Math.PI },
  ];
  for (const lp of lamps) {
    structures.push({ kind: 'lamp', x: lp.x, z: lp.z, rotationY: lp.rot });
    circleObstacles.push({ x: lp.x, z: lp.z, radius: 0.38 });
  }

  // Lodge Snowmen
  const snowmen = [
    { x: 5.2, z: 13.2, rot: -0.5 },
    { x: -6.8, z: -13.6, rot: 0.6 },
  ];
  for (const sm of snowmen) {
    structures.push({ kind: 'snowman', x: sm.x, z: sm.z, rotationY: sm.rot });
    circleObstacles.push({ x: sm.x, z: sm.z, radius: 0.72 });
  }

  const rand = createRng(9157);
  const treePositions: Array<{ x: number; z: number; scale: number }> = [];
  const alpineTrees = [
    [-11.8, -14.2], [11.8, -14.2], [-7.5, -15.0], [7.5, -15.0],
    [-9.5, 4.2], [9.5, 4.2], [-14.2, 1.5], [14.6, 1.5],
    [13.5, 14.5], [7.5, 14.2], [-7.5, 15.2],
  ];
  for (const [tx, tz] of alpineTrees) {
    const scale = 0.9 + rand() * 0.32;
    treePositions.push({ x: tx, z: tz, scale });
    circleObstacles.push({ x: tx, z: tz, radius: 0.78 * scale });
  }
  addOuterPineForest(treePositions, circleObstacles, rand);

  const fenceSegments: Array<{ x: number; z: number; rotationY: number }> = [];
  addPerimeterFences(fenceSegments);

  const knockableSpawns: VillageLayout['knockableSpawns'] = [
    { x: -3.2, z: -0.8, kind: 'snowCone' },
    { x: 3.4, z: -0.8, kind: 'snowCone' },
    { x: -10.5, z: -8.5, kind: 'miniSnowman' },
    { x: 10.5, z: -8.5, kind: 'miniSnowman' },
    { x: -10.5, z: 7.5, kind: 'snowCrate' },
    { x: 10.5, z: 7.5, kind: 'snowCrate' },
    { x: -18.8, z: 0, kind: 'miniSnowman' },
    { x: 18.8, z: 0, kind: 'snowCone' },
    { x: 0, z: -18.5, kind: 'miniSnowman' },
    { x: 0, z: 18.5, kind: 'snowCrate' },
    { x: 12.2, z: 18.5, kind: 'snowCone' },
    { x: -12.2, z: -18.5, kind: 'miniSnowman' },
  ];

  const fairyLightZones: FairyLightZone[] = [
    {
      id: 'lodge-apron',
      label: 'Grand Chalet Patio',
      posts: [{ x: -6.2, z: 3.6 }, { x: 0, z: 3.6 }, { x: 6.2, z: 3.6 }],
      checkX: 0,
      checkZ: -0.6,
      checkRadius: 5.5,
      lightX: 0,
      lightZ: 3.6,
    },
    {
      id: 'west-switchback',
      label: 'West Switchback Lights',
      posts: [{ x: -16.4, z: -5.2 }, { x: -16.4, z: 0 }, { x: -16.4, z: 5.2 }],
      checkX: -18.8,
      checkZ: 0,
      checkRadius: 4.8,
      lightX: -16.4,
      lightZ: 0,
    },
    {
      id: 'east-switchback',
      label: 'East Switchback Lights',
      posts: [{ x: 16.4, z: -5.2 }, { x: 16.4, z: 0 }, { x: 16.4, z: 5.2 }],
      checkX: 18.8,
      checkZ: 0,
      checkRadius: 4.8,
      lightX: 16.4,
      lightZ: 0,
    },
    {
      id: 'south-lift-plaza',
      label: 'Lift Plaza Lights',
      posts: [{ x: -4.2, z: 15.6 }, { x: 0, z: 15.6 }, { x: 4.2, z: 15.6 }],
      checkX: 0,
      checkZ: 18.5,
      checkRadius: 4.8,
      lightX: 0,
      lightZ: 15.6,
    },
  ];

  return {
    mapId: MapId.SKI_LODGE,
    surfaces,
    plowableIndices,
    boxObstacles,
    circleObstacles,
    structures,
    treePositions,
    fenceSegments,
    knockableSpawns,
    fairyLightZones,
    garageZone: { x: -12.6, z: 12.2, radius: 2.3 },
    pondSurfaces: [],
    spawnPos: { x: 0, z: 1.8, heading: Math.PI * 0.5 },
    missionZone: { label: 'Clear Lodge Patio Apron', x: 0, z: -0.8, radius: 5.2 },
    dogOrbit: { x: 0, z: 12.8, rx: 3.2, rz: 2.8 },
    birdAnchors: [[-4.8, -3.5], [4.8, -3.5], [0, 15.5], [-8.5, 7.5]],
  };
}

export function buildVillageLayout(mapId: MapId = MapId.CABIN_YARD): VillageLayout {
  if (mapId === MapId.FROZEN_LAKE) {
    return buildFrozenLakeLayout();
  }
  if (mapId === MapId.SKI_LODGE) {
    return buildSkiLodgeLayout();
  }
  return buildCabinYardLayout();
}

export function generateWaveSnow(
  layout: VillageLayout,
  wave: WaveInfo,
  depths: Float32Array,
  kinds: Uint8Array,
): number {
  let totalSnowCells = 0;
  const wSeedBase = wave.wave * 9173 + 101;

  for (let i = 0; i < layout.plowableIndices.length; i++) {
    const idx = layout.plowableIndices[i];
    const gx = idx % GRID_SIZE;
    const gz = Math.floor(idx / GRID_SIZE);
    const { x, z } = gridToWorld(gx, gz);

    // Keep the immediate garage service pad clean
    const gdx = x - layout.garageZone.x;
    const gdz = z - layout.garageZone.z;
    if (gdx * gdx + gdz * gdz < 3.6) {
      depths[idx] = 0;
      kinds[idx] = SnowKind.NONE;
      continue;
    }

    const n1 = Math.sin(x * 0.28 + wave.wave * 1.1) * Math.cos(z * 0.24 - wave.wave * 0.7);
    const n2 = Math.sin((x + z) * 0.45 + wSeedBase * 0.01);
    const hash = Math.abs(Math.sin(idx * 12.9898 + wSeedBase) * 43758.5453) % 1;

    if (hash > wave.driftDensity && n1 < 0.15) {
      depths[idx] = 0;
      kinds[idx] = SnowKind.NONE;
      continue;
    }

    const driftVal = n1 * 0.5 + n2 * 0.3 + hash * 0.4;
    if (driftVal > 0.65 - wave.deepBankChance * 0.6) {
      depths[idx] = 0.85 + hash * 0.25;
      kinds[idx] = SnowKind.DEEP;
    } else if (hash < wave.iceChance) {
      depths[idx] = 0.45;
      kinds[idx] = SnowKind.ICE;
    } else {
      depths[idx] = 0.42 + hash * 0.22;
      kinds[idx] = SnowKind.LIGHT;
    }
    totalSnowCells++;
  }

  return totalSnowCells;
}
