import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { TRUCK_THEMES, TruckThemeDef, UpgradeId, UpgradeLevels } from '../types/game';
import { FairyLightZone } from './villageLayout';

export interface SnowplowRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bladeGroup: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  spreaderGroup: THREE.Group;
  spreaderSpinner: THREE.Mesh;
  beaconCore: THREE.Mesh;
  beaconLight: THREE.PointLight;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  paintMat: THREE.MeshStandardMaterial;
  creamTrimMat: THREE.MeshStandardMaterial;
  bladeMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  exhaustTip: THREE.Object3D;
  wheelMeshes: THREE.Group[];
  frontLeftPivot: THREE.Group;
  frontRightPivot: THREE.Group;
  applyUpgrades: (upgrades: UpgradeLevels) => void;
  applyTheme: (theme: TruckThemeDef) => void;
  setLavaFrenzy: (active: boolean, pulse: number) => void;
}

const SHARED_GEO_CACHE = new Map<string, THREE.BufferGeometry>();

function sharedGeo<T extends THREE.BufferGeometry>(key: string, create: () => T): T {
  const existing = SHARED_GEO_CACHE.get(key) as T | undefined;
  if (existing) return existing;
  const geo = create();
  geo.userData.shared = true;
  SHARED_GEO_CACHE.set(key, geo);
  return geo;
}

function addContactShadow(
  parent: THREE.Object3D,
  tex: THREE.Texture,
  w: number,
  d: number,
  opacity = 0.48,
): THREE.Mesh {
  const geo = sharedGeo('unit-shadow-plane', () => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(w, 1, d);
  mesh.position.y = 0.025;
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}

export function createSnowplowTruck(textures: ProceduralTextureSet): SnowplowRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  addContactShadow(root, textures.contactShadowMap, 3.3, 4.7, 0.52);

  // Materials with clear roughness/metalness contrast
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x242a35,
    roughness: 0.72,
    metalness: 0.35,
  });
  const paintMat = new THREE.MeshStandardMaterial({
    color: TRUCK_THEMES[0].bodyHex, // Classic Orange starter paint
    roughness: 0.26,
    metalness: 0.22,
  });
  const creamTrimMat = new THREE.MeshStandardMaterial({
    color: TRUCK_THEMES[0].trimHex,
    roughness: 0.42,
    metalness: 0.08,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x99c2e8,
    roughness: 0.08,
    metalness: 0.25,
    envMapIntensity: 1.4,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb8c4d4,
    roughness: 0.22,
    metalness: 0.85,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    map: textures.hazardStripeMap,
    roughness: 0.32,
    metalness: 0.55,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1d2129,
    roughness: 0.88,
    metalness: 0.05,
  });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffb32c,
    emissive: 0xff9214,
    emissiveIntensity: 1.6,
    roughness: 0.18,
    metalness: 0.1,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff6d6,
    emissive: 0xffe49c,
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xd93838,
    emissive: 0xff2b2b,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });

  // 1. Chassis frame rail (sits above wheel axles)
  const chassisGeo = new THREE.BoxGeometry(1.42, 0.24, 3.05);
  const chassis = new THREE.Mesh(chassisGeo, chassisMat);
  chassis.position.set(0, 0.44, -0.05);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // 2. Beveled Cozy Cab Profile (ExtrudeGeometry side silhouette extruded along X)
  const cabShape = new THREE.Shape();
  cabShape.moveTo(-0.35, 0);
  cabShape.lineTo(1.25, 0);
  cabShape.lineTo(1.25, 0.55);
  cabShape.lineTo(0.88, 0.62);
  cabShape.lineTo(0.62, 1.24);
  cabShape.lineTo(-0.32, 1.24);
  cabShape.closePath();

  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 1.44,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  cabGeo.center();
  // Rotate so shape X maps to +Z (forward) and shape Y maps to +Y
  cabGeo.rotateY(-Math.PI / 2);

  const cabMesh = new THREE.Mesh(cabGeo, paintMat);
  cabMesh.position.set(0, 1.15, 0.42);
  cabMesh.castShadow = true;
  cabMesh.receiveShadow = true;
  bodyGroup.add(cabMesh);

  // Cream roof cap
  const roofGeo = new THREE.BoxGeometry(1.36, 0.1, 1.06);
  const roofMesh = new THREE.Mesh(roofGeo, creamTrimMat);
  roofMesh.position.set(0, 1.82, 0.12);
  roofMesh.castShadow = true;
  bodyGroup.add(roofMesh);

  // Windshield + Side Windows
  const windshieldGeo = new THREE.BoxGeometry(1.28, 0.46, 0.08);
  const windshield = new THREE.Mesh(windshieldGeo, glassMat);
  windshield.position.set(0, 1.42, 0.81);
  windshield.rotation.x = -0.34;
  bodyGroup.add(windshield);

  const sideWinGeo = new THREE.BoxGeometry(1.62, 0.42, 0.62);
  const sideWin = new THREE.Mesh(sideWinGeo, glassMat);
  sideWin.position.set(0, 1.42, 0.25);
  bodyGroup.add(sideWin);

  // Front chrome grille & dual headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.3, 0.08), steelMat);
  grille.position.set(0, 0.78, 1.29);
  bodyGroup.add(grille);

  for (const sx of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), steelMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx * 0.54, 0.82, 1.28);
    bodyGroup.add(bezel);

    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.09, 14), headlightMat);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(sx * 0.54, 0.82, 1.29);
    bodyGroup.add(bulb);
  }

  // 3. Rear Flatbed Cargo Deck
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.18, 1.38), chassisMat);
  bedFloor.position.set(0, 0.62, -0.92);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  bodyGroup.add(bedFloor);

  const bedWalls = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.34, 1.38), paintMat);
  bedWalls.position.set(0, 0.84, -0.92);
  bedWalls.castShadow = true;
  bedWalls.receiveShadow = true;
  bodyGroup.add(bedWalls);

  // Rear red brake taillights
  for (const sx of [-0.62, 0.62]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), taillightMat);
    tail.position.set(sx, 0.78, -1.62);
    bodyGroup.add(tail);
  }

  // 4. Curved Exhaust Pipe (TubeGeometry)
  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, 0.62, -0.22),
    new THREE.Vector3(-0.82, 1.2, -0.28),
    new THREE.Vector3(-0.82, 1.75, -0.34),
    new THREE.Vector3(-0.86, 1.92, -0.44),
  ]);
  const exhaustGeo = new THREE.TubeGeometry(exhaustCurve, 16, 0.055, 10, false);
  const exhaustMesh = new THREE.Mesh(exhaustGeo, steelMat);
  exhaustMesh.castShadow = true;
  bodyGroup.add(exhaustMesh);

  const exhaustTip = new THREE.Object3D();
  exhaustTip.position.set(-0.86, 1.95, -0.45);
  bodyGroup.add(exhaustTip);

  // 5. Roof Amber Beacon Assembly
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 16), chassisMat);
  beaconBase.position.set(0, 1.91, 0.18);
  bodyGroup.add(beaconBase);

  const beaconCore = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.18, 16), amberGlowMat);
  beaconCore.position.set(0, 2.02, 0.18);
  bodyGroup.add(beaconCore);

  const beaconLight = new THREE.PointLight(0xffa938, 1.8, 9, 1.8);
  beaconLight.position.set(0, 2.25, 0.18);
  bodyGroup.add(beaconLight);

  // 6. Heated Salt Spreader Hopper (scales/activates visually with SALT_SPREADER upgrade)
  const spreaderGroup = new THREE.Group();
  spreaderGroup.position.set(0, 1.0, -0.98);
  bodyGroup.add(spreaderGroup);

  const hopperPoints = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.28, 0.05),
    new THREE.Vector2(0.55, 0.45),
    new THREE.Vector2(0.55, 0.56),
    new THREE.Vector2(0.01, 0.56),
  ];
  const hopperGeo = new THREE.LatheGeometry(hopperPoints, 12);
  const hopperMesh = new THREE.Mesh(hopperGeo, amberGlowMat);
  hopperMesh.castShadow = true;
  spreaderGroup.add(hopperMesh);

  const spreaderSpinner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 0.06, 8),
    steelMat,
  );
  spreaderSpinner.position.set(0, -0.24, -0.68);
  spreaderGroup.add(spreaderSpinner);

  // 7. Curved Snowplow Blade + Hydraulic Arms + Expandable Wings
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.44, 1.72);
  bodyGroup.add(bladeGroup);

  // Hydraulic lift arms
  for (const sx of [-0.42, 0.42]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.65, 10), steelMat);
    strut.rotation.x = Math.PI / 2;
    strut.position.set(sx, 0.04, -0.28);
    bladeGroup.add(strut);
  }

  // Curved C-shaped main blade via ExtrudeGeometry
  const bladeCurve = new THREE.Shape();
  bladeCurve.moveTo(0, -0.34);
  bladeCurve.quadraticCurveTo(0.26, -0.02, 0.04, 0.36);
  bladeCurve.lineTo(-0.08, 0.36);
  bladeCurve.quadraticCurveTo(0.14, -0.02, -0.1, -0.34);
  bladeCurve.closePath();

  const mainBladeGeo = new THREE.ExtrudeGeometry(bladeCurve, {
    depth: 2.15,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  mainBladeGeo.center();
  mainBladeGeo.rotateY(Math.PI / 2);

  const mainBlade = new THREE.Mesh(mainBladeGeo, bladeMat);
  mainBlade.castShadow = true;
  mainBlade.receiveShadow = true;
  bladeGroup.add(mainBlade);

  // Polished steel bottom scraper edge
  const scraperEdge = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.09, 0.14), steelMat);
  scraperEdge.position.set(0, -0.33, 0.02);
  bladeGroup.add(scraperEdge);

  // Expandable side wings (angled forward slightly to funnel snow)
  const wingGeo = new THREE.BoxGeometry(0.55, 0.62, 0.1);
  const leftWing = new THREE.Mesh(wingGeo, bladeMat);
  leftWing.position.set(-1.12, 0.02, 0.14);
  leftWing.rotation.y = 0.38;
  leftWing.castShadow = true;
  bladeGroup.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, bladeMat);
  rightWing.position.set(1.12, 0.02, 0.14);
  rightWing.rotation.y = -0.38;
  rightWing.castShadow = true;
  bladeGroup.add(rightWing);

  // 8. Four Winter-Tread Wheels
  const wheelMeshes: THREE.Group[] = [];
  const createWheel = (): THREE.Group => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 20), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 14), steelMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);

    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.1), paintMat);
    wg.add(lug);
    return wg;
  };

  const frontLeftPivot = new THREE.Group();
  frontLeftPivot.position.set(-0.84, 0.42, 0.85);
  bodyGroup.add(frontLeftPivot);
  const flw = createWheel();
  frontLeftPivot.add(flw);
  wheelMeshes.push(flw);

  const frontRightPivot = new THREE.Group();
  frontRightPivot.position.set(0.84, 0.42, 0.85);
  bodyGroup.add(frontRightPivot);
  const frw = createWheel();
  frontRightPivot.add(frw);
  wheelMeshes.push(frw);

  const rearLeft = createWheel();
  rearLeft.position.set(-0.84, 0.42, -0.96);
  bodyGroup.add(rearLeft);
  wheelMeshes.push(rearLeft);

  const rearRight = createWheel();
  rearRight.position.set(0.84, 0.42, -0.96);
  bodyGroup.add(rearRight);
  wheelMeshes.push(rearRight);

  const applyUpgrades = (upgrades: UpgradeLevels) => {
    const bladeLvl = upgrades[UpgradeId.BLADE_WIDTH];
    const saltLvl = upgrades[UpgradeId.SALT_SPREADER];

    // Visibly widen the plow blade & wings
    const wingScale = 0.45 + (bladeLvl - 1) * 0.35;
    leftWing.scale.set(wingScale, 1, 1);
    rightWing.scale.set(wingScale, 1, 1);
    const wingOffset = 1.06 + wingScale * 0.25;
    leftWing.position.x = -wingOffset;
    rightWing.position.x = wingOffset;

    // Salt spreader visible from level 2+, or compact at level 1
    spreaderGroup.visible = saltLvl >= 1;
    const spScale = 0.48 + (saltLvl - 1) * 0.14;
    spreaderGroup.scale.setScalar(spScale);
  };

  const applyTheme = (theme: TruckThemeDef) => {
    paintMat.color.setHex(theme.bodyHex);
    creamTrimMat.color.setHex(theme.trimHex);
    if (theme.metallic) {
      paintMat.metalness = 0.82;
      paintMat.roughness = 0.18;
    } else {
      paintMat.metalness = 0.22;
      paintMat.roughness = 0.26;
    }
  };

  const setLavaFrenzy = (active: boolean, pulse: number) => {
    if (active) {
      bladeMat.emissive.setHex(0xff5a12);
      bladeMat.emissiveIntensity = 1.05 + pulse * 0.65;
      bladeMat.color.setHex(0xffc99e);
    } else {
      bladeMat.emissive.setHex(0x000000);
      bladeMat.emissiveIntensity = 0;
      bladeMat.color.setHex(0xffffff);
    }
  };

  return {
    root,
    bodyGroup,
    bladeGroup,
    leftWing,
    rightWing,
    spreaderGroup,
    spreaderSpinner,
    beaconCore,
    beaconLight,
    headlightMat,
    taillightMat,
    paintMat,
    creamTrimMat,
    bladeMat,
    steelMat,
    exhaustTip,
    wheelMeshes,
    frontLeftPivot,
    frontRightPivot,
    applyUpgrades,
    applyTheme,
    setLavaFrenzy,
  };
}

export function createCottage(variant: number, textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 6.2, 5.8, 0.45);

  const roofColors = [0x8b3a2e, 0x2f536e, 0x456045];
  const roofAccent = roofColors[variant % roofColors.length];

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x677285,
    roughness: 0.88,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.timberWallMap,
    roughness: 0.78,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofAccent,
    roughness: 0.65,
    metalness: 0.08,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.58,
    metalness: 0.02,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    roughness: 0.8,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd782,
    emissive: 0xff9f2e,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // 1. Stone foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.45, 4.0), stoneMat);
  plinth.position.y = 0.225;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main timber-framed cabin body
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 3.6), wallMat);
  body.position.y = 1.55;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Steep Pitched Roof (ExtrudeGeometry triangle + snow blanket layer)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.55, 0);
  roofShape.lineTo(0, 1.85);
  roofShape.lineTo(2.55, 0);
  roofShape.lineTo(2.25, -0.15);
  roofShape.lineTo(0, 1.55);
  roofShape.lineTo(-2.25, -0.15);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 4.3,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(0, 3.35, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Thick Snow Cap on top of pitched roof
  const snowCapShape = new THREE.Shape();
  snowCapShape.moveTo(-2.45, 0.08);
  snowCapShape.lineTo(0, 1.9);
  snowCapShape.lineTo(2.45, 0.08);
  snowCapShape.lineTo(2.35, 0.24);
  snowCapShape.lineTo(0, 2.08);
  snowCapShape.lineTo(-2.35, 0.24);
  snowCapShape.closePath();

  const snowCapGeo = new THREE.ExtrudeGeometry(snowCapShape, {
    depth: 4.34,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  snowCapGeo.center();
  const snowCap = new THREE.Mesh(snowCapGeo, snowCapMat);
  snowCap.position.set(0, 3.46, 0);
  snowCap.castShadow = true;
  snowCap.receiveShadow = true;
  group.add(snowCap);

  // 4. Stone Chimney + Snowy Rim
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.8, 0.66), stoneMat);
  chimney.position.set(1.2, 3.9, -0.8);
  chimney.castShadow = true;
  group.add(chimney);

  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.18, 0.82), snowCapMat);
  chimneyCap.position.set(1.2, 4.82, -0.8);
  group.add(chimneyCap);

  // 5. Front Wooden Door + Porch Overhang + Glowing Windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.45, 0.14), woodMat);
  door.position.set(0, 1.15, 1.82);
  group.add(door);

  const porch = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.9), stoneMat);
  porch.position.set(0, 0.09, 2.22);
  porch.receiveShadow = true;
  group.add(porch);

  // Glowing front & side windows
  for (const sx of [-1.25, 1.25]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.12), windowGlowMat);
    win.position.set(sx, 1.65, 1.81);
    group.add(win);
  }
  for (const sx of [-2.12, 2.12]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 1.1), windowGlowMat);
    sideWin.position.set(sx, 1.65, 0);
    group.add(sideWin);
  }

  group.userData.glowMat = windowGlowMat;
  return group;
}

export function createGarageWorkshop(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 6.8, 5.4, 0.5);

  const brickMat = new THREE.MeshStandardMaterial({ color: 0x7a4236, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x354759, roughness: 0.55, metalness: 0.15 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.55 });
  const amberSignMat = new THREE.MeshStandardMaterial({
    color: 0xffcf5c,
    emissive: 0xffa724,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.45, metalness: 0.4 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.3, 4.0), brickMat);
  base.position.y = 0.15;
  base.receiveShadow = true;
  group.add(base);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.4, 3.6), brickMat);
  walls.position.y = 1.5;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.34, 4.2), roofMat);
  roof.position.y = 2.85;
  roof.castShadow = true;
  group.add(roof);

  const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.22, 4.1), snowMat);
  roofSnow.position.y = 3.1;
  roofSnow.receiveShadow = true;
  group.add(roofSnow);

  // Garage Bay Shutter
  const shutter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.85, 0.16), doorMat);
  shutter.position.set(0, 1.2, 1.8);
  group.add(shutter);

  // Illuminated "GARAGE" Sign bar above bay
  const signBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 0.18), amberSignMat);
  signBar.position.set(0, 2.42, 1.86);
  group.add(signBar);

  return group;
}

export function createVillageMonument(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 4.4, 4.4, 0.46);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x738196, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.56 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x26543d, roughness: 0.72 });
  const ornamentMat = new THREE.MeshStandardMaterial({
    color: 0xffc857,
    emissive: 0xff9f1c,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.6,
  });

  // Octagonal stone planter ring
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.55, 8), stoneMat);
  ring.position.y = 0.275;
  ring.castShadow = true;
  ring.receiveShadow = true;
  group.add(ring);

  const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.6, 0.28, 8), snowMat);
  mound.position.y = 0.58;
  group.add(mound);

  // Grand centerpiece village pine with warm festival star
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.3, 1.0, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.9 }),
  );
  trunk.position.y = 1.0;
  group.add(trunk);

  const tiers = [
    { r: 1.35, h: 1.5, y: 1.85 },
    { r: 1.05, h: 1.3, y: 2.75 },
    { r: 0.72, h: 1.1, y: 3.55 },
  ];
  tiers.forEach((t) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), pineMat);
    cone.position.y = t.y;
    cone.castShadow = true;
    group.add(cone);

    const snowCone = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.78, t.h * 0.45, 8), snowMat);
    snowCone.position.y = t.y + t.h * 0.28;
    group.add(snowCone);
  });

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), ornamentMat);
  star.position.y = 4.35;
  group.add(star);

  return group;
}

export function createSnowman(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 1.5, 1.5, 0.38);

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.62 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1b202b, roughness: 0.85 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd94b34, roughness: 0.82 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });

  const b1 = new THREE.Mesh(
    sharedGeo('snowman-b1', () => new THREE.SphereGeometry(0.48, 14, 10)),
    snowMat,
  );
  b1.position.y = 0.44;
  b1.castShadow = true;
  group.add(b1);

  const b2 = new THREE.Mesh(
    sharedGeo('snowman-b2', () => new THREE.SphereGeometry(0.35, 12, 10)),
    snowMat,
  );
  b2.position.y = 1.08;
  b2.castShadow = true;
  group.add(b2);

  const head = new THREE.Mesh(
    sharedGeo('snowman-head', () => new THREE.SphereGeometry(0.24, 12, 10)),
    snowMat,
  );
  head.position.y = 1.56;
  head.castShadow = true;
  group.add(head);

  const scarf = new THREE.Mesh(
    sharedGeo('snowman-scarf', () => new THREE.TorusGeometry(0.22, 0.065, 8, 14)),
    scarfMat,
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.36;
  group.add(scarf);

  const nose = new THREE.Mesh(
    sharedGeo('snowman-nose', () => new THREE.ConeGeometry(0.05, 0.26, 8)),
    carrotMat,
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.56, 0.28);
  group.add(nose);

  const brim = new THREE.Mesh(
    sharedGeo('snowman-brim', () => new THREE.CylinderGeometry(0.26, 0.26, 0.05, 12)),
    coalMat,
  );
  brim.position.y = 1.76;
  group.add(brim);

  const crown = new THREE.Mesh(
    sharedGeo('snowman-crown', () => new THREE.CylinderGeometry(0.16, 0.17, 0.26, 12)),
    coalMat,
  );
  crown.position.y = 1.9;
  group.add(crown);

  return group;
}

export function createStreetLamp(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 1.1, 1.1, 0.35);

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262d3a,
    roughness: 0.42,
    metalness: 0.72,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffaa33,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(
    sharedGeo('lamp-base', () => new THREE.CylinderGeometry(0.12, 0.2, 0.38, 10)),
    ironMat,
  );
  base.position.y = 0.19;
  base.castShadow = true;
  group.add(base);

  const post = new THREE.Mesh(
    sharedGeo('lamp-post', () => new THREE.CylinderGeometry(0.06, 0.08, 2.3, 10)),
    ironMat,
  );
  post.position.y = 1.5;
  post.castShadow = true;
  group.add(post);

  const lantern = new THREE.Mesh(
    sharedGeo('lamp-lantern', () => new THREE.CylinderGeometry(0.22, 0.15, 0.34, 6)),
    glassMat,
  );
  lantern.position.y = 2.78;
  group.add(lantern);

  const cap = new THREE.Mesh(
    sharedGeo('lamp-cap', () => new THREE.ConeGeometry(0.26, 0.2, 6)),
    ironMat,
  );
  cap.position.y = 3.04;
  group.add(cap);

  group.userData.glowMat = glassMat;
  return group;
}

export function createPineForestInstanced(
  trees: Array<{ x: number; z: number; scale: number }>,
): THREE.Group {
  const forestGroup = new THREE.Group();
  const count = trees.length;

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.1, 7);
  trunkGeo.translate(0, 0.55, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.9 });

  const tier1Geo = new THREE.ConeGeometry(1.18, 1.65, 7);
  tier1Geo.translate(0, 1.65, 0);

  const tier2Geo = new THREE.ConeGeometry(0.92, 1.45, 7);
  tier2Geo.translate(0, 2.65, 0);

  const snowTopGeo = new THREE.ConeGeometry(0.68, 1.15, 7);
  snowTopGeo.translate(0, 3.45, 0);

  const swayUniform = { value: 0 };
  const applySwayShader = (mat: THREE.MeshStandardMaterial) => {
    mat.customProgramCacheKey = () => 'pine-wind-sway-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSwayTime = swayUniform;
      shader.vertexShader = `uniform float uSwayTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayH = max(0.0, transformed.y - 0.85);
        float instPhase = 0.0;
        #ifdef USE_INSTANCING
          instPhase = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.29;
        #endif
        transformed.x += sin(uSwayTime * 1.45 + instPhase + transformed.y * 0.42) * swayH * 0.045;
        transformed.z += cos(uSwayTime * 1.15 + instPhase * 0.85) * swayH * 0.03;`,
      );
    };
  };

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
  });
  const snowTipMat = new THREE.MeshStandardMaterial({
    color: 0xf1f6ff,
    roughness: 0.58,
  });
  applySwayShader(foliageMat);
  applySwayShader(snowTipMat);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tier1Inst = new THREE.InstancedMesh(tier1Geo, foliageMat, count);
  const tier2Inst = new THREE.InstancedMesh(tier2Geo, foliageMat, count);
  const snowInst = new THREE.InstancedMesh(snowTopGeo, snowTipMat, count);

  trunkInst.castShadow = false;
  tier1Inst.castShadow = true;
  tier2Inst.castShadow = true;
  snowInst.castShadow = false;
  tier1Inst.receiveShadow = false;
  tier2Inst.receiveShadow = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const t = trees[i];
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, (i * 1.618) % (Math.PI * 2), 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(i, dummy.matrix);
    tier1Inst.setMatrixAt(i, dummy.matrix);
    tier2Inst.setMatrixAt(i, dummy.matrix);
    snowInst.setMatrixAt(i, dummy.matrix);

    // Subtle spruce tint variation
    const hue = 0.38 + ((i * 37) % 10) * 0.004;
    const sat = 0.36 + ((i * 19) % 10) * 0.014;
    const light = 0.22 + ((i * 23) % 10) * 0.012;
    color.setHSL(hue, sat, light);
    tier1Inst.setColorAt(i, color);
    color.offsetHSL(0, 0, 0.03);
    tier2Inst.setColorAt(i, color);
  }

  trunkInst.instanceMatrix.needsUpdate = true;
  tier1Inst.instanceMatrix.needsUpdate = true;
  tier2Inst.instanceMatrix.needsUpdate = true;
  snowInst.instanceMatrix.needsUpdate = true;
  if (tier1Inst.instanceColor) tier1Inst.instanceColor.needsUpdate = true;
  if (tier2Inst.instanceColor) tier2Inst.instanceColor.needsUpdate = true;

  trunkInst.computeBoundingSphere();
  tier1Inst.computeBoundingSphere();
  tier2Inst.computeBoundingSphere();
  snowInst.computeBoundingSphere();

  forestGroup.add(trunkInst, tier1Inst, tier2Inst, snowInst);
  forestGroup.userData.updateSway = (elapsed: number) => {
    swayUniform.value = elapsed;
  };
  return forestGroup;
}

export function createFencesInstanced(
  fences: Array<{ x: number; z: number; rotationY: number }>,
): THREE.Group {
  const group = new THREE.Group();
  const count = fences.length;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.88 });

  const railGeo = new THREE.BoxGeometry(3.8, 0.14, 0.12);
  railGeo.translate(0, 0.62, 0);
  const postGeo = new THREE.BoxGeometry(0.18, 0.9, 0.18);
  postGeo.translate(-1.8, 0.45, 0);

  const rails = new THREE.InstancedMesh(railGeo, woodMat, count);
  const posts = new THREE.InstancedMesh(postGeo, woodMat, count);
  rails.castShadow = true;
  posts.castShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const f = fences[i];
    dummy.position.set(f.x, 0, f.z);
    dummy.rotation.set(0, f.rotationY, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    rails.setMatrixAt(i, dummy.matrix);
    posts.setMatrixAt(i, dummy.matrix);
  }

  rails.instanceMatrix.needsUpdate = true;
  posts.instanceMatrix.needsUpdate = true;
  rails.computeBoundingSphere();
  posts.computeBoundingSphere();

  group.add(rails, posts);
  return group;
}

export function createKnockableProp(
  kind: 'miniSnowman' | 'snowCone' | 'snowCrate',
  textures: ProceduralTextureSet,
): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 1.0, 1.0, 0.34);

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.62 });

  if (kind === 'miniSnowman') {
    const b1 = new THREE.Mesh(
      sharedGeo('k-ms-b1', () => new THREE.SphereGeometry(0.28, 10, 8)),
      snowMat,
    );
    b1.position.y = 0.26;
    b1.castShadow = true;
    group.add(b1);

    const head = new THREE.Mesh(
      sharedGeo('k-ms-head', () => new THREE.SphereGeometry(0.19, 10, 8)),
      snowMat,
    );
    head.position.y = 0.64;
    head.castShadow = true;
    group.add(head);

    const scarf = new THREE.Mesh(
      sharedGeo('k-ms-scarf', () => new THREE.TorusGeometry(0.16, 0.04, 6, 12)),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.78 }),
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.48;
    group.add(scarf);

    const nose = new THREE.Mesh(
      sharedGeo('k-ms-nose', () => new THREE.ConeGeometry(0.035, 0.16, 6)),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 }),
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.64, 0.2);
    group.add(nose);
  } else if (kind === 'snowCone') {
    const base = new THREE.Mesh(
      sharedGeo('k-cone-base', () => new THREE.BoxGeometry(0.46, 0.08, 0.46)),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 }),
    );
    base.position.y = 0.04;
    base.castShadow = true;
    group.add(base);

    const cone = new THREE.Mesh(
      sharedGeo('k-cone-body', () => new THREE.ConeGeometry(0.18, 0.52, 10)),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }),
    );
    cone.position.y = 0.34;
    cone.castShadow = true;
    group.add(cone);

    const cap = new THREE.Mesh(
      sharedGeo('k-cone-cap', () => new THREE.ConeGeometry(0.11, 0.18, 10)),
      snowMat,
    );
    cap.position.y = 0.54;
    group.add(cap);
  } else {
    const crate = new THREE.Mesh(
      sharedGeo('k-crate-box', () => new THREE.BoxGeometry(0.56, 0.48, 0.56)),
      new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.85 }),
    );
    crate.position.y = 0.24;
    crate.castShadow = true;
    group.add(crate);

    const topSnow = new THREE.Mesh(
      sharedGeo('k-crate-snow', () => new THREE.BoxGeometry(0.6, 0.12, 0.6)),
      snowMat,
    );
    topSnow.position.y = 0.52;
    group.add(topSnow);
  }

  return group;
}

export function createBuriedPickupMesh(kind: 'gem' | 'boost'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'gem') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xff9f1c,
      emissiveIntensity: 1.5,
      roughness: 0.16,
      metalness: 0.78,
    });
    const core = new THREE.Mesh(
      sharedGeo('pk-gem-core', () => new THREE.OctahedronGeometry(0.38, 0)),
      mat,
    );
    core.castShadow = true;
    g.add(core);

    const halo = new THREE.Mesh(
      sharedGeo('pk-gem-halo', () => new THREE.TorusGeometry(0.52, 0.045, 8, 18)),
      new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.72 }),
    );
    halo.rotation.x = Math.PI / 2;
    g.add(halo);
  } else {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.65,
    });
    const cyl = new THREE.Mesh(
      sharedGeo('pk-boost-cyl', () => new THREE.CylinderGeometry(0.24, 0.24, 0.56, 12)),
      mat,
    );
    cyl.castShadow = true;
    g.add(cyl);

    const cap = new THREE.Mesh(
      sharedGeo('pk-boost-cap', () => new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12)),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.8 }),
    );
    cap.position.y = 0.31;
    g.add(cap);

    const halo = new THREE.Mesh(
      sharedGeo('pk-boost-halo', () => new THREE.TorusGeometry(0.48, 0.045, 8, 18)),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 }),
    );
    halo.rotation.x = Math.PI / 2;
    g.add(halo);
  }
  return g;
}

export function createGoldenDriftMesh(): THREE.Group {
  const group = new THREE.Group();

  const goldSnowMat = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffa812,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.35,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xfff3b0,
    emissive: 0xffb703,
    emissiveIntensity: 1.8,
    roughness: 0.14,
    metalness: 0.8,
  });

  // Sculpted golden mega snowdrift mound base
  const moundGeo = sharedGeo('gd-mound', () => {
    const g = new THREE.DodecahedronGeometry(1.05, 1);
    g.scale(1.25, 0.62, 1.25);
    return g;
  });
  const mound = new THREE.Mesh(moundGeo, goldSnowMat);
  mound.position.y = 0.34;
  mound.castShadow = true;
  mound.receiveShadow = true;
  group.add(mound);

  // Shimmering star crystal spire emerging from the drift
  const spire = new THREE.Mesh(
    sharedGeo('gd-spire', () => new THREE.OctahedronGeometry(0.48, 0)),
    crystalMat,
  );
  spire.position.y = 1.15;
  spire.castShadow = true;
  group.add(spire);

  // Floating golden sparkle ring
  const ring = new THREE.Mesh(
    sharedGeo('gd-ring', () => new THREE.TorusGeometry(0.88, 0.055, 8, 24)),
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.78 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.78;
  group.add(ring);

  group.userData.spire = spire;
  group.userData.ring = ring;
  return group;
}

export function createMysteryCrateMesh(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 1.55, 1.55, 0.42);

  // Translucent frosted ice shell (opacity without extra transmission render pass)
  const iceShellMat = new THREE.MeshPhysicalMaterial({
    color: 0x99e2ff,
    emissive: 0x1e6ea8,
    emissiveIntensity: 0.35,
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xe6f7ff,
    roughness: 0.28,
    metalness: 0.35,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffe066,
    emissive: 0xffa619,
    emissiveIntensity: 1.85,
    roughness: 0.14,
    metalness: 0.75,
  });

  // Glowing inner Mystery Crystal Core
  const core = new THREE.Mesh(
    sharedGeo('mc-core', () => new THREE.OctahedronGeometry(0.36, 0)),
    coreMat,
  );
  core.position.y = 0.68;
  group.add(core);

  // Ice Cube outer shell
  const cube = new THREE.Mesh(
    sharedGeo('mc-cube', () => new THREE.BoxGeometry(1.12, 1.12, 1.12)),
    iceShellMat,
  );
  cube.position.y = 0.62;
  cube.renderOrder = 2;
  group.add(cube);

  // Corner ice brace ribs for crisp silhouette
  const ribGeo = sharedGeo('mc-rib', () => new THREE.BoxGeometry(1.18, 0.1, 0.1));
  for (const sy of [0.1, 1.14]) {
    for (const sz of [-0.54, 0.54]) {
      const rib = new THREE.Mesh(ribGeo, frameMat);
      rib.position.set(0, sy, sz);
      group.add(rib);
    }
  }

  // Orbiting cyan halo ring
  const ring = new THREE.Mesh(
    sharedGeo('mc-ring', () => new THREE.TorusGeometry(0.84, 0.04, 8, 22)),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.78 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.62;
  group.add(ring);

  group.userData.core = core;
  group.userData.ring = ring;
  return group;
}

export function createFairyLightStrand(zone: FairyLightZone): THREE.Group {
  const group = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({ color: 0x4b3423, roughness: 0.88 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.45, metalness: 0.65 });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.6 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffebb8,
    emissive: 0xffb347,
    emissiveIntensity: 0.08,
    roughness: 0.2,
  });

  const postHeight = 1.9;
  for (const p of zone.posts) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, postHeight, 8), postMat);
    post.position.set(p.x, postHeight * 0.5, p.z);
    post.castShadow = true;
    group.add(post);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), capMat);
    finial.position.set(p.x, postHeight + 0.04, p.z);
    group.add(finial);
  }

  // Draped catenary string + warm fairy bulbs between consecutive posts
  const bulbs: THREE.Mesh[] = [];
  for (let i = 0; i < zone.posts.length - 1; i++) {
    const a = zone.posts[i];
    const b = zone.posts[i + 1];
    const midX = (a.x + b.x) * 0.5;
    const midZ = (a.z + b.z) * 0.5;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(a.x, postHeight - 0.08, a.z),
      new THREE.Vector3(midX, postHeight - 0.42, midZ),
      new THREE.Vector3(b.x, postHeight - 0.08, b.z),
    ]);
    const wireGeo = new THREE.TubeGeometry(curve, 14, 0.018, 6, false);
    group.add(new THREE.Mesh(wireGeo, wireMat));

    const bulbSteps = 5;
    for (let s = 1; s <= bulbSteps; s++) {
      const t = s / (bulbSteps + 1);
      const pt = curve.getPoint(t);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), bulbMat);
      bulb.position.copy(pt);
      bulb.position.y -= 0.06;
      group.add(bulb);
      bulbs.push(bulb);
    }
  }

  group.userData.bulbMat = bulbMat;
  group.userData.bulbs = bulbs;
  return group;
}

export function createWinterDog(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 0.95, 1.15, 0.36);

  const furMat = new THREE.MeshStandardMaterial({ color: 0xf5dcb4, roughness: 0.82 });
  const earMat = new THREE.MeshStandardMaterial({ color: 0xd49a5a, roughness: 0.85 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd94336, roughness: 0.75 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.55 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.62), furMat);
  torso.position.set(0, 0.34, 0);
  torso.castShadow = true;
  group.add(torso);

  // Chest fluff
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), furMat);
  chest.position.set(0, 0.38, 0.24);
  group.add(chest);

  // Red winter scarf
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 8, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 0.48, 0.25);
  group.add(scarf);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.6, 0.3);
  group.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), furMat);
  head.castShadow = true;
  headGroup.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.16), furMat);
  snout.position.set(0, -0.04, 0.16);
  headGroup.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), darkMat);
  nose.position.set(0, -0.01, 0.25);
  headGroup.add(nose);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.1), earMat);
    ear.position.set(sx * 0.17, -0.02, -0.02);
    ear.rotation.z = sx * 0.22;
    headGroup.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), darkMat);
    eye.position.set(sx * 0.08, 0.04, 0.16);
    headGroup.add(eye);
  }

  // Wagging tail pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.44, -0.3);
  group.add(tailPivot);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.28, 8), earMat);
  tail.position.set(0, 0.12, -0.08);
  tail.rotation.x = -0.6;
  tailPivot.add(tail);

  // 4 animated leg pivots
  const legs: THREE.Mesh[] = [];
  const legCoords: Array<[number, number]> = [
    [-0.12, 0.2],
    [0.12, 0.2],
    [-0.12, -0.2],
    [0.12, -0.2],
  ];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.24, 8), furMat);
    leg.position.set(lx, 0.12, lz);
    leg.castShadow = true;
    group.add(leg);
    legs.push(leg);
  }

  group.userData.tailPivot = tailPivot;
  group.userData.headGroup = headGroup;
  group.userData.legs = legs;
  return group;
}

export function createSnowBird(variant: number, textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 0.45, 0.45, 0.28);

  const bodyColors = [0xd94b34, 0x3b82f6, 0x64748b];
  const featherMat = new THREE.MeshStandardMaterial({
    color: bodyColors[variant % bodyColors.length],
    roughness: 0.72,
  });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), featherMat);
  body.scale.set(0.95, 0.9, 1.25);
  body.position.y = 0.16;
  body.castShadow = true;
  bodyGroup.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bellyMat);
  belly.position.set(0, 0.14, 0.05);
  bodyGroup.add(belly);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), featherMat);
  head.position.set(0, 0.27, 0.09);
  head.castShadow = true;
  bodyGroup.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.26, 0.2);
  bodyGroup.add(beak);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.16), featherMat);
  tail.position.set(0, 0.19, -0.18);
  tail.rotation.x = 0.35;
  bodyGroup.add(tail);

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.16), featherMat);
  leftWing.position.set(-0.13, 0.18, 0);
  bodyGroup.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.16), featherMat);
  rightWing.position.set(0.13, 0.18, 0);
  bodyGroup.add(rightWing);

  group.userData.bodyGroup = bodyGroup;
  group.userData.leftWing = leftWing;
  group.userData.rightWing = rightWing;
  return group;
}

export function createWoodenBridge(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.timberWallMap,
    color: 0x9b6b45,
    roughness: 0.84,
    metalness: 0.04,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x623d23,
    roughness: 0.86,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.58,
  });

  // Main drivable bridge deck (sits cleanly flush over pond/road edge at y = 0.04)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.14, 11.2), timberMat);
  deck.position.y = 0.04;
  deck.receiveShadow = true;
  group.add(deck);

  // Individual cross plank ribs for crisp silhouette & wheel feedback
  const plankGeo = new THREE.BoxGeometry(4.8, 0.04, 0.52);
  for (let i = -8; i <= 8; i++) {
    const plank = new THREE.Mesh(plankGeo, railMat);
    plank.position.set(0, 0.115, i * 0.62);
    plank.receiveShadow = true;
    group.add(plank);
  }

  // Left & Right wooden guard rails + corner posts + snow caps
  const postGeo = new THREE.BoxGeometry(0.26, 0.95, 0.26);
  const capGeo = new THREE.BoxGeometry(0.32, 0.1, 0.32);
  const railBeamGeo = new THREE.BoxGeometry(0.14, 0.12, 10.6);

  for (const sx of [-2.42, 2.42]) {
    const topRail = new THREE.Mesh(railBeamGeo, railMat);
    topRail.position.set(sx, 0.86, 0);
    topRail.castShadow = true;
    group.add(topRail);

    const midRail = new THREE.Mesh(railBeamGeo, railMat);
    midRail.position.set(sx, 0.48, 0);
    midRail.castShadow = true;
    group.add(midRail);

    const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 10.6), snowMat);
    snowStrip.position.set(sx, 0.95, 0);
    group.add(snowStrip);

    for (const pz of [-5.2, -2.6, 0, 2.6, 5.2]) {
      const post = new THREE.Mesh(postGeo, railMat);
      post.position.set(sx, 0.48, pz);
      post.castShadow = true;
      group.add(post);

      const cap = new THREE.Mesh(capGeo, snowMat);
      cap.position.set(sx, 1.0, pz);
      group.add(cap);
    }
  }

  return group;
}

export function createParkBench(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 1.8, 0.9, 0.38);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5734, roughness: 0.8 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222936, roughness: 0.45, metalness: 0.72 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.58 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.48), woodMat);
  seat.position.set(0, 0.42, 0.04);
  seat.castShadow = true;
  group.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.44, 0.08), woodMat);
  back.position.set(0, 0.72, -0.2);
  back.rotation.x = -0.18;
  back.castShadow = true;
  group.add(back);

  const snowBack = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 0.11), snowMat);
  snowBack.position.set(0, 0.94, -0.23);
  group.add(snowBack);

  for (const sx of [-0.66, 0.66]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.46), ironMat);
    leg.position.set(sx, 0.21, 0.02);
    leg.castShadow = true;
    group.add(leg);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.44), ironMat);
    arm.position.set(sx, 0.58, 0.02);
    group.add(arm);
  }

  return group;
}

export function createIceLantern(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 1.3, 1.3, 0.4);

  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0xb7e4ff,
    roughness: 0.16,
    metalness: 0.05,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.88,
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.58 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf8e,
    emissive: 0xffa62b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(
    sharedGeo('il-base', () => new THREE.CylinderGeometry(0.36, 0.44, 0.34, 6)),
    iceMat,
  );
  base.position.y = 0.17;
  base.castShadow = true;
  group.add(base);

  const core = new THREE.Mesh(
    sharedGeo('il-core', () => new THREE.OctahedronGeometry(0.24, 0)),
    glowMat,
  );
  core.position.y = 0.62;
  group.add(core);

  const pillarGeo = sharedGeo('il-pillar', () => new THREE.BoxGeometry(0.08, 0.52, 0.08));
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const pillar = new THREE.Mesh(pillarGeo, iceMat);
    pillar.position.set(Math.cos(ang) * 0.26, 0.6, Math.sin(ang) * 0.26);
    group.add(pillar);
  }

  const roof = new THREE.Mesh(
    sharedGeo('il-roof', () => new THREE.ConeGeometry(0.46, 0.34, 6)),
    snowMat,
  );
  roof.position.y = 1.02;
  roof.castShadow = true;
  group.add(roof);

  group.userData.glowMat = glowMat;
  return group;
}

export function createSkiLodgeChalet(variant: number, textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 7.6, 6.8, 0.5);

  const roofColors = [0x2a4b66, 0x7c342b];
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x677285, roughness: 0.88 });
  const wallMat = new THREE.MeshStandardMaterial({ map: textures.timberWallMap, roughness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x56351d, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofColors[variant % roofColors.length],
    roughness: 0.62,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.56 });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd782,
    emissive: 0xff9e2c,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // 1. Stone ground level
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.45, 4.4), stoneMat);
  base.position.y = 0.725;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // 2. Upper timber lodge story + balcony deck
  const upper = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.75, 4.1), wallMat);
  upper.position.y = 2.3;
  upper.castShadow = true;
  upper.receiveShadow = true;
  group.add(upper);

  const balcony = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.14, 0.95), woodMat);
  balcony.position.set(0, 1.52, 2.45);
  balcony.castShadow = true;
  group.add(balcony);

  const balconyRail = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.42, 0.1), woodMat);
  balconyRail.position.set(0, 1.8, 2.88);
  group.add(balconyRail);

  // 3. Steep Alpine Gable Roof + Snow Cap
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-3.2, 0);
  roofShape.lineTo(0, 2.25);
  roofShape.lineTo(3.2, 0);
  roofShape.lineTo(2.9, -0.18);
  roofShape.lineTo(0, 1.92);
  roofShape.lineTo(-2.9, -0.18);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 5.0,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(0, 4.12, 0);
  roof.castShadow = true;
  group.add(roof);

  const snowShape = new THREE.Shape();
  snowShape.moveTo(-3.1, 0.1);
  snowShape.lineTo(0, 2.3);
  snowShape.lineTo(3.1, 0.1);
  snowShape.lineTo(2.98, 0.28);
  snowShape.lineTo(0, 2.5);
  snowShape.lineTo(-2.98, 0.28);
  snowShape.closePath();

  const snowGeo = new THREE.ExtrudeGeometry(snowShape, {
    depth: 5.05,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  snowGeo.center();
  const roofSnow = new THREE.Mesh(snowGeo, snowCapMat);
  roofSnow.position.set(0, 4.24, 0);
  roofSnow.castShadow = true;
  group.add(roofSnow);

  // 4. Grand Stone Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 0.8), stoneMat);
  chimney.position.set(1.65, 4.45, -1.0);
  chimney.castShadow = true;
  group.add(chimney);

  const chimneySnow = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.2, 0.96), snowCapMat);
  chimneySnow.position.set(1.65, 5.68, -1.0);
  group.add(chimneySnow);

  // 5. Glowing Chalet Windows & Door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.2, 0.14), woodMat);
  door.position.set(0, 0.65, 2.22);
  group.add(door);

  for (const sx of [-1.6, 1.6]) {
    const lowWin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.72, 0.12), windowGlowMat);
    lowWin.position.set(sx, 0.82, 2.21);
    group.add(lowWin);

    const hiWin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.88, 0.12), windowGlowMat);
    hiWin.position.set(sx, 2.38, 2.06);
    group.add(hiWin);
  }
  const centerHiWin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 0.12), windowGlowMat);
  centerHiWin.position.set(0, 2.42, 2.06);
  group.add(centerHiWin);

  group.userData.glowMat = windowGlowMat;
  group.userData.chimneyLocal = new THREE.Vector3(1.65, 5.82, -1.0);
  return group;
}

export function createSkiRack(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, textures.contactShadowMap, 2.4, 1.2, 0.38);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4427, roughness: 0.82 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.58 });
  const skiColors = [0xea580c, 0x0ea5e9, 0x10b981, 0xef4444];

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.78), woodMat);
  base.position.y = 0.06;
  base.castShadow = true;
  group.add(base);

  const snowBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.88), snowMat);
  snowBase.position.y = 0.03;
  group.add(snowBase);

  for (const sx of [-0.95, 0.95]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), woodMat);
    post.position.set(sx, 0.62, 0);
    post.castShadow = true;
    group.add(post);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.1, 0.14), woodMat);
  topBar.position.set(0, 1.05, 0);
  group.add(topBar);

  for (let i = 0; i < 4; i++) {
    const skiMat = new THREE.MeshStandardMaterial({
      color: skiColors[i],
      roughness: 0.25,
      metalness: 0.35,
    });
    const xPos = -0.66 + i * 0.44;
    for (const pairOffset of [-0.055, 0.055]) {
      const ski = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.48, 0.03), skiMat);
      ski.position.set(xPos + pairOffset, 0.82, 0.08);
      ski.rotation.x = -0.14;
      ski.castShadow = true;
      group.add(ski);
    }
  }

  return group;
}

