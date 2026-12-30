export interface EffectState {
  instancingDensity: number; // 0.35 .. 1.0
  pbrStrength: number; // 0 .. 1.5
  reflectionsEnabled: boolean;
  reflectionStrength: number; // 0 .. 1.0
  bloomEnabled: boolean;
  bloomStrength: number; // 0 .. 1.8
  volumetricsEnabled: boolean;
  volumetricStrength: number; // 0 .. 1.6
  rainEnabled: boolean;
  colorGradingEnabled: boolean;
  gradeWarmth: number; // 0 .. 1.0
  autoDrift: boolean;
}

export interface WorldSection {
  id: string;
  index: string;
  label: string;
  accent: string;
  eyebrow: string;
  title: string;
  body: string;
  tags: string[];
  progress: number; // 0..1 focal scroll position
}

export const DEFAULT_EFFECTS: EffectState = {
  instancingDensity: 1.0,
  pbrStrength: 1.15,
  reflectionsEnabled: true,
  reflectionStrength: 0.78,
  bloomEnabled: true,
  bloomStrength: 0.72,
  volumetricsEnabled: true,
  volumetricStrength: 1.0,
  rainEnabled: true,
  colorGradingEnabled: true,
  gradeWarmth: 0.75,
  autoDrift: false,
};

export const WORLD_SECTIONS: WorldSection[] = [
  {
    id: 'instancing',
    index: '01',
    label: 'Instancing',
    accent: '#63d2ff',
    eyebrow: '01 · Procedural Instancing',
    title: 'A street built from thousands of copies.',
    body: 'Facades, windows, AC units, fire escapes, curbs, streetlights, and cabs are assembled with THREE.InstancedMesh — thousands of details in minimal draw calls.',
    tags: ['InstancedMesh', '4,000+ details', 'PRNG seed'],
    progress: 0.03,
  },
  {
    id: 'pbr',
    index: '02',
    label: 'PBR Textures',
    accent: '#e89d58',
    eyebrow: '02 · Procedural PBR',
    title: 'Brick, concrete, and scratched paint.',
    body: 'Every albedo, normal, bump, and roughness map is generated live on canvas with zero external assets: mortar depth, wet concrete, and clearcoat wear.',
    tags: ['Normal / Bump', 'Roughness Map', 'Canvas PBR'],
    progress: 0.14,
  },
  {
    id: 'reflections',
    index: '03',
    label: 'Reflections',
    accent: '#5ce1e6',
    eyebrow: '03 · Planar Reflections',
    title: 'The wet avenue turns into a mirror.',
    body: 'A custom planar Reflector blends real-time avenue reflections with a puddle mask and animated rain ripples, amplifying neon and yellow cabs on asphalt.',
    tags: ['Planar Reflector', 'Puddles', 'Rain Ripples'],
    progress: 0.27,
  },
  {
    id: 'bloom',
    index: '04',
    label: 'Bloom',
    accent: '#ff7b54',
    eyebrow: '04 · Emissive Bloom',
    title: 'Windows, signs, and headlights ignite.',
    body: 'HDR emissive materials pass through a selective UnrealBloomPass threshold — producing soft halos without blowing out surrounding geometry.',
    tags: ['UnrealBloomPass', 'HDR Emissive', 'Neon'],
    progress: 0.39,
  },
  {
    id: 'volumetrics',
    index: '05',
    label: 'Volumetrics',
    accent: '#ffd166',
    eyebrow: '05 · Volumetric Shafts',
    title: 'Streetlamp beams cut through the rain.',
    body: 'Soft GLSL light cones with angular and vertical falloff slice through dense animated rain streaks beneath every streetlamp.',
    tags: ['GLSL Shader', 'Light Cones', 'Heavy Rain'],
    progress: 0.51,
  },
  {
    id: 'grading',
    index: '06',
    label: 'Color Grading',
    accent: '#a78bfa',
    eyebrow: '06 · Cinematic Grade',
    title: 'Cool shadows, warm light, filmic look.',
    body: 'The final ShaderPass applies split-toning (cool cyan-blue shadows, warm amber highlights), ACES-like tone mapping, vignette, and subtle film grain.',
    tags: ['Split Toning', 'ACES Curve', 'Film Grain'],
    progress: 0.63,
  },
  {
    id: 'midtown',
    index: '07',
    label: 'Midtown Steam',
    accent: '#7ce8ff',
    eyebrow: '07 · Rainy Manhattan',
    title: 'Yellow cabs, fire escapes, and rising steam.',
    body: 'Continue deeper down the avenue past steaming manhole vents, rooftop water towers, cast-iron fire escapes, and glowing crosswalk intersections.',
    tags: ['Yellow Cabs', 'Steam Vents', 'Fire Escapes'],
    progress: 0.75,
  },
  {
    id: 'timessquare',
    index: '08',
    label: 'Times Square',
    accent: '#ff5d8f',
    eyebrow: '08 · Broadway Corridor',
    title: 'Towering billboards soak the wet asphalt.',
    body: 'Oversized neon displays for Broadway, Jazz clubs, Subways, and Midnight Diners flood the canyon with layered cyan, magenta, and amber reflections.',
    tags: ['Billboards', 'Crosswalk', 'Traffic Lights'],
    progress: 0.87,
  },
  {
    id: 'skyline',
    index: '09',
    label: 'Skyline',
    accent: '#ffb347',
    eyebrow: '09 · New York Finale',
    title: 'Rising into the rain-soaked skyline.',
    body: 'The camera ascends above Midtown skyscrapers crowned with red aviation beacons, revealing the full illuminated corridor stretching into the storm.',
    tags: ['Skyscrapers', 'Aviation Beacons', 'Midtown Vista'],
    progress: 0.98,
  },
];
