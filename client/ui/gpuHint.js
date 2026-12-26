// Told once per graphics card: the browser runs on the weak graphics of the laptop, or on none at all.
import { el, button } from './dom.js';

const KEY = 'bgn.gpuHint';
const HIGH = ['Ve Windows otevři ', 'Nastavení → Systém → Obrazovka → Grafika', '.'];

const TEXTS = {
  integrated: {
    title: 'Hra běží na slabší grafice',
    lead: (name) => `Prohlížeč teď používá ${name || 'úspornou grafiku'}. Jestli máš herní notebook, přepni ho na tu silnou:`,
    steps: [HIGH, ['Vyber svůj prohlížeč (Chrome, Edge…). Když tam není, přidej ho.'], ['Možnosti → ', 'Vysoký výkon', ' → Uložit.'], ['Prohlížeč ', 'úplně zavři', ' a otevři znovu.']],
    foot: 'Silnější grafiku nemáš? Nevadí, hra si obraz zjednoduší sama. Notebook měj v nabíječce.',
  },
  software: {
    title: 'Hra běží úplně bez grafické karty',
    lead: () => 'Takhle se bude hrozně sekat. V prohlížeči je vypnutá hardwarová akcelerace:',
    steps: [['Do řádku s adresou napiš ', 'chrome://settings/system', ' (v Edge ', 'edge://settings/system', ').'], ['Zapni ', 'Použít grafickou akceleraci, je-li k dispozici', '.'], ['Klikni na ', 'Znovu spustit', ' a otevři hru znovu.'], HIGH.with(0, 'Nepomohlo? Ve Windows ještě ').toSpliced(2, 1, ' dej prohlížeči Vysoký výkon.')],
    foot: 'Pomoct může i aktualizace ovladače grafiky.',
  },
};

/** gpu = {kind, name} from describeGpu(). */
export function createGpuHint(gpu) {
  const text = TEXTS[gpu?.kind], id = `${gpu?.kind}:${gpu?.name}`;
  if (!text) return null;
  try { if (localStorage.getItem(KEY) === id) return null; } catch { /* storage may be blocked */ }
  const node = el('div', 'gpu-hint', el('div', 'gpu-hint-card',
    el('h2', null, text.title),
    el('p', null, text.lead(gpu.name)),
    // Every second part of a step is what to look for.
    el('ol', null, ...text.steps.map((parts) => el('li', null, ...parts.map((part, i) => (i % 2 ? el('b', null, part) : part))))),
    el('p', 'gpu-hint-foot', text.foot),
    button('btn-primary btn-huge', 'Rozumím', () => {
      try { localStorage.setItem(KEY, id); } catch { /* told again next time */ }
      node.remove();
    }),
  ));
  return node;
}
