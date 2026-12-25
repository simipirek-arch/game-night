// Pause menu: settings, controls overview, resume and leave.
import { el, button, setText } from './dom.js';
import { controlsList } from './controls.js';
import { saveSettings, SETTING_RANGES } from './settings.js';

const QUALITY = [['low', 'Nízká'], ['medium', 'Střední'], ['high', 'Vysoká']];

export function createPause(settings, emit, close) {
  const change = (key, value) => {
    settings[key] = value;
    saveSettings(settings);
    emit('setting', { key, value });
  };

  function slider(key, label, step, format) {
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
    });
    input.addEventListener('pointerup', () => input.blur());
    return el('label', 'setting-line', el('span', null, label), input, output);
  }

  const qualityButtons = QUALITY.map(([id, label]) => {
    const node = button('btn-choice', label, () => {
      change('quality', id);
      paint();
    });
    return { id, node };
  });
  const paint = () => {
    for (const q of qualityButtons) q.node.classList.toggle('selected', q.id === settings.quality);
  };
  paint();

  const invert = el('input', 'checkbox');
  invert.type = 'checkbox';
  invert.checked = settings.invertY;
  invert.addEventListener('change', () => {
    change('invertY', invert.checked);
    invert.blur();
  });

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
        slider('sens', 'Citlivost myši', 0.05, (v) => v.toFixed(2)),
        slider('fov', 'Zorné pole (FOV)', 1, (v) => `${v}°`),
        slider('volume', 'Hlasitost', 0.05, (v) => `${Math.round(v * 100)} %`),
        el('div', 'setting-line', el('span', null, 'Kvalita grafiky'), el('div', 'choices', ...qualityButtons.map((q) => q.node))),
        el('label', 'setting-line', el('span', null, 'Obrácená osa Y'), invert),
        button('btn-primary btn-huge', 'Zpátky do lovu', () => {
          close();
          emit('resume');
        }),
        leave,
      ),
      el('div', 'pause-controls', el('h2', null, 'Ovládání'), controlsList()),
    ),
  );
  node.hidden = true;
  return { node };
}
