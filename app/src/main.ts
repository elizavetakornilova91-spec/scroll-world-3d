import * as THREE from 'three';
import { createScrollCamera } from './engine/scrollCamera';
import { DEFAULT_EFFECTS, WORLD_SECTIONS, type EffectState } from './types';
import { mountWorldOverlay } from './ui/overlay';
import { createPostPipeline } from './world/postprocessing';
import { createWetRoadReflections } from './world/reflections';
import { buildInstancedStreet } from './world/street';
import { createStreetTextures } from './world/textures';
import { createVolumetricsAndRain } from './world/volumetrics';
import './styles.css';

function init(): void {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('world-ui');
  if (!canvas || !uiRoot) {
    throw new Error('Required DOM elements #scene-canvas or #world-ui are missing');
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // Handled in custom ACES cinematic grade pass

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060b14);
  scene.fog = new THREE.FogExp2(0x08101c, 0.0115);

  const camera = new THREE.PerspectiveCamera(
    52,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    260,
  );

  // Night cool-shadow ambient + warm accent key light
  const hemiLight = new THREE.HemisphereLight(0x3a6a9c, 0x1e1612, 0.72);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x6fa8e8, 0.9);
  moonLight.position.set(-24, 48, 18);
  scene.add(moonLight);

  // Distant neon city horizon glow backdrop
  const skyDomeGeo = new THREE.SphereGeometry(190, 24, 16);
  const skyDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x04070f) },
      uMid: { value: new THREE.Color(0x0c1a2e) },
      uHorizon: { value: new THREE.Color(0x1f283a) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
        col = mix(col, uTop, smoothstep(0.25, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  scene.add(skyDome);

  // Build world systems (1..6)
  const textures = createStreetTextures();
  const street = buildInstancedStreet(textures);
  scene.add(street.group);

  const wetRoad = createWetRoadReflections(textures);
  scene.add(wetRoad.mesh);

  const volumetrics = createVolumetricsAndRain(street.lampPositions);
  scene.add(volumetrics.group);

  const post = createPostPipeline(renderer, scene, camera, window.innerWidth, window.innerHeight);
  const scrollCamera = createScrollCamera();

  let effectState: EffectState = { ...DEFAULT_EFFECTS };

  const applyEffects = (next: EffectState): void => {
    effectState = next;
    street.setDensity(next.instancingDensity);
    street.setPBRStrength(next.pbrStrength);
    street.setBloomEmissive(next.bloomEnabled);
    wetRoad.setEnabled(next.reflectionsEnabled);
    wetRoad.setStrength(next.reflectionStrength);
    post.setBloom(next.bloomEnabled, next.bloomStrength);
    volumetrics.setVolumetricsEnabled(next.volumetricsEnabled);
    volumetrics.setVolumetricStrength(next.volumetricStrength);
    volumetrics.setRainEnabled(next.rainEnabled);
    post.setColorGrading(next.colorGradingEnabled, next.gradeWarmth);
  };
  applyEffects(effectState);

  const overlay = mountWorldOverlay(
    uiRoot,
    WORLD_SECTIONS,
    effectState,
    applyEffects,
    (p) => scrollCamera.scrollToProgress(p),
  );

  const onResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    post.resize(w, h);
  };
  window.addEventListener('resize', onResize);

  let rafId = 0;
  let lastTime = performance.now();
  let fpsSmooth = 60;

  const animate = (now: number): void => {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
    lastTime = now;
    const time = now * 0.001;

    const instFps = 1 / dt;
    fpsSmooth = fpsSmooth * 0.9 + instFps * 0.1;

    const progress = scrollCamera.update(camera, dt, time, effectState.autoDrift);
    street.update(time, dt);
    wetRoad.update(time);
    volumetrics.update(time, dt);
    post.update(time);

    post.composer.render();
    overlay.updateProgress(progress, fpsSmooth, street.totalInstances);
  };

  rafId = requestAnimationFrame(animate);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    overlay.dispose();
    scrollCamera.dispose();
    post.dispose();
    volumetrics.dispose();
    wetRoad.dispose();
    street.dispose();
    textures.dispose();
    skyDomeGeo.dispose();
    skyDomeMat.dispose();
    renderer.dispose();
  });
}

init();
