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

  // Heavy rain streaks using InstancedMesh
  const rand = createSeededRandom(909);
  const rainCount = 1900;
  const rainGeo = new THREE.BoxGeometry(0.018, 1.35, 0.018);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0xaad4ff,
    transparent: true,
    opacity: 0.36,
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
      x: (rand() - 0.5) * 32,
      y: rand() * 24,
      z: STREET_Z_START - rand() * STREET_LENGTH,
      speed: 22 + rand() * 14,
      len: 0.7 + rand() * 1.1,
    });
  }

  const updateRain = (dt: number): void => {
    for (let i = 0; i < rainCount; i++) {
      const d = drops[i];
      d.y -= d.speed * dt;
      d.x -= dt * 1.6;
      if (d.y < 0.05) {
        d.y = 22 + rand() * 4;
        d.x = (rand() - 0.5) * 32;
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
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
