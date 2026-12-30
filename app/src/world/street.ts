import * as THREE from 'three';
import { createSeededRandom, type StreetTextureLibrary } from './textures';

export interface LampPosition {
  x: number;
  y: number;
  z: number;
  side: number;
  color: THREE.Color;
}

export interface StreetBuildResult {
  group: THREE.Group;
  lampPositions: LampPosition[];
  totalInstances: number;
  setDensity: (density: number) => void;
  setPBRStrength: (strength: number) => void;
  setBloomEmissive: (enabled: boolean) => void;
  update: (time: number, dt: number) => void;
  dispose: () => void;
}

interface DynamicCountMesh {
  mesh: THREE.InstancedMesh;
  baseCount: number;
  minRatio?: number;
}

interface MovingCarData {
  index: number;
  laneX: number;
  z: number;
  speed: number;
  dir: number;
  isTaxi: boolean;
}

export const STREET_LENGTH = 340;
export const STREET_Z_START = 24;
export const STREET_Z_END = STREET_Z_START - STREET_LENGTH;
export const ROAD_WIDTH = 12;
export const SIDEWALK_WIDTH = 4.5;

export function buildInstancedStreet(textures: StreetTextureLibrary): StreetBuildResult {
  const rand = createSeededRandom(2026);
  const group = new THREE.Group();
  const dynamicMeshes: DynamicCountMesh[] = [];
  const lampPositions: LampPosition[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const registerMesh = (mesh: THREE.InstancedMesh, minRatio = 0.35): THREE.InstancedMesh => {
    group.add(mesh);
    dynamicMeshes.push({ mesh, baseCount: mesh.count, minRatio });
    disposables.push(mesh.geometry);
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((m) => disposables.push(m));
    } else {
      disposables.push(mesh.material);
    }
    return mesh;
  };

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // --- Ground sidewalks ---
  const sidewalkGeo = new THREE.BoxGeometry(SIDEWALK_WIDTH, 0.24, STREET_LENGTH);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk.map,
    normalMap: textures.sidewalk.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: textures.sidewalk.roughnessMap,
    roughness: 0.65,
    metalness: 0.12,
  });
  disposables.push(sidewalkGeo, sidewalkMat);

  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
    sw.position.set(
      side * (ROAD_WIDTH * 0.5 + SIDEWALK_WIDTH * 0.5),
      0.12,
      (STREET_Z_START + STREET_Z_END) * 0.5,
    );
    sw.receiveShadow = true;
    group.add(sw);
  }

  // --- Road dashed lane markings (InstancedMesh) ---
  const dashCount = 102;
  const dashGeo = new THREE.PlaneGeometry(0.18, 2.0);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xf0c954,
    roughness: 0.55,
    metalness: 0.05,
    emissive: new THREE.Color(0x4a380c),
    emissiveIntensity: 0.28,
  });
  const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  for (let i = 0; i < dashCount; i++) {
    dummy.position.set(0, 0.014, STREET_Z_START - 2 - i * 3.3);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashMesh.setMatrixAt(i, dummy.matrix);
  }
  dashMesh.instanceMatrix.needsUpdate = true;
  registerMesh(dashMesh, 1.0);

  // --- NYC Crosswalk zebra stripes at two Midtown intersections ---
  const crosswalkZs = [-158, -255];
  const stripesPerCrosswalk = 10;
  const stripeGeo = new THREE.PlaneGeometry(0.62, 3.8);
  stripeGeo.rotateX(-Math.PI / 2);
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xd4dbe5,
    roughness: 0.52,
    metalness: 0.06,
    emissive: new THREE.Color(0x181f2a),
    emissiveIntensity: 0.18,
  });
  const stripeMesh = new THREE.InstancedMesh(
    stripeGeo,
    stripeMat,
    crosswalkZs.length * stripesPerCrosswalk,
  );
  let stripeIdx = 0;
  for (const cz of crosswalkZs) {
    for (let i = 0; i < stripesPerCrosswalk; i++) {
      const sx = -ROAD_WIDTH * 0.44 + i * ((ROAD_WIDTH * 0.88) / (stripesPerCrosswalk - 1));
      dummy.position.set(sx, 0.015, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stripeMesh.setMatrixAt(stripeIdx++, dummy.matrix);
    }
  }
  stripeMesh.instanceMatrix.needsUpdate = true;
  registerMesh(stripeMesh, 1.0);

  // --- Traffic light gantries & glowing signals ---
  const trafficLightMats: THREE.MeshBasicMaterial[] = [];
  const gantryMat = new THREE.MeshStandardMaterial({
    color: 0x1b212a,
    metalness: 0.82,
    roughness: 0.36,
  });
  const gantryPoleGeo = new THREE.BoxGeometry(0.24, 6.6, 0.24);
  const gantryBeamGeo = new THREE.BoxGeometry(ROAD_WIDTH + 1.4, 0.18, 0.18);
  const signalBoxGeo = new THREE.BoxGeometry(0.45, 1.18, 0.38);
  const signalLensGeo = new THREE.SphereGeometry(0.11, 10, 10);
  disposables.push(gantryMat, gantryPoleGeo, gantryBeamGeo, signalBoxGeo, signalLensGeo);

  for (const cz of crosswalkZs) {
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(gantryPoleGeo, gantryMat);
      pole.position.set(side * (ROAD_WIDTH * 0.5 + 0.65), 3.3, cz - 2.6);
      group.add(pole);
    }
    const beam = new THREE.Mesh(gantryBeamGeo, gantryMat);
    beam.position.set(0, 6.45, cz - 2.6);
    group.add(beam);

    for (const lx of [-2.8, 2.8]) {
      const box = new THREE.Mesh(signalBoxGeo, gantryMat);
      box.position.set(lx, 5.85, cz - 2.6);
      group.add(box);

      const isGreen = lx > 0;
      const lensMat = new THREE.MeshBasicMaterial({
        color: isGreen
          ? new THREE.Color(0.22, 1.0, 0.55).multiplyScalar(3.4)
          : new THREE.Color(1.0, 0.16, 0.14).multiplyScalar(3.6),
        toneMapped: false,
      });
      trafficLightMats.push(lensMat);
      disposables.push(lensMat);

      const lens = new THREE.Mesh(signalLensGeo, lensMat);
      lens.position.set(lx, isGreen ? 5.55 : 6.12, cz - 2.4);
      group.add(lens);
    }
  }

  // --- Curbs & sidewalk bollards (InstancedMesh) ---
  const curbBlocksPerSide = 160;
  const curbGeo = new THREE.BoxGeometry(0.28, 0.26, STREET_LENGTH / curbBlocksPerSide - 0.04);
  const curbMat = new THREE.MeshStandardMaterial({
    map: textures.concrete.map,
    normalMap: textures.concrete.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures.concrete.roughnessMap,
    roughness: 0.72,
    metalness: 0.08,
  });
  const curbMesh = new THREE.InstancedMesh(curbGeo, curbMat, curbBlocksPerSide * 2);
  let curbIdx = 0;
  const curbStep = STREET_LENGTH / curbBlocksPerSide;
  for (const side of [-1, 1]) {
    for (let i = 0; i < curbBlocksPerSide; i++) {
      dummy.position.set(
        side * (ROAD_WIDTH * 0.5 + 0.14),
        0.13,
        STREET_Z_START - curbStep * (i + 0.5),
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      curbMesh.setMatrixAt(curbIdx++, dummy.matrix);
    }
  }
  curbMesh.instanceMatrix.needsUpdate = true;
  registerMesh(curbMesh, 0.55);

  const bollardCount = 128;
  const bollardGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.85, 8);
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    metalness: 0.78,
    roughness: 0.35,
  });
  const bollardMesh = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardCount);
  let bIdx = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < bollardCount / 2; i++) {
      dummy.position.set(side * (ROAD_WIDTH * 0.5 + 0.55), 0.66, STREET_Z_START - 4 - i * 5.2);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bollardMesh.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  bollardMesh.instanceMatrix.needsUpdate = true;
  registerMesh(bollardMesh, 0.3);

  // --- Buildings (brick & concrete InstancedMesh, taller toward Midtown/Times Square) ---
  interface BuildingSpec {
    side: number;
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
    isBrick: boolean;
  }

  const buildings: BuildingSpec[] = [];
  for (const side of [-1, 1]) {
    let zCursor = STREET_Z_START;
    while (zCursor > STREET_Z_END + 2) {
      const depth = 9 + rand() * 8.5;
      const width = 7 + rand() * 5.5;
      const districtFactor = zCursor < -140 ? 1.45 : 1.0;
      const height = (11 + rand() * 21) * districtFactor;
      const x = side * (ROAD_WIDTH * 0.5 + SIDEWALK_WIDTH + width * 0.5 - 0.1);
      const z = zCursor - depth * 0.5;
      buildings.push({
        side,
        x,
        z,
        width,
        depth: depth - 0.35,
        height,
        isBrick: zCursor > -170 ? rand() > 0.38 : rand() > 0.68,
      });
      zCursor -= depth;
    }
  }

  const brickBuildings = buildings.filter((b) => b.isBrick);
  const concreteBuildings = buildings.filter((b) => !b.isBrick);

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brick.map,
    normalMap: textures.brick.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: textures.brick.roughnessMap,
    roughness: 0.78,
    metalness: 0.06,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete.map,
    normalMap: textures.concrete.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: textures.concrete.roughnessMap,
    roughness: 0.68,
    metalness: 0.1,
  });

  const brickMesh = new THREE.InstancedMesh(unitBoxGeo.clone(), brickMat, brickBuildings.length);
  brickBuildings.forEach((b, i) => {
    dummy.position.set(b.x, b.height * 0.5, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.width, b.height, b.depth);
    dummy.updateMatrix();
    brickMesh.setMatrixAt(i, dummy.matrix);
    const tint = 0.8 + rand() * 0.35;
    tmpColor.setRGB(tint, tint * 0.94, tint * 0.9);
    brickMesh.setColorAt(i, tmpColor);
  });
  brickMesh.instanceMatrix.needsUpdate = true;
  if (brickMesh.instanceColor) brickMesh.instanceColor.needsUpdate = true;
  registerMesh(brickMesh, 1.0);

  const concreteMesh = new THREE.InstancedMesh(
    unitBoxGeo.clone(),
    concreteMat,
    concreteBuildings.length,
  );
  concreteBuildings.forEach((b, i) => {
    dummy.position.set(b.x, b.height * 0.5, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.width, b.height, b.depth);
    dummy.updateMatrix();
    concreteMesh.setMatrixAt(i, dummy.matrix);
    const tint = 0.72 + rand() * 0.3;
    tmpColor.setRGB(tint * 0.9, tint * 0.95, tint * 1.04);
    concreteMesh.setColorAt(i, tmpColor);
  });
  concreteMesh.instanceMatrix.needsUpdate = true;
  if (concreteMesh.instanceColor) concreteMesh.instanceColor.needsUpdate = true;
  registerMesh(concreteMesh, 1.0);

  // --- Windows, sills, AC units, fire escapes & rooftop water towers ---
  const litWinMatrices: THREE.Matrix4[] = [];
  const litWinColors: THREE.Color[] = [];
  const darkWinMatrices: THREE.Matrix4[] = [];
  const sillMatrices: THREE.Matrix4[] = [];
  const acMatrices: THREE.Matrix4[] = [];
  const ledgeMatrices: THREE.Matrix4[] = [];
  const fireEscapeMatrices: THREE.Matrix4[] = [];
  const waterTowerMatrices: THREE.Matrix4[] = [];

  for (const b of buildings) {
    const faceX = b.x - b.side * (b.width * 0.5 + 0.04);
    const floors = Math.max(2, Math.floor((b.height - 3.2) / 2.65));
    const cols = Math.max(2, Math.floor((b.depth - 1.2) / 2.05));
    const faceRotY = b.side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5;

    // Cornice / roof ledge
    dummy.position.set(faceX - b.side * 0.15, b.height - 0.18, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.45, 0.36, b.depth + 0.12);
    dummy.updateMatrix();
    ledgeMatrices.push(dummy.matrix.clone());

    // Classic NYC rooftop wooden water tower on brick buildings
    if (b.isBrick && rand() > 0.42) {
      dummy.position.set(
        b.x - b.side * (b.width * 0.12),
        b.height + 2.4,
        b.z + (rand() - 0.5) * (b.depth * 0.3),
      );
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      waterTowerMatrices.push(dummy.matrix.clone());
    }

    const hasFireEscape = b.isBrick && rand() > 0.45;
    const fireEscapeZ = b.z + (rand() - 0.5) * (b.depth * 0.25);

    for (let f = 0; f < floors; f++) {
      const wy = 4.0 + f * 2.55;
      if (wy > b.height - 1.4) continue;

      if (hasFireEscape && f >= 1 && f <= 6) {
        dummy.position.set(faceX - b.side * 0.62, wy - 0.72, fireEscapeZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.15, 0.12, 3.2);
        dummy.updateMatrix();
        fireEscapeMatrices.push(dummy.matrix.clone());
      }

      for (let c = 0; c < cols; c++) {
        const wz = b.z - b.depth * 0.5 + 1.25 + c * ((b.depth - 2.5) / Math.max(1, cols - 1));
        dummy.position.set(faceX, wy, wz);
        dummy.rotation.set(0, faceRotY, 0);
        dummy.scale.set(1.05, 1.45, 0.08);
        dummy.updateMatrix();

        const roll = rand();
        if (roll > 0.56) {
          litWinMatrices.push(dummy.matrix.clone());
          if (roll > 0.88) {
            litWinColors.push(new THREE.Color(0.32, 0.85, 1.0).multiplyScalar(2.4)); // cyan office
          } else if (roll > 0.82) {
            litWinColors.push(new THREE.Color(1.0, 0.42, 0.58).multiplyScalar(2.2)); // neon pink
          } else {
            litWinColors.push(new THREE.Color(1.0, 0.72, 0.36).multiplyScalar(2.0 + rand() * 0.9)); // warm amber
          }
        } else {
          darkWinMatrices.push(dummy.matrix.clone());
        }

        // Window sill
        dummy.position.set(faceX - b.side * 0.12, wy - 0.78, wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.26, 0.12, 1.24);
        dummy.updateMatrix();
        sillMatrices.push(dummy.matrix.clone());

        // AC unit under some windows
        if (rand() > 0.78) {
          dummy.position.set(faceX - b.side * 0.24, wy - 1.12, wz + (rand() - 0.5) * 0.25);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(0.42, 0.42, 0.62);
          dummy.updateMatrix();
          acMatrices.push(dummy.matrix.clone());
        }
      }
    }
  }

  const litWinGeo = new THREE.BoxGeometry(1, 1, 1);
  const litWinMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const litWinMesh = new THREE.InstancedMesh(litWinGeo, litWinMat, litWinMatrices.length);
  litWinMatrices.forEach((m, i) => {
    litWinMesh.setMatrixAt(i, m);
    litWinMesh.setColorAt(i, litWinColors[i]);
  });
  litWinMesh.instanceMatrix.needsUpdate = true;
  if (litWinMesh.instanceColor) litWinMesh.instanceColor.needsUpdate = true;
  registerMesh(litWinMesh, 0.4);

  const darkWinGeo = new THREE.BoxGeometry(1, 1, 1);
  const darkWinMat = new THREE.MeshStandardMaterial({
    color: 0x0b1018,
    roughness: 0.14,
    metalness: 0.85,
  });
  const darkWinMesh = new THREE.InstancedMesh(darkWinGeo, darkWinMat, darkWinMatrices.length);
  darkWinMatrices.forEach((m, i) => darkWinMesh.setMatrixAt(i, m));
  darkWinMesh.instanceMatrix.needsUpdate = true;
  registerMesh(darkWinMesh, 0.4);

  const sillMat = new THREE.MeshStandardMaterial({
    map: textures.concrete.map,
    roughness: 0.78,
    metalness: 0.1,
    color: 0x626872,
  });
  const sillMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sillMat, sillMatrices.length);
  sillMatrices.forEach((m, i) => sillMesh.setMatrixAt(i, m));
  sillMesh.instanceMatrix.needsUpdate = true;
  registerMesh(sillMesh, 0.3);

  const acMat = new THREE.MeshStandardMaterial({
    color: 0x4b535e,
    roughness: 0.55,
    metalness: 0.45,
  });
  const acMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), acMat, acMatrices.length);
  acMatrices.forEach((m, i) => acMesh.setMatrixAt(i, m));
  acMesh.instanceMatrix.needsUpdate = true;
  registerMesh(acMesh, 0.2);

  const ledgeMat = new THREE.MeshStandardMaterial({
    map: textures.concrete.map,
    roughness: 0.72,
    metalness: 0.15,
    color: 0x3b414c,
  });
  const ledgeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ledgeMat, ledgeMatrices.length);
  ledgeMatrices.forEach((m, i) => ledgeMesh.setMatrixAt(i, m));
  ledgeMesh.instanceMatrix.needsUpdate = true;
  registerMesh(ledgeMesh, 1.0);

  if (fireEscapeMatrices.length > 0) {
    const fireEscapeMat = new THREE.MeshStandardMaterial({
      color: 0x1a1e24,
      metalness: 0.85,
      roughness: 0.45,
    });
    const feMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      fireEscapeMat,
      fireEscapeMatrices.length,
    );
    fireEscapeMatrices.forEach((m, i) => feMesh.setMatrixAt(i, m));
    feMesh.instanceMatrix.needsUpdate = true;
    registerMesh(feMesh, 0.35);
  }

  if (waterTowerMatrices.length > 0) {
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x3d2e24,
      roughness: 0.88,
      metalness: 0.15,
    });
    const tankGeo = new THREE.CylinderGeometry(1.15, 1.18, 2.5, 12);
    const roofGeo = new THREE.ConeGeometry(1.32, 1.1, 12);
    const tankMesh = new THREE.InstancedMesh(tankGeo, towerMat, waterTowerMatrices.length);
    const roofMesh = new THREE.InstancedMesh(roofGeo, towerMat.clone(), waterTowerMatrices.length);

    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();

    waterTowerMatrices.forEach((m, i) => {
      tankMesh.setMatrixAt(i, m);
      m.decompose(tmpPos, tmpQuat, tmpScale);
      dummy.position.set(tmpPos.x, tmpPos.y + 1.8, tmpPos.z);
      dummy.quaternion.copy(tmpQuat);
      dummy.scale.copy(tmpScale);
      dummy.updateMatrix();
      roofMesh.setMatrixAt(i, dummy.matrix);
    });
    tankMesh.instanceMatrix.needsUpdate = true;
    roofMesh.instanceMatrix.needsUpdate = true;
    registerMesh(tankMesh, 0.6);
    registerMesh(roofMesh, 0.6);
  }

  // --- Distant Manhattan skyline skyscrapers + blinking red aviation beacons ---
  const skylineCount = 26;
  const skylineGeo = new THREE.BoxGeometry(1, 1, 1);
  const skylineMat = new THREE.MeshStandardMaterial({
    color: 0x0d1522,
    roughness: 0.35,
    metalness: 0.72,
    emissive: new THREE.Color(0x0c1828),
    emissiveIntensity: 0.45,
  });
  const skylineMesh = new THREE.InstancedMesh(skylineGeo, skylineMat, skylineCount);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.14, 0.12).multiplyScalar(4.2),
    toneMapped: false,
  });
  const beaconGeo = new THREE.SphereGeometry(0.45, 8, 8);
  disposables.push(beaconGeo, beaconMat);
  const beaconPositions: Array<{ mesh: THREE.Mesh; phase: number }> = [];

  for (let i = 0; i < skylineCount; i++) {
    const sx = (rand() - 0.5) * 140;
    const sz = STREET_Z_END - 22 - rand() * 88;
    const sw = 12 + rand() * 18;
    const sd = 12 + rand() * 18;
    const sh = 46 + rand() * 88;
    dummy.position.set(sx, sh * 0.5, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sw, sh, sd);
    dummy.updateMatrix();
    skylineMesh.setMatrixAt(i, dummy.matrix);

    // Add spire & red aviation beacon on taller towers
    if (sh > 72) {
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.35, 16, 6),
        gantryMat,
      );
      spire.position.set(sx, sh + 8, sz);
      group.add(spire);
      disposables.push(spire.geometry);

      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(sx, sh + 16.2, sz);
      group.add(beacon);
      beaconPositions.push({ mesh: beacon, phase: rand() * Math.PI * 2 });
    }
  }
  skylineMesh.instanceMatrix.needsUpdate = true;
  registerMesh(skylineMesh, 1.0);

  // --- Neon signs & oversized Times Square billboards ---
  const signMeshes: THREE.Mesh[] = [];
  const signMaterials: THREE.MeshBasicMaterial[] = [];
  const signGeo = new THREE.BoxGeometry(0.16, 1.65, 3.3);
  const billboardGeo = new THREE.BoxGeometry(0.24, 5.4, 9.6);
  disposables.push(signGeo, billboardGeo);

  let signCount = 0;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const inTimesSquare = b.z < -165;
    if (!inTimesSquare && rand() > 0.48) continue;
    const tex = textures.signTextures[signCount % textures.signTextures.length];
    signCount++;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(inTimesSquare ? 1.6 : 1.42, inTimesSquare ? 1.6 : 1.42, inTimesSquare ? 1.6 : 1.42),
      toneMapped: false,
    });
    signMaterials.push(mat);
    disposables.push(mat);

    const isBillboard = inTimesSquare && i % 2 === 0;
    const sign = new THREE.Mesh(isBillboard ? billboardGeo : signGeo, mat);
    const sx = b.x - b.side * (b.width * 0.5 + (isBillboard ? 0.35 : 0.85));
    sign.position.set(
      sx,
      isBillboard ? 8.5 + rand() * 8.0 : 3.6 + rand() * 4.2,
      b.z + (rand() - 0.5) * 2.0,
    );
    sign.rotation.y = b.side === -1 ? 0 : Math.PI;
    group.add(sign);
    signMeshes.push(sign);
  }

  // --- Street lamps (poles, arms, glowing bulbs, real lights) ---
  const poleMatrices: THREE.Matrix4[] = [];
  const armMatrices: THREE.Matrix4[] = [];
  const bulbMatrices: THREE.Matrix4[] = [];
  const bulbColors: THREE.Color[] = [];

  const lampSpacing = 15;
  let lampIdx = 0;
  for (let z = STREET_Z_START - 8; z > STREET_Z_END + 6; z -= lampSpacing) {
    for (const side of [-1, 1]) {
      const poleX = side * (ROAD_WIDTH * 0.5 + 0.8);
      const poleH = 6.8;

      dummy.position.set(poleX, poleH * 0.5 + 0.24, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.16, poleH, 0.16);
      dummy.updateMatrix();
      poleMatrices.push(dummy.matrix.clone());

      const armX = poleX - side * 0.9;
      dummy.position.set(armX, poleH + 0.15, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.9, 0.12, 0.14);
      dummy.updateMatrix();
      armMatrices.push(dummy.matrix.clone());

      const bulbX = poleX - side * 1.65;
      dummy.position.set(bulbX, poleH + 0.02, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.58, 0.12, 0.28);
      dummy.updateMatrix();
      bulbMatrices.push(dummy.matrix.clone());

      const warm = lampIdx % 3 !== 0;
      const col = warm ? new THREE.Color(0xffb55a) : new THREE.Color(0x7bdfff);
      bulbColors.push(col.clone().multiplyScalar(3.2));
      lampPositions.push({ x: bulbX, y: poleH, z, side, color: col });

      if (lampIdx % 3 === 0) {
        const pt = new THREE.PointLight(col.getHex(), warm ? 20 : 16, 26, 1.5);
        pt.position.set(bulbX, poleH - 0.2, z);
        group.add(pt);
      }
      lampIdx++;
    }
  }

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x1e242d,
    metalness: 0.82,
    roughness: 0.34,
  });
  const poleMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), poleMat, poleMatrices.length);
  poleMatrices.forEach((m, i) => poleMesh.setMatrixAt(i, m));
  poleMesh.instanceMatrix.needsUpdate = true;
  registerMesh(poleMesh, 1.0);

  const armMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), poleMat.clone(), armMatrices.length);
  armMatrices.forEach((m, i) => armMesh.setMatrixAt(i, m));
  armMesh.instanceMatrix.needsUpdate = true;
  registerMesh(armMesh, 1.0);

  const bulbMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const bulbMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bulbMat, bulbMatrices.length);
  bulbMatrices.forEach((m, i) => {
    bulbMesh.setMatrixAt(i, m);
    bulbMesh.setColorAt(i, bulbColors[i]);
  });
  bulbMesh.instanceMatrix.needsUpdate = true;
  if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
  registerMesh(bulbMesh, 1.0);

  // --- Vehicles including iconic NYC Yellow Cabs ---
  const movingCars: MovingCarData[] = [];
  const laneOptions = [-4.2, -1.9, 1.9, 4.2];
  const carCount = 38;

  for (let i = 0; i < carCount; i++) {
    const laneIdx = i % laneOptions.length;
    const laneX = laneOptions[laneIdx];
    const dir = laneX < 0 ? 1 : -1;
    const parked = laneIdx === 0 || laneIdx === 3;
    const speed = parked ? 0 : 3.2 + rand() * 4.2;
    const z = STREET_Z_START - 6 - i * (STREET_LENGTH / carCount) + (rand() - 0.5) * 3;
    const isTaxi = i % 3 === 0 || (i % 5 === 1 && !parked);
    movingCars.push({ index: i, laneX, z, speed, dir, isTaxi });
  }

  const carBodyMat = new THREE.MeshStandardMaterial({
    map: textures.carScratch.map,
    normalMap: textures.carScratch.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures.carScratch.roughnessMap,
    bumpMap: textures.carScratch.bumpMap,
    bumpScale: 0.045,
    roughness: 0.32,
    metalness: 0.78,
  });
  const carBodyMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.85, 0.72, 4.2), carBodyMat, carCount);

  const carCabinMat = new THREE.MeshStandardMaterial({
    color: 0x111722,
    roughness: 0.14,
    metalness: 0.88,
  });
  const carCabinMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.58, 0.62, 2.2), carCabinMat, carCount);

  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x101215,
    roughness: 0.88,
    metalness: 0.15,
  });
  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.28, 12);
  wheelGeo.rotateZ(Math.PI * 0.5);
  const wheelMesh = new THREE.InstancedMesh(wheelGeo, wheelMat, carCount * 4);

  const headLightMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.94, 0.78).multiplyScalar(3.6),
    toneMapped: false,
  });
  const headLightMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), headLightMat, carCount * 2);

  const tailLightMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.16, 0.14).multiplyScalar(3.8),
    toneMapped: false,
  });
  const tailLightMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), tailLightMat, carCount * 2);

  const taxiCount = movingCars.filter((c) => c.isTaxi).length;
  const taxiSignMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.86, 0.25).multiplyScalar(3.2),
    toneMapped: false,
  });
  const taxiSignMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.68, 0.18, 0.26),
    taxiSignMat,
    Math.max(1, taxiCount),
  );

  const carPalette = [0x243447, 0x6b2028, 0x262b33, 0x1d4048, 0x5c5346, 0x3b3556];
  movingCars.forEach((c, i) => {
    tmpColor.setHex(c.isTaxi ? 0xf7c600 : carPalette[i % carPalette.length]);
    carBodyMesh.setColorAt(i, tmpColor);
  });
  if (carBodyMesh.instanceColor) carBodyMesh.instanceColor.needsUpdate = true;

  registerMesh(carBodyMesh, 0.5);
  registerMesh(carCabinMesh, 0.5);
  registerMesh(wheelMesh, 0.5);
  registerMesh(headLightMesh, 0.5);
  registerMesh(tailLightMesh, 0.5);
  registerMesh(taxiSignMesh, 0.5);

  const updateCarMatrices = (): void => {
    let tIdx = 0;
    for (let i = 0; i < movingCars.length; i++) {
      const car = movingCars[i];
      const yaw = car.dir > 0 ? 0 : Math.PI;

      dummy.position.set(car.laneX, 0.68, car.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carBodyMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(car.laneX, 1.24, car.z - car.dir * 0.25);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carCabinMesh.setMatrixAt(i, dummy.matrix);

      if (car.isTaxi && tIdx < taxiCount) {
        dummy.position.set(car.laneX, 1.64, car.z - car.dir * 0.15);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        taxiSignMesh.setMatrixAt(tIdx++, dummy.matrix);
      }

      const wheelOffsets: Array<[number, number]> = [
        [-0.86, 1.28],
        [0.86, 1.28],
        [-0.86, -1.28],
        [0.86, -1.28],
      ];
      for (let w = 0; w < 4; w++) {
        dummy.position.set(car.laneX + wheelOffsets[w][0], 0.35, car.z + wheelOffsets[w][1]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wheelMesh.setMatrixAt(i * 4 + w, dummy.matrix);
      }

      const frontZ = car.z + car.dir * 2.12;
      const rearZ = car.z - car.dir * 2.12;
      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const lx = car.laneX + (sideIdx === 0 ? -0.62 : 0.62);
        dummy.position.set(lx, 0.72, frontZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        headLightMesh.setMatrixAt(i * 2 + sideIdx, dummy.matrix);

        dummy.position.set(lx, 0.74, rearZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tailLightMesh.setMatrixAt(i * 2 + sideIdx, dummy.matrix);
      }
    }

    carBodyMesh.instanceMatrix.needsUpdate = true;
    carCabinMesh.instanceMatrix.needsUpdate = true;
    wheelMesh.instanceMatrix.needsUpdate = true;
    headLightMesh.instanceMatrix.needsUpdate = true;
    tailLightMesh.instanceMatrix.needsUpdate = true;
    taxiSignMesh.instanceMatrix.needsUpdate = true;
  };
  updateCarMatrices();

  const totalInstances = dynamicMeshes.reduce((acc, item) => acc + item.baseCount, 0);

  return {
    group,
    lampPositions,
    totalInstances,
    setDensity: (density: number) => {
      const clamped = Math.max(0.25, Math.min(1, density));
      for (const item of dynamicMeshes) {
        const ratio = item.minRatio ?? 0.35;
        const effective = ratio >= 1 ? 1 : ratio + (1 - ratio) * clamped;
        item.mesh.count = Math.max(1, Math.round(item.baseCount * effective));
      }
    },
    setPBRStrength: (strength: number) => {
      brickMat.normalScale.set(1.4 * strength, 1.4 * strength);
      concreteMat.normalScale.set(1.2 * strength, 1.2 * strength);
      curbMat.normalScale.set(1.1 * strength, 1.1 * strength);
      sidewalkMat.normalScale.set(1.0 * strength, 1.0 * strength);
      carBodyMat.normalScale.set(1.1 * strength, 1.1 * strength);
      carBodyMat.bumpScale = 0.045 * strength;
    },
    setBloomEmissive: (enabled: boolean) => {
      const scale = enabled ? 1.0 : 0.38;
      litWinMat.color.setScalar(scale);
      bulbMat.color.setScalar(scale);
      headLightMat.color.set(1.0, 0.94, 0.78).multiplyScalar(enabled ? 3.6 : 1.1);
      tailLightMat.color.set(1.0, 0.16, 0.14).multiplyScalar(enabled ? 3.8 : 1.1);
      taxiSignMat.color.set(1.0, 0.86, 0.25).multiplyScalar(enabled ? 3.2 : 1.0);
      for (const m of signMaterials) {
        m.color.setScalar(enabled ? 1.48 : 0.9);
      }
    },
    update: (time: number, dt: number) => {
      for (const car of movingCars) {
        if (car.speed > 0) {
          car.z += car.dir * car.speed * dt;
          if (car.z > STREET_Z_START + 4) car.z = STREET_Z_END - 2;
          if (car.z < STREET_Z_END - 4) car.z = STREET_Z_START + 2;
        }
      }
      updateCarMatrices();

      // Subtle neon billboard flicker
      for (let i = 0; i < signMeshes.length; i++) {
        const pulse = 0.94 + 0.06 * Math.sin(time * (2.2 + (i % 5) * 0.7) + i * 1.7);
        const base = signMaterials[i].color.r > 1.1 ? 1.48 : 0.9;
        signMaterials[i].color.setScalar(base * pulse);
      }

      // Blinking aviation beacons on skyscrapers
      for (const b of beaconPositions) {
        b.mesh.visible = Math.sin(time * 2.2 + b.phase) > 0.25;
      }
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
