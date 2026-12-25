// Player settings persisted in localStorage, plus the player's name.

const KEY = 'bgn.settings';
const NAME_KEY = 'bgn.name';

const DEFAULTS = { sens: 1, volume: 0.7, fov: 90, quality: 'medium', invertY: false };
const RANGES = { sens: [0.2, 3], volume: [0, 1], fov: [70, 110] };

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
  if (['low', 'medium', 'high'].includes(stored.quality)) settings.quality = stored.quality;
  settings.invertY = stored.invertY === true;
  return settings;
}

export const saveSettings = (settings) => write(KEY, JSON.stringify(settings));
export const loadName = () => read(NAME_KEY) ?? '';
export const saveName = (name) => write(NAME_KEY, name);
export const SETTING_RANGES = RANGES;
