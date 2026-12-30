import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export interface PostPipeline {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  gradePass: ShaderPass;
  setBloom: (enabled: boolean, strength: number) => void;
  setColorGrading: (enabled: boolean, warmth: number) => void;
  update: (time: number) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uEnabled: { value: 1.0 },
    uWarmth: { value: 0.75 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uEnabled;
    uniform float uWarmth;
    varying vec2 vUv;

    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      if (uEnabled > 0.5) {
        // ACES-like filmic tone curve
        col = acesFilm(col * 1.12);

        // Luminance for split-toning
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 shadowTint = vec3(0.03, 0.11, 0.19);   // cold teal-blue shadows
        vec3 highlightTint = vec3(0.18, 0.11, 0.02); // warm amber highlights

        float shadowMask = 1.0 - smoothstep(0.04, 0.48, luma);
        float highlightMask = smoothstep(0.32, 0.92, luma);

        col += shadowTint * shadowMask * 0.55;
        col += highlightTint * highlightMask * (0.45 + 0.55 * uWarmth);

        // Subtle S-curve contrast
        col = mix(col, smoothstep(0.0, 1.0, col), 0.24);

        // Cinematic vignette
        vec2 centered = vUv - 0.5;
        float vig = 1.0 - dot(centered, centered) * 0.85;
        col *= clamp(vig, 0.45, 1.0);

        // Subtle moving film grain
        float grain = (hash(vUv * 920.0 + fract(uTime * 1.37)) - 0.5) * 0.028;
        col += grain;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
    }
  `,
};

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): PostPipeline {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.72, 0.52, 0.82);
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(CinematicGradeShader);
  composer.addPass(gradePass);

  return {
    composer,
    bloomPass,
    gradePass,
    setBloom: (enabled: boolean, strength: number) => {
      bloomPass.enabled = enabled;
      bloomPass.strength = enabled ? strength : 0;
    },
    setColorGrading: (enabled: boolean, warmth: number) => {
      gradePass.uniforms.uEnabled.value = enabled ? 1.0 : 0.0;
      gradePass.uniforms.uWarmth.value = warmth;
    },
    update: (time: number) => {
      gradePass.uniforms.uTime.value = time;
    },
    resize: (w: number, h: number) => {
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    },
    dispose: () => {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}
