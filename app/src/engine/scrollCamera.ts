import * as THREE from 'three';

export interface ScrollCameraController {
  getProgress: () => number;
  scrollToProgress: (p: number) => void;
  update: (camera: THREE.PerspectiveCamera, dt: number, time: number, autoDrift: boolean) => number;
  dispose: () => void;
}

export function createScrollCamera(): ScrollCameraController {
  // Smooth continuous flight through all 9 chapters of rainy night New York
  const positionCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 12.5, 22.0),     // 01: wide establishing view
      new THREE.Vector3(-4.2, 5.4, -2.0),     // 02: close to brick & concrete PBR facade
      new THREE.Vector3(0.4, 1.85, -36.0),    // 03: low grazing angle over wet mirror puddles
      new THREE.Vector3(3.6, 3.8, -74.0),     // 04: neon signs, glowing windows & headlights
      new THREE.Vector3(-2.6, 4.1, -112.0),   // 05: under volumetric streetlamp shafts
      new THREE.Vector3(0.0, 5.2, -148.0),    // 06: cinematic color-graded Midtown corridor
      new THREE.Vector3(-2.8, 3.1, -184.0),   // 07: steaming manhole vents, yellow cabs & crosswalk
      new THREE.Vector3(3.2, 4.6, -228.0),    // 08: towering Times Square Broadway billboards
      new THREE.Vector3(0.0, 22.0, -276.0),   // 09: ascending into the Midtown skyline finale
    ],
    false,
    'catmullrom',
    0.45,
  );

  const lookCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.0, 4.5, -24.0),
      new THREE.Vector3(-8.5, 4.2, -22.0),
      new THREE.Vector3(0.0, 1.2, -82.0),
      new THREE.Vector3(4.5, 4.5, -112.0),
      new THREE.Vector3(1.5, 3.8, -148.0),
      new THREE.Vector3(0.0, 4.2, -196.0),
      new THREE.Vector3(1.5, 3.2, -224.0),
      new THREE.Vector3(-1.5, 8.8, -268.0),
      new THREE.Vector3(0.0, 18.0, -355.0),
    ],
    false,
    'catmullrom',
    0.45,
  );

  let targetProgress = 0;
  let currentProgress = 0;
  let pointerX = 0;
  let pointerY = 0;

  const readScroll = (): number => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return Math.max(0, Math.min(1, window.scrollY / maxScroll));
  };

  const onScroll = (): void => {
    targetProgress = readScroll();
  };

  const onPointerMove = (e: PointerEvent): void => {
    pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  targetProgress = readScroll();
  currentProgress = targetProgress;

  const posOut = new THREE.Vector3();
  const lookOut = new THREE.Vector3();

  return {
    getProgress: () => currentProgress,
    scrollToProgress: (p: number) => {
      const clamped = Math.max(0, Math.min(1, p));
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({ top: clamped * maxScroll, behavior: 'smooth' });
    },
    update: (camera: THREE.PerspectiveCamera, dt: number, time: number, autoDrift: boolean): number => {
      if (autoDrift) {
        targetProgress = (targetProgress + dt * 0.032) % 1;
      }

      const damping = 1 - Math.exp(-5.5 * dt);
      currentProgress += (targetProgress - currentProgress) * damping;

      positionCurve.getPointAt(currentProgress, posOut);
      lookCurve.getPointAt(currentProgress, lookOut);

      // Subtle handheld breathing + pointer parallax
      const swayX = Math.sin(time * 0.7) * 0.14 + pointerX * 0.65;
      const swayY = Math.cos(time * 0.9) * 0.08 - pointerY * 0.35;

      camera.position.set(posOut.x + swayX, Math.max(1.15, posOut.y + swayY), posOut.z);
      camera.lookAt(lookOut.x + pointerX * 1.1, lookOut.y - pointerY * 0.4, lookOut.z);

      return currentProgress;
    },
    dispose: () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
    },
  };
}
