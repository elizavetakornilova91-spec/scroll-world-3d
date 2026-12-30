import * as THREE from 'three';
import { STREET_LENGTH, STREET_Z_END, STREET_Z_START, type LampPosition } from './street';
import { createSeededRandom } from './textures';

export interface VolumetricSystem {
  group: THREE.Group;
  setVolumetricsEnabled: (enabled: boolean) => void;
  setVolumetricStrength: (strength: number) => void;
  setRainEnabled: (enabled: boolean) => void;
  update: (time: number, dt: number) => void;
  dispose: () => void;
}

const VOLUMETRIC_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const VOLUMETRIC_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  uniform float uPhase;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float edgeFade = pow(abs(dot(vNormalView, viewDir)), 1.65);

    // Cone top is vUv.y == 1.0, bottom is 0.0
    float verticalFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
    float rainStreak = 0.78 + 0.22 * sin(vUv.y * 42.0 + uTime * 9.0 + vUv.x * 16.0 + uPhase);

    float alpha = edgeFade * verticalFade * rainStreak * uIntensity * 0.26;
    gl_FragColor = vec4(uColor * alpha * 2.2, alpha);
  }
`;

export function createVolumetricsAndRain(lampPositions: LampPosition[]): VolumetricSystem {
  const group = new THREE.Group();
  const shaftMaterials: THREE.ShaderMaterial[] = [];
  const shaftMeshes: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  // Volumetric light shafts beneath each street lamp
  const coneGeo = new THREE.ConeGeometry(3.4, 7.2, 24, 1, true);
  disposables.push(coneGeo);

  lampPositions.forEach((lamp, idx) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: lamp.color.clone() },
        uIntensity: { value: 1.0 },
        uTime: { value: 0 },
        uPhase: { value: idx * 1.13 },
      },
      vertexShader: VOLUMETRIC_VERTEX,
      fragmentShader: VOLUMETRIC_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(coneGeo, mat);
    mesh.position.set(lamp.x, lamp.y - 3.55, lamp.z);
    group.add(mesh);
    shaftMaterials.push(mat);
    shaftMeshes.push(mesh);
    disposables.push(mat);
  });

  // Heavy rain streaks using InstancedMesh across the extended NYC avenue
  const rand = createSeededRandom(909);
  const rainCount = 2800;
  const rainGeo = new THREE.BoxGeometry(0.018, 1.35, 0.018);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xaad4ff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
  disposables.push(rainGeo, rainMat);

  interface RainDrop {
    x: number;
    y: number;
    z: number;
    speed: number;
    len: number;
  }

  const drops: RainDrop[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < rainCount; i++) {
    drops.push({
      x: (rand() - 0.5) * 34,
      y: rand() * 26,
      z: STREET_Z_START - rand() * STREET_LENGTH,
      speed: 22 + rand() * 14,
      len: 0.7 + rand() * 1.1,
    });
  }

  // Rising NYC manhole steam plumes
  const steamVentZs = [-48, -112, -162, -198, -238, -276];
  const steamPuffsPerVent = 14;
  const steamCount = steamVentZs.length * steamPuffsPerVent;
  const steamGeo = new THREE.PlaneGeometry(2.8, 2.8);
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0x8fb4d8,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const steamMesh = new THREE.InstancedMesh(steamGeo, steamMat, steamCount);
  disposables.push(steamGeo, steamMat);

  interface SteamPuff {
    baseX: number;
    baseZ: number;
    age: number;
    life: number;
    driftX: number;
    rot: number;
  }
  const steamPuffs: SteamPuff[] = [];
  steamVentZs.forEach((vz, vi) => {
    const bx = vi % 2 === 0 ? -1.4 : 1.5;
    for (let p = 0; p < steamPuffsPerVent; p++) {
      steamPuffs.push({
        baseX: bx + (rand() - 0.5) * 0.5,
        baseZ: vz + (rand() - 0.5) * 0.5,
        age: rand() * 4.5,
        life: 3.5 + rand() * 2.5,
        driftX: (rand() - 0.35) * 0.65,
        rot: rand() * Math.PI * 2,
      });
    }
  });

  const updateSteam = (dt: number): void => {
    for (let i = 0; i < steamCount; i++) {
      const s = steamPuffs[i];
      s.age += dt;
      if (s.age > s.life) {
        s.age = 0;
      }
      const t = s.age / s.life;
      const scale = 0.55 + t * 1.9;
      dummy.position.set(s.baseX + s.driftX * t * 2.2, 0.4 + t * 4.6, s.baseZ);
      dummy.rotation.set(-0.18, s.rot + t * 0.4, 0);
      dummy.scale.set(scale, scale, 1);
      dummy.updateMatrix();
      steamMesh.setMatrixAt(i, dummy.matrix);
    }
    steamMesh.instanceMatrix.needsUpdate = true;
  };
  updateSteam(0);
  group.add(steamMesh);

  const updateRain = (dt: number): void => {
    for (let i = 0; i < rainCount; i++) {
      const d = drops[i];
      d.y -= d.speed * dt;
      d.x -= dt * 1.6;
      if (d.y < 0.05) {
        d.y = 24 + rand() * 4;
        d.x = (rand() - 0.5) * 34;
        d.z = STREET_Z_START - rand() * STREET_LENGTH;
      }
      if (d.z < STREET_Z_END) d.z = STREET_Z_START;

      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0.05, 0, -0.07);
      dummy.scale.set(1, d.len, 1);
      dummy.updateMatrix();
      rainMesh.setMatrixAt(i, dummy.matrix);
    }
    rainMesh.instanceMatrix.needsUpdate = true;
  };
  updateRain(0);
  group.add(rainMesh);

  let volumetricsEnabled = true;
  let storedStrength = 1.0;

  return {
    group,
    setVolumetricsEnabled: (enabled: boolean) => {
      volumetricsEnabled = enabled;
      for (const mesh of shaftMeshes) {
        mesh.visible = enabled;
      }
      steamMesh.visible = enabled;
      for (const mat of shaftMaterials) {
        mat.uniforms.uIntensity.value = enabled ? storedStrength : 0.0;
      }
    },
    setVolumetricStrength: (strength: number) => {
      storedStrength = strength;
      for (const mat of shaftMaterials) {
        mat.uniforms.uIntensity.value = volumetricsEnabled ? strength : 0.0;
      }
    },
    setRainEnabled: (enabled: boolean) => {
      rainMesh.visible = enabled;
    },
    update: (time: number, dt: number) => {
      for (const mat of shaftMaterials) {
        mat.uniforms.uTime.value = time;
      }
      if (rainMesh.visible) {
        updateRain(dt);
      }
      if (steamMesh.visible) {
        updateSteam(dt);
      }
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
