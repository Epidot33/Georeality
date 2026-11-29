import { GRID_SIZE, INITIAL_GRID_ROWS } from './initial-grid.js';
import { rowsToGrid, cloneGrid, createMachine, stepMachine } from './blocks-core.js';
import { C64Shell } from './c64.js';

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
const runButton = $('#run-blocks');
const resetButton = $('#reset-blocks');
const exitButton = $('#exit-blocks');
const blocksForm = $('#blocks-form');
const initialGrid = rowsToGrid(INITIAL_GRID_ROWS);
let workingGrid = cloneGrid(initialGrid);
let running = false;
let generation = 0;

const shell = new C64Shell({
  output: terminalOutput,
  input: commandInput,
  onRunBlocks: openBlocks
});

function syncCommandWidth() {
  commandInput.style.width = `${commandInput.value.length}ch`;
}

commandInput.addEventListener('input', syncCommandWidth);
syncCommandWidth();

gateForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = Number(gateInput.value.replace(',', '.'));
  if (Math.abs(value - 64) < 1e-9) {
    gateMessage.textContent = '';
    gate.hidden = true;
    c64.hidden = false;
    shell.boot();
    return;
  }
  if (Math.abs(value - 512) < 1e-9) {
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
  status.textContent = 'GRID: ORIGINAL / READY.';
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
    steps: $('#steps').value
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
