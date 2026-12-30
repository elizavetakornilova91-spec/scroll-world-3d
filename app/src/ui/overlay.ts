import type { EffectState, WorldSection } from '../types';

export interface OverlayController {
  updateProgress: (progress: number, fps: number, instances: number) => void;
  dispose: () => void;
}

export function mountWorldOverlay(
  container: HTMLElement,
  sections: WorldSection[],
  effects: EffectState,
  onEffectChange: (next: EffectState) => void,
  onNavigate: (progress: number) => void,
): OverlayController {
  container.innerHTML = '';

  // Top progress bar (scroll-world style)
  const progressBar = document.createElement('div');
  progressBar.className = 'sw-progress';
  const progressFill = document.createElement('span');
  progressBar.appendChild(progressFill);
  container.appendChild(progressBar);

  // Top navigation bar
  const topbar = document.createElement('header');
  topbar.className = 'sw-topbar';

  const brand = document.createElement('a');
  brand.className = 'sw-brand';
  brand.href = '#';
  brand.innerHTML = '<span class="sw-brand__mark"></span><span class="sw-brand__name">SCROLL-WORLD 3D</span>';
  brand.addEventListener('click', (e) => {
    e.preventDefault();
    onNavigate(0);
  });
  topbar.appendChild(brand);

  const nav = document.createElement('nav');
  nav.className = 'sw-nav';
  const navButtons: HTMLButtonElement[] = [];

  for (const s of sections) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sw-nav__btn';
    btn.textContent = `${s.index} ${s.label}`;
    btn.addEventListener('click', () => onNavigate(s.progress));
    nav.appendChild(btn);
    navButtons.push(btn);
  }
  topbar.appendChild(nav);

  const stats = document.createElement('div');
  stats.className = 'sw-stats';
  const statsInstances = document.createElement('span');
  const statsFps = document.createElement('span');
  stats.appendChild(statsInstances);
  stats.appendChild(statsFps);
  topbar.appendChild(stats);

  container.appendChild(topbar);

  // Chapter copy card (switches smoothly as you scroll through the 6 zones)
  const card = document.createElement('aside');
  card.className = 'sw-card';
  const cardEyebrow = document.createElement('div');
  cardEyebrow.className = 'sw-card__eyebrow';
  const cardTitle = document.createElement('h1');
  cardTitle.className = 'sw-card__title';
  const cardBody = document.createElement('p');
  cardBody.className = 'sw-card__body';
  const cardTags = document.createElement('div');
  cardTags.className = 'sw-card__tags';
  card.append(cardEyebrow, cardTitle, cardBody, cardTags);
  container.appendChild(card);

  // Collapsible live FX controls panel
  const panel = document.createElement('div');
  panel.className = 'sw-panel';

  const panelHeader = document.createElement('button');
  panelHeader.type = 'button';
  panelHeader.className = 'sw-panel__toggle';
  panelHeader.textContent = 'FX Panel (6 systems)';
  panel.appendChild(panelHeader);

  const panelBody = document.createElement('div');
  panelBody.className = 'sw-panel__body';
  panel.appendChild(panelBody);

  panelHeader.addEventListener('click', () => {
    panel.classList.toggle('is-open');
  });

  const addToggle = (label: string, key: keyof EffectState): void => {
    const row = document.createElement('label');
    row.className = 'sw-ctrl';
    const text = document.createElement('span');
    text.textContent = label;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = Boolean(effects[key]);
    input.addEventListener('change', () => {
      onEffectChange({ ...effects, [key]: input.checked });
    });
    row.append(text, input);
    panelBody.appendChild(row);
  };

  const addSlider = (
    label: string,
    key: keyof EffectState,
    min: number,
    max: number,
    step: number,
  ): void => {
    const row = document.createElement('label');
    row.className = 'sw-ctrl sw-ctrl--slider';
    const top = document.createElement('div');
    top.className = 'sw-ctrl__top';
    const text = document.createElement('span');
    text.textContent = label;
    const val = document.createElement('span');
    val.className = 'sw-ctrl__val';
    val.textContent = Number(effects[key]).toFixed(2);
    top.append(text, val);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(effects[key]);
    input.addEventListener('input', () => {
      const num = Number(input.value);
      val.textContent = num.toFixed(2);
      onEffectChange({ ...effects, [key]: num });
    });
    row.append(top, input);
    panelBody.appendChild(row);
  };

  addSlider('1. Instancing density', 'instancingDensity', 0.3, 1.0, 0.05);
  addSlider('2. PBR relief (normal/bump)', 'pbrStrength', 0.0, 1.6, 0.05);
  addToggle('3. Planar reflections', 'reflectionsEnabled');
  addSlider('   Road reflection strength', 'reflectionStrength', 0.0, 1.0, 0.05);
  addToggle('4. Emissive bloom', 'bloomEnabled');
  addSlider('   Bloom intensity', 'bloomStrength', 0.0, 1.6, 0.05);
  addToggle('5. Volumetric light', 'volumetricsEnabled');
  addSlider('   Light beam intensity', 'volumetricStrength', 0.0, 1.6, 0.05);
  addToggle('   Rain', 'rainEnabled');
  addToggle('6. Cinematic color grading', 'colorGradingEnabled');
  addSlider('   Highlight warmth', 'gradeWarmth', 0.0, 1.0, 0.05);
  addToggle('Auto camera drift', 'autoDrift');

  container.appendChild(panel);

  // Scroll hint
  const hint = document.createElement('div');
  hint.className = 'sw-hint';
  hint.textContent = 'scroll to fly down the street ↓';
  container.appendChild(hint);

  let activeIndex = -1;

  const updateProgress = (progress: number, fps: number, instances: number): void => {
    progressFill.style.transform = `scaleX(${Math.max(0.01, progress).toFixed(4)})`;
    statsInstances.textContent = `${instances.toLocaleString('en-US')} instances`;
    statsFps.textContent = `${Math.round(fps)} FPS`;

    hint.style.opacity = progress < 0.04 ? '1' : '0';

    let nearestIdx = 0;
    let nearestDist = Infinity;
    sections.forEach((s, idx) => {
      const dist = Math.abs(progress - s.progress);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = idx;
      }
    });

    if (nearestIdx !== activeIndex) {
      activeIndex = nearestIdx;
      const section = sections[activeIndex];
      document.documentElement.style.setProperty('--sw-accent', section.accent);
      cardEyebrow.textContent = section.eyebrow;
      cardTitle.textContent = section.title;
      cardBody.textContent = section.body;
      cardTags.innerHTML = '';
      for (const tag of section.tags) {
        const chip = document.createElement('span');
        chip.className = 'sw-tag';
        chip.textContent = tag;
        cardTags.appendChild(chip);
      }

      navButtons.forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === activeIndex);
      });
    }
  };

  return {
    updateProgress,
    dispose: () => {
      container.innerHTML = '';
    },
  };
}
