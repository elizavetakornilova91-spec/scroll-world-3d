import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { ROAD_WIDTH, STREET_LENGTH, STREET_Z_END, STREET_Z_START } from './street';
import type { StreetTextureLibrary } from './textures';

export interface WetRoadResult {
  mesh: THREE.Object3D;
  update: (time: number) => void;
  setEnabled: (enabled: boolean) => void;
  setStrength: (strength: number) => void;
  dispose: () => void;
}

const WetRoadReflectorShader = {
  name: 'WetRoadReflectorShader',
  uniforms: {
    color: { value: new THREE.Color(0x9cb4c9) },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    tAsphalt: { value: null },
    tPuddle: { value: null },
    uTime: { value: 0 },
    uReflectStrength: { value: 0.78 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUvRefl;
    varying vec2 vUv;

    void main() {
      vUv = uv;
      vUvRefl = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D tAsphalt;
    uniform sampler2D tPuddle;
    uniform float uTime;
    uniform float uReflectStrength;

    varying vec4 vUvRefl;
    varying vec2 vUv;

    float rippleWave(vec2 p, float t) {
      float w1 = sin(length(p - vec2(0.32, 0.28)) * 55.0 - t * 6.5) * 0.5 + 0.5;
      float w2 = sin(length(p - vec2(0.74, 0.66)) * 48.0 - t * 5.8 + 1.3) * 0.5 + 0.5;
      float w3 = sin(length(p - vec2(0.51, 0.14)) * 62.0 - t * 7.2 + 2.7) * 0.5 + 0.5;
      return (w1 + w2 + w3) / 3.0 - 0.5;
    }

    void main() {
      vec2 tiledUv = vUv * vec2(2.0, 26.0);
      vec3 asphalt = texture2D(tAsphalt, tiledUv).rgb;
      float puddle = texture2D(tPuddle, tiledUv).r;

      // Rain ripple distortion inside puddles
      vec2 cell = fract(tiledUv * 3.0);
      float rip = rippleWave(cell, uTime) * 0.008 * puddle;
      vec2 ripOffset = vec2(
        rip + sin(tiledUv.y * 42.0 + uTime * 3.1) * 0.0025 * puddle,
        rip + cos(tiledUv.x * 38.0 + uTime * 2.6) * 0.0025 * puddle
      );

      vec4 projUv = vUvRefl;
      projUv.xy += ripOffset * projUv.w;
      vec3 refl = texture2DProj(tDiffuse, projUv).rgb * color;

      // Damp road keeps subtle mirror sheen everywhere; puddles become sharp mirrors
      float mixAmt = clamp(mix(0.14, 0.92, smoothstep(0.18, 0.85, puddle)) * uReflectStrength, 0.0, 0.94);

      vec3 finalColor = mix(asphalt * 0.85, refl, mixAmt);
      // Slight wet darkening around puddle borders
      finalColor *= mix(0.95, 1.08, puddle * uReflectStrength);

      gl_FragColor = vec4(finalColor, 1.0);
    }
  `,
};

export function createWetRoadReflections(textures: StreetTextureLibrary): WetRoadResult {
  const geo = new THREE.PlaneGeometry(ROAD_WIDTH, STREET_LENGTH);
  const reflector = new Reflector(geo, {
    clipBias: 0.003,
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0xaec6dc,
    shader: WetRoadReflectorShader,
  });

  reflector.rotation.x = -Math.PI * 0.5;
  reflector.position.set(0, 0.0, (STREET_Z_START + STREET_Z_END) * 0.5);

  const mat = reflector.material as THREE.ShaderMaterial;
  mat.uniforms.tAsphalt.value = textures.asphalt.map;
  mat.uniforms.tPuddle.value = textures.puddleMask;
  mat.uniforms.uReflectStrength.value = 0.78;

  let storedStrength = 0.78;
  let isEnabled = true;

  return {
    mesh: reflector,
    update: (time: number) => {
      mat.uniforms.uTime.value = time;
    },
    setEnabled: (enabled: boolean) => {
      isEnabled = enabled;
      mat.uniforms.uReflectStrength.value = enabled ? storedStrength : 0.0;
    },
    setStrength: (strength: number) => {
      storedStrength = strength;
      mat.uniforms.uReflectStrength.value = isEnabled ? strength : 0.0;
    },
    dispose: () => {
      geo.dispose();
      reflector.dispose();
    },
  };
}
