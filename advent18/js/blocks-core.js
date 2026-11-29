export const DIRECTIONS = Object.freeze(['N', 'E', 'S', 'W']);
const DX = Object.freeze([0, 1, 0, -1]);
const DY = Object.freeze([-1, 0, 1, 0]);
const FALLBACK_SEED = 0x6d2b79f5;

export function rowsToGrid(rows) {
  const size = rows.length;
  if (!size || rows.some((row) => row.length !== size || /[^01]/.test(row))) {
    throw new Error('Grid must be a non-empty square of 0/1 rows.');
  }
  return Uint8Array.from(rows.join(''), Number);
}

export function cloneGrid(grid) {
  return new Uint8Array(grid);
}

export function normalizeKey(value) {
  const key = String(value ?? '').normalize('NFKC').trim().toUpperCase();
  if (!key || [...key].length > 64) throw new RangeError('ILLEGAL QUANTITY');
  return key;
}

export function keySeed(value) {
  const bytes = new TextEncoder().encode(normalizeKey(value));
  let hash = 0x811c9dc5;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b);
  hash ^= hash >>> 16;
  return (hash >>> 0) || FALLBACK_SEED;
}

export function nextKeyWord(state) {
  let value = state >>> 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  return value >>> 0;
}

export function normalizeConfig(config, size, maxSteps = 8192) {
  const startX = Number.parseInt(config.startX, 10);
  const startY = Number.parseInt(config.startY, 10);
  const heading = String(config.heading || '').toUpperCase();
  const whiteRule = String(config.whiteRule || '').toUpperCase();
  const blackRule = String(config.blackRule || '').toUpperCase();
  const steps = Number.parseInt(config.steps, 10);
  const key = normalizeKey(config.key);

  if (!Number.isInteger(startX) || startX < 1 || startX > size ||
      !Number.isInteger(startY) || startY < 1 || startY > size ||
      !DIRECTIONS.includes(heading) ||
      !['L', 'R'].includes(whiteRule) ||
      !['L', 'R'].includes(blackRule) ||
      !Number.isInteger(steps) || steps < 1 || steps > maxSteps) {
    throw new RangeError('ILLEGAL QUANTITY');
  }

  return { startX, startY, heading, whiteRule, blackRule, steps, key };
}

export function createMachine(grid, size, config) {
  if (!(grid instanceof Uint8Array) || grid.length !== size * size) {
    throw new Error('Grid size mismatch.');
  }
  const cfg = normalizeConfig(config, size);
  return {
    grid,
    size,
    x: cfg.startX - 1,
    y: cfg.startY - 1,
    direction: DIRECTIONS.indexOf(cfg.heading),
    whiteRule: cfg.whiteRule,
    blackRule: cfg.blackRule,
    keyState: keySeed(cfg.key),
    requestedSteps: cfg.steps,
    completedSteps: 0,
  };
}

export function stepMachine(machine) {
  if (machine.completedSteps >= machine.requestedSteps) return false;
  machine.keyState = nextKeyWord(machine.keyState);
  const index = machine.y * machine.size + machine.x;
  const oldColor = machine.grid[index];
  machine.grid[index] = oldColor ^ 1;
  const rule = oldColor === 0 ? machine.whiteRule : machine.blackRule;
  const keyedInversion = (machine.keyState >>> 31) & 1;
  const turnRight = (rule === 'R') !== Boolean(keyedInversion);
  machine.direction = (machine.direction + (turnRight ? 1 : 3)) & 3;
  machine.x = (machine.x + DX[machine.direction] + machine.size) % machine.size;
  machine.y = (machine.y + DY[machine.direction] + machine.size) % machine.size;
  machine.completedSteps += 1;
  return true;
}

export function runMachine(grid, size, config) {
  const machine = createMachine(grid, size, config);
  while (stepMachine(machine)) { /* deterministic */ }
  return machine;
}
