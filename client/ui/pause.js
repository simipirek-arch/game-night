// Pause menu: tabbed v2 settings (video/audio, mouse/controls, crosshair/HUD), live crosshair preview, controls overview, resume and leave.
import { el, button, setText, setShown, setClass, setVar } from './dom.js';
import { controlsList } from './controls.js';
import { CROSSHAIR_COLORS, saveSettings, SETTING_RANGES } from './settings.js';

const QUALITY = [
  ['auto', 'Auto'],
  ['low', 'Nízká'],
  ['medium', 'Střední'],
  ['high', 'Vysoká'],
  ['ultra', 'Ultra'],
];

export function createPause(settings, emit, close) {
  const change = (key, value) => {
    settings[key] = value;
    saveSettings(settings);
    emit('setting', { key, value });
  };

  function slider(key, label, step, format, onChange) {
    const input = el('input', 'slider');
    const output = el('output');
    [input.type, input.step] = ['range', step];
    [input.min, input.max] = SETTING_RANGES[key];
    input.value = settings[key];
    setText(output, format(settings[key]));
    input.addEventListener('input', () => {
      const value = Number(input.value);
      setText(output, format(value));
      change(key, value);
      onChange?.(value);
    });
    input.addEventListener('pointerup', () => input.blur());
    return el('label', 'setting-line', el('span', null, label), input, output);
  }

  function toggle(key, label) {
    const input = el('input', 'checkbox');
    input.type = 'checkbox';
    input.checked = !!settings[key];
    input.addEventListener('change', () => {
      change(key, input.checked);
      input.blur();
    });
    return el('label', 'setting-line setting-toggle', el('span', null, label), input);
  }

  const qualityButtons = QUALITY.map(([id, label]) => {
    const node = button('btn-choice', label, () => {
      change('quality', id);
      paintQuality();
    });
    return { id, node };
  });
  const paintQuality = () => {
    for (const q of qualityButtons) q.node.classList.toggle('selected', q.id === settings.quality);
  };
  paintQuality();

  // Crosshair colour swatches + live preview over snow & jungle split background
  const previewCross = el('div', 'ch-preview-cross',
    el('i', 'arm arm-up'), el('i', 'arm arm-down'), el('i', 'arm arm-left'), el('i', 'arm arm-right'), el('i', 'dot'));
  const paintPreview = () => {
    setVar(previewCross, '--ch-color', settings.crosshairColor);
    setVar(previewCross, '--ch-scale', settings.crosshairSize.toFixed(2));
  };
  paintPreview();

  const colorButtons = CROSSHAIR_COLORS.map(([hex, label]) => {
    const node = button('btn-swatch', '', () => {
      change('crosshairColor', hex);
      paintColors();
      paintPreview();
    });
    node.style.setProperty('--swatch', hex);
    node.title = label;
    node.setAttribute('aria-label', label);
    return { hex, node };
  });
  const paintColors = () => {
    for (const c of colorButtons) c.node.classList.toggle('selected', c.hex.toLowerCase() === settings.crosshairColor.toLowerCase());
  };
  paintColors();

  // Three compact setting panes so everything fits cleanly at 1280x720 with zero scrolling
  const panes = [
    {
      label: 'Obraz & Zvuk',
      node: el('div', 'pause-pane',
        el('div', 'setting-line setting-quality',
          el('span', null, 'Kvalita grafiky'),
          el('div', 'choices', ...qualityButtons.map((q) => q.node))),
        slider('fov', 'Zorné pole (FOV)', 1, (v) => `${v}°`),
        slider('volume', 'Hlasitost', 0.05, (v) => `${Math.round(v * 100)} %`),
        slider('music', 'Hudba', 0.05, (v) => `${Math.round(v * 100)} %`),
        toggle('reduceShake', 'Omezit třes kamery'),
        toggle('limitFps', 'Šetřit výkon (60 fps)'),
        toggle('replay', 'Záznam rozhodující trefy po kole'),
      ),
    },
    {
      label: 'Myš & Pohyb',
      node: el('div', 'pause-pane',
        slider('sens', 'Citlivost myši', 0.05, (v) => v.toFixed(2)),
        slider('aimSens', 'Citlivost při míření', 0.05, (v) => `${Math.round(v * 100)} %`),
        toggle('invertY', 'Obrácená osa Y'),
        toggle('toggleAim', 'Míření přepínáním (klik)'),
        toggle('toggleCrouch', 'Přikrčení přepínáním (C)'),
      ),
    },
    {
      label: 'Zaměřovač & HUD',
      node: el('div', 'pause-pane',
        toggle('dmgNumbers', 'Čísla poškození'),
        el('div', 'setting-line',
          el('span', null, 'Barva zaměřovače'),
          el('div', 'swatches', ...colorButtons.map((c) => c.node))),
        slider('crosshairSize', 'Velikost zaměřovače', 0.1, (v) => `${Math.round(v * 100)} %`, paintPreview),
        el('div', 'ch-preview',
          el('span', 'ch-preview-side ch-snow', 'Sníh'),
          el('span', 'ch-preview-side ch-jungle', 'Prales'),
          previewCross,
        ),
      ),
    },
  ];

  let activeTab = 0;
  const tabButtons = panes.map((pane, idx) => button('pause-tab', pane.label, () => selectTab(idx)));
  function selectTab(idx) {
    activeTab = idx;
    tabButtons.forEach((btn, i) => setClass(btn, 'active', i === activeTab));
    panes.forEach((pane, i) => setShown(pane.node, i === activeTab));
  }
  selectTab(0);

  // A single stray click must not throw anybody out of the match.
  let armed = 0;
  const disarm = () => { clearTimeout(armed); armed = 0; setText(leave, 'Opustit hru'); };
  const leave = button('btn-ghost', '', () => {
    if (armed) { disarm(); emit('leave'); return; }
    setText(leave, 'Opravdu odejít? Klikni znovu');
    armed = setTimeout(disarm, 3000);
  });
  disarm();

  const node = el('div', 'modal pause',
    el('div', 'pause-window',
      el('div', 'pause-settings',
        el('h2', null, 'Pauza'),
        el('div', 'pause-tabs', ...tabButtons),
        ...panes.map((p) => p.node),
        el('div', 'pause-actions',
          button('btn-primary btn-huge', 'Zpátky do lovu', () => {
            close();
            emit('resume');
          }),
          leave,
        ),
      ),
      el('div', 'pause-controls', el('h2', null, 'Ovládání'), controlsList()),
    ),
  );
  node.hidden = true;
  return { node };
}
