import { PROGRAMS, directoryLines } from './archive.js';

const bootLines = [
  '    **** COMMODORE 64 BASIC V2 ****',
  '',
  ' 64K RAM SYSTEM  38911 BASIC BYTES FREE',
  '',
  'READY.'
];

const MAX_LINE_NUMBER = 63999;
const MAX_EXECUTION_STEPS = 10000;
const INITIAL_EXECUTION_STEPS = 64;
const EXECUTION_STEPS_PER_TICK = 8;
const EXECUTION_TICK_MS = 50;
const MAX_OUTPUT_CHARACTERS = 24000;

function normalize(line) {
  return String(line).trim().replace(/[“”]/g, '"').toUpperCase();
}

function parseLoad(line) {
  const match = normalize(line).match(/^LOAD\s*"([^"]*)"\s*,\s*8(?:\s*,\s*1)?$/);
  return match ? match[1].trim() : null;
}

function parseSave(line) {
  const match = normalize(line).match(/^SAVE\s*"([^"]+)"(?:\s*,\s*8)?$/);
  return match ? match[1].trim() : null;
}

class BasicError extends Error {
  constructor(kind, lineNumber = null) {
    super(kind);
    this.kind = kind;
    this.lineNumber = lineNumber;
  }
}

function fail(kind, lineNumber = null) {
  throw new BasicError(kind, lineNumber);
}

function tokenize(source) {
  const tokens = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (char === '"') {
      let value = '';
      index += 1;
      while (index < source.length && source[index] !== '"') {
        value += source[index];
        index += 1;
      }
      if (source[index] !== '"') fail('SYNTAX');
      index += 1;
      tokens.push({ type: 'string', value });
      continue;
    }
    const number = source.slice(index).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0]) });
      index += number[0].length;
      continue;
    }
    const identifier = source.slice(index).match(/^[A-Z][A-Z0-9]*[$%]?/);
    if (identifier) {
      tokens.push({ type: 'identifier', value: identifier[0] });
      index += identifier[0].length;
      continue;
    }
    const doubleOperator = source.slice(index, index + 2);
    if (['<=', '>=', '<>'].includes(doubleOperator)) {
      tokens.push({ type: 'operator', value: doubleOperator });
      index += 2;
      continue;
    }
    if ('+-*/()=<>'.includes(char)) {
      tokens.push({ type: 'operator', value: char });
      index += 1;
      continue;
    }
    fail('SYNTAX');
  }
  return tokens;
}

function numeric(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) fail('TYPE MISMATCH');
  return value;
}

function expressionValue(source, variables) {
  const tokens = tokenize(source);
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];

  function primary() {
    const token = take();
    if (!token) fail('SYNTAX');
    if (token.type === 'number' || token.type === 'string') return token.value;
    if (token.type === 'identifier') {
      if (variables.has(token.value)) return variables.get(token.value);
      return token.value.endsWith('$') ? '' : 0;
    }
    if (token.value === '(') {
      const value = comparison();
      if (!peek() || take().value !== ')') fail('SYNTAX');
      return value;
    }
    fail('SYNTAX');
  }

  function unary() {
    if (peek()?.value === '+') {
      take();
      return numeric(unary());
    }
    if (peek()?.value === '-') {
      take();
      return -numeric(unary());
    }
    return primary();
  }

  function product() {
    let value = unary();
    while (peek() && ['*', '/'].includes(peek().value)) {
      const operator = take().value;
      const right = numeric(unary());
      const left = numeric(value);
      if (operator === '/' && right === 0) fail('DIVISION BY ZERO');
      value = operator === '*' ? left * right : left / right;
    }
    return value;
  }

  function sum() {
    let value = product();
    while (peek() && ['+', '-'].includes(peek().value)) {
      const operator = take().value;
      const right = product();
      if (operator === '+' && typeof value === 'string' && typeof right === 'string') {
        value += right;
      } else {
        const leftNumber = numeric(value);
        const rightNumber = numeric(right);
        value = operator === '+' ? leftNumber + rightNumber : leftNumber - rightNumber;
      }
    }
    return value;
  }

  function comparison() {
    let value = sum();
    if (peek() && ['=', '<>', '<', '>', '<=', '>='].includes(peek().value)) {
      const operator = take().value;
      const right = sum();
      if (typeof value !== typeof right) fail('TYPE MISMATCH');
      const result = {
        '=': value === right,
        '<>': value !== right,
        '<': value < right,
        '>': value > right,
        '<=': value <= right,
        '>=': value >= right
      }[operator];
      value = result ? -1 : 0;
    }
    return value;
  }

  const value = comparison();
  if (position !== tokens.length) fail('SYNTAX');
  return value;
}

function findKeyword(source, keyword) {
  let quoted = false;
  for (let index = 0; index <= source.length - keyword.length; index += 1) {
    if (source[index] === '"') quoted = !quoted;
    if (quoted) continue;
    const candidate = source.slice(index, index + keyword.length);
    const before = index === 0 ? ' ' : source[index - 1];
    const after = index + keyword.length >= source.length ? ' ' : source[index + keyword.length];
    if (candidate === keyword && /\s/.test(before) && /\s/.test(after)) return index;
  }
  return -1;
}

function splitOutsideQuotes(source, separators) {
  const parts = [];
  const delimiters = [];
  let quoted = false;
  let start = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '"') quoted = !quoted;
    if (!quoted && separators.includes(char)) {
      parts.push(source.slice(start, index).trim());
      delimiters.push(char);
      start = index + 1;
    }
  }
  parts.push(source.slice(start).trim());
  return { parts, delimiters };
}

function splitStatements(source) {
  if (/^REM(?:\s|$)/.test(source.trim())) return [source.trim()];
  const result = [];
  let quoted = false;
  let start = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '"') quoted = !quoted;
    if (!quoted && char === ':') {
      result.push(source.slice(start, index).trim());
      start = index + 1;
      if (/^\s*REM(?:\s|$)/.test(source.slice(start))) {
        result.push(source.slice(start).trim());
        return result.filter(Boolean);
      }
    }
  }
  result.push(source.slice(start).trim());
  return result.filter(Boolean);
}

function formatValue(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail('OVERFLOW');
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(10)));
  }
  return value;
}

function truthy(value) {
  if (typeof value !== 'number') fail('TYPE MISMATCH');
  return value !== 0;
}

function cloneProgram(program) {
  return new Map([...program.entries()].map(([line, statement]) => [line, statement]));
}

export class C64Shell {
  constructor({ output, input, onRunBlocks, schedule, cancelSchedule }) {
    this.output = output;
    this.input = input;
    this.onRunBlocks = onRunBlocks;
    this.schedule = schedule || ((callback, delay) => setTimeout(callback, delay));
    this.cancelSchedule = cancelSchedule || ((timer) => clearTimeout(timer));
    this.loaded = null;
    this.currentSource = 'USER';
    this.userProgram = new Map();
    this.savedPrograms = new Map();
    this.variables = new Map();
    this.execution = null;
  }

  boot() {
    this.cancelExecution();
    this.output.textContent = '';
    this.write(bootLines);
    this.focus();
  }

  focus() { this.input.focus({ preventScroll: true }); }

  write(lines = []) {
    const text = Array.isArray(lines) ? lines.join('\n') : String(lines);
    if (this.execution?.batching) {
      this.execution.pendingOutput.push(text);
      return;
    }
    this.appendOutput([text]);
  }

  appendOutput(chunks) {
    if (!chunks.length) return;
    this.output.textContent += (this.output.textContent ? '\n' : '') + chunks.join('\n');
    if (this.output.textContent.length > MAX_OUTPUT_CHARACTERS) {
      const keepFrom = this.output.textContent.length - Math.floor(MAX_OUTPUT_CHARACTERS * 0.8);
      const firstLineBreak = this.output.textContent.indexOf('\n', keepFrom);
      this.output.textContent = this.output.textContent.slice(firstLineBreak < 0 ? keepFrom : firstLineBreak + 1);
    }
    this.output.parentElement.scrollTop = this.output.parentElement.scrollHeight;
  }

  flushExecutionOutput(execution) {
    if (!execution.pendingOutput.length) return;
    this.appendOutput(execution.pendingOutput);
    execution.pendingOutput = [];
  }

  get isRunning() { return this.execution !== null; }

  cancelExecution() {
    if (!this.execution) return;
    if (this.execution.timer !== null) this.cancelSchedule(this.execution.timer);
    this.execution = null;
  }

  stopRunning() {
    if (!this.execution) return false;
    const { context, instructions } = this.execution;
    const lineNumber = instructions[context.pc]?.lineNumber
      ?? instructions[Math.max(0, context.pc - 1)]?.lineNumber
      ?? null;
    this.cancelExecution();
    this.write(['', `BREAK${lineNumber === null ? '' : ` IN ${lineNumber}`}`, 'READY.']);
    this.focus();
    return true;
  }

  resetMachine() {
    this.cancelExecution();
    this.variables.clear();
    this.userProgram.clear();
    this.currentSource = 'USER';
    this.loaded = null;
    this.boot();
  }

  ready(lines = []) {
    this.write(['', ...lines, ...(lines.length ? [''] : []), 'READY.']);
  }

  report(error, fallbackLine = null) {
    if (error instanceof BasicError) {
      const line = error.lineNumber ?? fallbackLine;
      this.write(['', `?${error.kind} ERROR${line === null ? '' : ` IN ${line}`}`, 'READY.']);
      return;
    }
    throw error;
  }

  listUserProgram() {
    return [...this.userProgram.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([line, statement]) => `${line} ${statement}`);
  }

  editProgram(lineNumber, statement) {
    if (lineNumber < 0 || lineNumber > MAX_LINE_NUMBER) fail('SYNTAX');
    this.currentSource = 'USER';
    this.loaded = null;
    if (statement) this.userProgram.set(lineNumber, statement);
    else this.userProgram.delete(lineNumber);
  }

  savedDirectoryEntries() {
    return [...this.savedPrograms.entries()].map(([name, program]) => ({
      name,
      blocks: Math.max(1, Math.ceil(this.programLines(program).join('\n').length / 254))
    }));
  }

  programLines(program) {
    return [...program.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([line, statement]) => `${line} ${statement}`);
  }

  submit(rawLine) {
    const line = normalize(rawLine);
    if (!line) return;

    if (this.isRunning) {
      if (line === 'STOP' || line === 'RUN/STOP') this.stopRunning();
      else if (/^SYS\s*64738$/.test(line)) this.resetMachine();
      return;
    }

    this.write(line);

    const numbered = line.match(/^(\d+)(?:\s*(.*))?$/);
    if (numbered) {
      try {
        this.editProgram(Number(numbered[1]), (numbered[2] || '').trim());
      } catch (error) {
        this.report(error);
      }
      return;
    }

    if (/^SYS\s*64738$/.test(line)) {
      this.resetMachine();
      return;
    }

    const file = parseLoad(line);
    if (file !== null) {
      if (file === '$') {
        this.currentSource = '$';
        this.loaded = '$';
        this.ready(['SEARCHING FOR $', 'LOADING']);
      } else if (PROGRAMS[file]) {
        this.currentSource = file;
        this.loaded = file;
        this.ready([`SEARCHING FOR ${file}`, 'LOADING']);
      } else if (this.savedPrograms.has(file)) {
        this.userProgram = cloneProgram(this.savedPrograms.get(file));
        this.currentSource = 'USER';
        this.loaded = file;
        this.ready([`SEARCHING FOR ${file}`, 'LOADING']);
      } else {
        this.ready(['?FILE NOT FOUND ERROR']);
      }
      return;
    }

    const saveName = parseSave(line);
    if (saveName !== null) {
      if (PROGRAMS[saveName]) {
        this.ready(['?FILE EXISTS ERROR']);
      } else {
        this.savedPrograms.set(saveName, cloneProgram(this.userProgram));
        this.loaded = saveName;
        this.ready([`SAVING ${saveName}`]);
      }
      return;
    }

    if (line === 'LIST') {
      if (this.currentSource === '$') {
        this.ready(directoryLines(this.savedDirectoryEntries()));
      } else if (PROGRAMS[this.currentSource]) {
        this.ready(PROGRAMS[this.currentSource].list);
      } else {
        this.ready(this.listUserProgram());
      }
      return;
    }

    if (line === 'NEW') {
      this.userProgram.clear();
      this.variables.clear();
      this.currentSource = 'USER';
      this.loaded = null;
      this.ready();
      return;
    }

    if (line === 'RUN') {
      if (this.currentSource === 'BLOCKS') {
        this.onRunBlocks();
      } else if (PROGRAMS[this.currentSource]) {
        this.ready(PROGRAMS[this.currentSource].run || []);
      } else if (this.currentSource === '$') {
        this.ready(['?FILE NOT FOUND ERROR']);
      } else {
        this.runUserProgram();
      }
      return;
    }

    if (line === 'CLR') {
      this.variables.clear();
      this.ready();
      return;
    }

    if (line === 'HOME') {
      this.output.textContent = '';
      this.write('READY.');
      return;
    }

    try {
      this.executeDirect(line);
      this.ready();
    } catch (error) {
      this.report(error);
    }
  }

  executeDirect(statement) {
    const context = {
      direct: true,
      lineNumber: null,
      instructions: [],
      lineIndex: new Map(),
      pc: 0,
      forStack: []
    };
    const result = this.executeStatement(statement, context);
    if (result?.reset) {
      this.resetMachine();
      return;
    }
    if (result?.jump !== undefined) this.runUserProgram(result.jump);
  }

  compileUserProgram() {
    const instructions = [];
    const lineIndex = new Map();
    for (const [lineNumber, source] of [...this.userProgram.entries()].sort((a, b) => a[0] - b[0])) {
      lineIndex.set(lineNumber, instructions.length);
      for (const statement of splitStatements(source)) instructions.push({ lineNumber, statement });
    }
    return { instructions, lineIndex };
  }

  runUserProgram(startLine = null) {
    this.cancelExecution();
    this.variables.clear();
    const { instructions, lineIndex } = this.compileUserProgram();
    let pc = startLine === null ? 0 : lineIndex.get(startLine);
    if (pc === undefined) {
      this.report(new BasicError("UNDEF'D STATEMENT"));
      return;
    }
    const context = { direct: false, instructions, lineIndex, pc, forStack: [] };
    this.execution = {
      context,
      instructions,
      lineIndex,
      steps: 0,
      timer: null,
      batching: false,
      pendingOutput: []
    };
    this.runExecutionBatch(INITIAL_EXECUTION_STEPS);
  }

  runExecutionBatch(stepBudget) {
    const execution = this.execution;
    if (!execution) return;
    const { context, instructions, lineIndex } = execution;
    execution.batching = true;
    let batchSteps = 0;
    try {
      while (context.pc < instructions.length && batchSteps < stepBudget) {
        if (execution.steps++ >= MAX_EXECUTION_STEPS) {
          const lineNumber = instructions[context.pc]?.lineNumber ?? null;
          execution.batching = false;
          this.flushExecutionOutput(execution);
          this.cancelExecution();
          this.write(['', `BREAK${lineNumber === null ? '' : ` IN ${lineNumber}`}`, 'READY.']);
          return;
        }
        batchSteps += 1;
        const instruction = instructions[context.pc];
        context.pc += 1;
        const result = this.executeStatement(instruction.statement, {
          ...context,
          lineNumber: instruction.lineNumber,
          get pc() { return context.pc; },
          set pc(value) { context.pc = value; },
          forStack: context.forStack
        });
        if (result?.reset) {
          execution.batching = false;
          this.flushExecutionOutput(execution);
          this.resetMachine();
          return;
        }
        if (result?.end) context.pc = instructions.length;
        if (result?.jump !== undefined) {
          const destination = lineIndex.get(result.jump);
          if (destination === undefined) fail("UNDEF'D STATEMENT", instruction.lineNumber);
          context.pc = destination;
        }
      }
      execution.batching = false;
      this.flushExecutionOutput(execution);
      if (context.pc >= instructions.length) {
        this.cancelExecution();
        this.ready();
        return;
      }
      execution.timer = this.schedule(() => {
        if (this.execution !== execution) return;
        execution.timer = null;
        this.runExecutionBatch(EXECUTION_STEPS_PER_TICK);
      }, EXECUTION_TICK_MS);
    } catch (error) {
      execution.batching = false;
      this.flushExecutionOutput(execution);
      const activeLine = instructions[Math.max(0, context.pc - 1)]?.lineNumber ?? null;
      this.cancelExecution();
      this.report(error, activeLine);
    }
  }

  executeStatement(source, context) {
    const statement = source.trim();
    if (!statement || /^REM(?:\s|$)/.test(statement)) return null;

    if (statement === 'END' || statement === 'STOP') return { end: true };

    if (statement.startsWith('PRINT') || statement.startsWith('?')) {
      const expressionList = statement.startsWith('?')
        ? statement.slice(1).trim()
        : statement.slice(5).trim();
      if (!expressionList) {
        this.write('');
        return null;
      }
      const { parts, delimiters } = splitOutsideQuotes(expressionList, ',;');
      if (parts.some((part) => !part)) fail('SYNTAX', context.lineNumber);
      let output = '';
      parts.forEach((part, index) => {
        output += formatValue(expressionValue(part, this.variables));
        if (index < delimiters.length) output += delimiters[index] === ',' ? '    ' : '';
      });
      this.write(output);
      return null;
    }

    if (/^IF(?:\s|$)/.test(statement)) {
      const body = statement.slice(2).trim();
      const thenIndex = findKeyword(` ${body} `, 'THEN');
      if (thenIndex < 0) fail('SYNTAX', context.lineNumber);
      const padded = ` ${body} `;
      const conditionSource = padded.slice(0, thenIndex).trim();
      const action = padded.slice(thenIndex + 4).trim();
      if (!conditionSource || !action) fail('SYNTAX', context.lineNumber);
      if (!truthy(expressionValue(conditionSource, this.variables))) return null;
      if (/^\d+$/.test(action)) return { jump: Number(action) };
      return this.executeStatement(action, context);
    }

    const gotoMatch = statement.match(/^GOTO\s+(\d+)$/);
    if (gotoMatch) return { jump: Number(gotoMatch[1]) };

    const forMatch = statement.match(/^FOR\s+([A-Z][A-Z0-9]*%?)\s*=\s*(.+?)\s+TO\s+(.+?)(?:\s+STEP\s+(.+))?$/);
    if (forMatch) {
      const [, variable, startSource, endSource, stepSource] = forMatch;
      const start = numeric(expressionValue(startSource, this.variables));
      const end = numeric(expressionValue(endSource, this.variables));
      const step = stepSource === undefined ? 1 : numeric(expressionValue(stepSource, this.variables));
      if (step === 0) fail('ILLEGAL QUANTITY', context.lineNumber);
      this.variables.set(variable, start);
      if (context.direct) return null;
      const shouldRun = step > 0 ? start <= end : start >= end;
      if (!shouldRun) {
        let depth = 0;
        for (let index = context.pc; index < context.instructions.length; index += 1) {
          const candidate = context.instructions[index].statement;
          if (/^FOR(?:\s|$)/.test(candidate)) depth += 1;
          if (/^NEXT(?:\s|$)/.test(candidate)) {
            if (depth === 0) {
              context.pc = index + 1;
              return null;
            }
            depth -= 1;
          }
        }
        fail('NEXT WITHOUT FOR', context.lineNumber);
      }
      context.forStack.push({ variable, end, step, loopPc: context.pc });
      return null;
    }

    const nextMatch = statement.match(/^NEXT(?:\s+([A-Z][A-Z0-9]*%?))?$/);
    if (nextMatch) {
      if (context.direct) fail('NEXT WITHOUT FOR', context.lineNumber);
      const requested = nextMatch[1];
      let frameIndex = context.forStack.length - 1;
      if (requested) {
        while (frameIndex >= 0 && context.forStack[frameIndex].variable !== requested) frameIndex -= 1;
      }
      if (frameIndex < 0) fail('NEXT WITHOUT FOR', context.lineNumber);
      const frame = context.forStack[frameIndex];
      const value = numeric(this.variables.get(frame.variable) ?? 0) + frame.step;
      this.variables.set(frame.variable, value);
      const continueLoop = frame.step > 0 ? value <= frame.end : value >= frame.end;
      if (continueLoop) context.pc = frame.loopPc;
      else context.forStack.splice(frameIndex, 1);
      return null;
    }

    const sysMatch = statement.match(/^SYS\s*(\d+)$/);
    if (sysMatch) {
      if (Number(sysMatch[1]) === 64738) {
        return { end: true, reset: true };
      }
      fail('ILLEGAL QUANTITY', context.lineNumber);
    }

    const assignment = statement.match(/^(?:LET\s+)?([A-Z][A-Z0-9]*[$%]?)\s*=\s*(.+)$/);
    if (assignment) {
      const [, variable, expression] = assignment;
      let value = expressionValue(expression, this.variables);
      if (variable.endsWith('$')) {
        if (typeof value !== 'string') fail('TYPE MISMATCH', context.lineNumber);
      } else {
        value = numeric(value);
        if (variable.endsWith('%')) value = Math.trunc(value);
      }
      this.variables.set(variable, value);
      return null;
    }

    fail('SYNTAX', context.lineNumber);
  }
}
