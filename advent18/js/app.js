import { GRID_SIZE, INITIAL_GRID_ROWS } from './initial-grid.js';
import { rowsToGrid, cloneGrid, createMachine, stepMachine } from './blocks-core.js';
import { C64Shell } from './c64.js';
import { initializeSpectralCache } from './signal-lab.js';

const $ = (selector) => document.querySelector(selector);
const gate = $('#gate');
const c64 = $('#c64');
const gateForm = $('#gate-form');
const gateInput = $('#step-answer');
const gateMessage = $('#gate-message');
const terminalPanel = $('#terminal-panel');
const blocksPanel = $('#blocks-panel');
const terminalOutput = $('#terminal-output');
const commandInput = $('#command-input');
const commandForm = $('#command-form');
const canvas = $('#grid');
const ctx = canvas.getContext('2d', { alpha: false });
const status = $('#blocks-status');
const resetButton = $('#reset-blocks');
const exitButton = $('#exit-blocks');
const blocksForm = $('#blocks-form');
const initialGrid = rowsToGrid(INITIAL_GRID_ROWS);
const gateModes = Object.freeze({
  a68b412c4282555f15546cf6e1fc42893b7e07f271557ceb021821098dd66c1b: 'OPEN',
  '94f8607915dff25f013e45fc0642fb9830b0fb25ab0ab46d477eaf1061def379': 'DETOUR'
});
let workingGrid = cloneGrid(initialGrid);
let gridState = 'ORIGINAL';
let running = false;
let generation = 0;

const shell = new C64Shell({
  output: terminalOutput,
  input: commandInput,
  onRunBlocks: openBlocks
});

const idle = window.requestIdleCallback || ((callback) => setTimeout(callback, 0));
idle(() => {
  document.documentElement.dataset.signal = initializeSpectralCache().slice(0, 8);
});

function syncCommandWidth() {
  commandInput.style.width = `${commandInput.value.length}ch`;
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

commandInput.addEventListener('input', syncCommandWidth);
syncCommandWidth();

gateForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const normalized = gateInput.value.trim().replace(',', '.');
  const mode = gateModes[await sha256(normalized)];
  if (mode === 'OPEN') {
    gateMessage.textContent = '';
    gate.hidden = true;
    c64.hidden = false;
    shell.boot();
    return;
  }
  if (mode === 'DETOUR') {
    gateMessage.innerHTML = '<strong>BERÄKNINGEN STÄMMER.</strong><br>MEN DU TOG DEN LÅNGA VÄGEN.';
  } else {
    gateMessage.textContent = 'DU KAN TA FÄRRE STEG.';
  }
  gateInput.select();
});

commandForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = commandInput.value;
  commandInput.value = '';
  syncCommandWidth();
  shell.submit(value);
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !shell.isRunning) return;
  event.preventDefault();
  commandInput.value = '';
  syncCommandWidth();
  shell.stopRunning();
});

$('#screen').addEventListener('click', () => {
  if (!c64.hidden && blocksPanel.hidden) shell.focus();
});

function openBlocks() {
  terminalPanel.hidden = true;
  blocksPanel.hidden = false;
  status.textContent = `GRID: ${gridState} / READY.`;
  drawGrid(workingGrid);
  $('#start-x').focus();
}

function closeBlocks() {
  if (running) return;
  blocksPanel.hidden = true;
  terminalPanel.hidden = false;
  shell.write(['', 'READY.']);
  shell.focus();
}

function resetBlocks() {
  generation += 1;
  running = false;
  workingGrid = cloneGrid(initialGrid);
  gridState = 'ORIGINAL';
  setControlsDisabled(false);
  status.textContent = 'GRID: ORIGINAL / READY.';
  drawGrid(workingGrid);
}

function setControlsDisabled(disabled) {
  blocksForm.querySelectorAll('input, select, button').forEach((el) => { el.disabled = disabled; });
  resetButton.disabled = false;
  exitButton.disabled = disabled;
}

function readConfig() {
  return {
    startX: $('#start-x').value,
    startY: $('#start-y').value,
    heading: $('#heading').value,
    whiteRule: $('#white-rule').value,
    blackRule: $('#black-rule').value,
    steps: $('#steps').value,
    key: $('#key').value
  };
}

blocksForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (running) return;
  let machine;
  try {
    machine = createMachine(workingGrid, GRID_SIZE, readConfig());
  } catch (error) {
    status.textContent = '?ILLEGAL QUANTITY ERROR';
    return;
  }

  running = true;
  const myGeneration = ++generation;
  setControlsDisabled(true);
  const batch = Number($('#speed').value);
  status.textContent = `0 / ${machine.requestedSteps} STEPS`;

  function frame() {
    if (myGeneration !== generation) return;
    let count = 0;
    while (count < batch && stepMachine(machine)) count += 1;
    drawGrid(workingGrid, machine);
    status.textContent = `${machine.completedSteps} / ${machine.requestedSteps} STEPS`;
    if (machine.completedSteps < machine.requestedSteps) {
      requestAnimationFrame(frame);
    } else {
      running = false;
      gridState = 'MODIFIED';
      setControlsDisabled(false);
      drawGrid(workingGrid);
      status.textContent = `${machine.completedSteps} STEPS. READY.`;
    }
  }
  requestAnimationFrame(frame);
});

resetButton.addEventListener('click', resetBlocks);
exitButton.addEventListener('click', closeBlocks);

function drawGrid(grid, machine = null) {
  const quiet = 4;
  const total = GRID_SIZE + quiet * 2;
  const cell = Math.floor(canvas.width / total);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      ctx.fillStyle = grid[y * GRID_SIZE + x] ? '#000000' : '#ffffff';
      ctx.fillRect((x + quiet) * cell, (y + quiet) * cell, cell, cell);
    }
  }
  if (machine && machine.completedSteps < machine.requestedSteps) {
    const cx = (machine.x + quiet + 0.5) * cell;
    const cy = (machine.y + quiet + 0.5) * cell;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(machine.direction * Math.PI / 2);
    ctx.fillStyle = '#8bff8b';
    ctx.beginPath();
    ctx.moveTo(0, -cell * 0.42);
    ctx.lineTo(cell * 0.32, cell * 0.32);
    ctx.lineTo(-cell * 0.32, cell * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

drawGrid(workingGrid);
