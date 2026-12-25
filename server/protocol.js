// Validation helpers for untrusted client messages. Each returns null (or NaN) for bad input.

export const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Finite number clamped to [lo, hi], else NaN. */
export function num(v, lo, hi) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return NaN;
  return v < lo ? lo : v > hi ? hi : v;
}

export const int = (v, lo, hi) => Math.round(num(v, lo, hi));

/** [x, y, z] of finite numbers clamped to +-lim, else null. */
export function vec(v, lim) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const x = num(v[0], -lim, lim), y = num(v[1], -lim, lim), z = num(v[2], -lim, lim);
  return x === x && y === y && z === z ? [x, y, z] : null;
}

/** Normalised direction, else null. */
export function dirVec(v) {
  const d = vec(v, 1000);
  if (!d) return null;
  const l = Math.hypot(d[0], d[1], d[2]);
  return l > 1e-6 ? [d[0] / l, d[1] / l, d[2] / l] : null;
}

/** Printable text without control characters, whitespace collapsed, at most max characters. */
export function text(v, max) {
  if (typeof v !== 'string') return '';
  const clean = v.slice(0, max * 8).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...clean].slice(0, max).join('').trim();
}

/** Own-property lookup, so ids like "constructor" never match. */
export const has = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key);

export const r2 = (x) => Math.round(x * 100) / 100;
export const rv = (v) => [r2(v[0]), r2(v[1]), r2(v[2])];

/** Refilling allowance: `rate` per second, at most `cap` saved up. Tolerates bunched-up packets. */
export function takeToken(bucket, now, rate, cap) {
  bucket.n = Math.min(cap, (bucket.n ?? cap) + (now - (bucket.at ?? now)) / 1000 * rate);
  bucket.at = now;
  if (bucket.n < 1) return false;
  bucket.n -= 1;
  return true;
}
