export const STORAGE_KEY = "frontier-guilds-save-v1";

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

export function randomInt(min, max) {
  return Math.floor(randomRange(min, max + 1));
}

export function normalize(x, y) {
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

export function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function formatNumber(value) {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function capRecordValues(record = {}, allowedKeys = []) {
  return allowedKeys.reduce((accumulator, key) => {
    accumulator[key] = Math.max(0, Number(record[key] || 0));
    return accumulator;
  }, {});
}
