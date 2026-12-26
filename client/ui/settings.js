// Player settings persisted in localStorage, plus the player's name. Old v1 keys remain fully compatible.

const KEY = 'bgn.settings';
const NAME_KEY = 'bgn.name';

export const QUALITY_LEVELS = ['auto', 'low', 'medium', 'high', 'ultra'];

export const CROSSHAIR_COLORS = [
  ['#f6e7c4', 'Krémová'],
  ['#ffffff', 'Bílá'],
  ['#7dff5b', 'Zelená'],
  ['#ffd23f', 'Žlutá'],
  ['#ff5a5f', 'Červená'],
  ['#4de3ff', 'Tyrkysová'],
];

const DEFAULTS = {
  quality: 'auto',
  fov: 90,
  sens: 0.6,           // about 15 cm for a full turn with a mouse of 800 dpi
  aimSens: 0.8,
  volume: 0.7,
  music: 0.35,
  invertY: false,
  toggleAim: false,
  toggleCrouch: false,
  reduceShake: false,
  limitFps: false,
  dmgNumbers: true,
  replay: true,        // the decisive moment again after a round
  crosshairColor: '#f6e7c4',
  crosshairSize: 1,
};

const RANGES = {
  fov: [70, 110],
  sens: [0.05, 3],
  aimSens: [0.2, 2],
  volume: [0, 1],
  music: [0, 1],
  crosshairSize: [0.6, 2],
};

const BOOLS = ['invertY', 'toggleAim', 'toggleCrouch', 'reduceShake', 'limitFps', 'dmgNumbers', 'replay'];
const HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage can be blocked in private windows
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not persisting is acceptable.
  }
}

export function loadSettings() {
  const settings = { ...DEFAULTS };
  let stored = {};
  try {
    stored = JSON.parse(read(KEY)) ?? {};
  } catch {
    stored = {};
  }
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    if (Number.isFinite(stored[key])) settings[key] = Math.min(max, Math.max(min, stored[key]));
  }
  if (QUALITY_LEVELS.includes(stored.quality)) settings.quality = stored.quality;
  for (const key of BOOLS) {
    if (typeof stored[key] === 'boolean') settings[key] = stored[key];
  }
  if (typeof stored.crosshairColor === 'string' && HEX_COLOR.test(stored.crosshairColor)) {
    settings.crosshairColor = stored.crosshairColor;
  }
  return settings;
}

export const saveSettings = (settings) => write(KEY, JSON.stringify(settings));
export const loadName = () => read(NAME_KEY) ?? '';
export const saveName = (name) => write(NAME_KEY, name);
export const SETTING_RANGES = RANGES;
export const SETTING_DEFAULTS = DEFAULTS;
