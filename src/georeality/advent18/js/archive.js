export const DISK_NAME = 'ADVENT18';

export const PROGRAMS = Object.freeze({
  BLOCKS: {
    blocks: 33,
    list: [
      '10 REM BLOCKS 33 X 33',
      '20 REM COORDINATES ARE 1..33',
      '30 REM EDGES WRAP',
      '40 INPUT "START X,Y";X,Y',
      '50 INPUT "HEADING";D$',
      '60 INPUT "WHITE L/R";W$',
      '70 INPUT "BLACK L/R";B$',
      '80 INPUT "STEPS";S',
      '90 REM READ CELL, FLIP, TURN, MOVE',
      '100 REM REPEAT S TIMES',
      '110 END'
    ],
    run: null
  },
  ROUTE: {
    blocks: 8,
    list: ['10 PRINT "ORIGIN: 0,0"', '20 PRINT "DESTINATION: 307.2,409.6"', '30 PRINT "TAKE AS FEW STEPS AS POSSIBLE"'],
    run: ['ORIGIN       X 0      Z 0', 'DESTINATION  X 307.2  Z 409.6', '', 'TAKE AS FEW STEPS AS POSSIBLE.']
  },
  DOGS: {
    blocks: 12,
    list: ['10 DATA WHITE,IRIS', '20 DATA BLACK,LOTTA', '30 DATA IRIS,?', '40 DATA LOTTA,?'],
    run: ['WHITE  : IRIS', 'BLACK  : LOTTA', '', 'IRIS   : ?', 'LOTTA   : ?']
  },
  HANDBALL: {
    blocks: 18,
    list: ['10 REM JUGGE', '20 DATA 4,2,1,3,2,4', '30 REM TRANSLATE MOVEMENT, NOT NUMBERS'],
    run: ['         6', '     /       \\', '  9      ?      9', '     \\       /', '', 'JUGGE', '4 2 1 3 2 4']
  },
  BVB: {
    blocks: 19,
    list: ['10 REM BVB / TRANSFER MAP', '20 DATA 9,11,10,7,8,6,3,4,5,2,1', '30 REM ONE POSITION IS NOT A NUMBER'],
    run: ['          9', '     11  10   7', '        8  6', '  3   4   5   2', '          1', '', 'TRANSFER MAP / ONE POSITION OPEN']
  },
  LEGO: {
    blocks: 24,
    list: ['10 REM TWO VIEWS / ONE POSITION', '20 DATA 13,24', '30 REM DO NOT ASSUME THESE ARE DIMENSIONS'],
    run: ['PROJECTION DATA', '', '13 / 24', '', 'VIEWPOINT NOT INCLUDED.']
  },
  PARIS: {
    blocks: 29,
    list: ['10 DATA 64,64', '20 REM PRODUCT OR POSITION?', '30 REM ORIENTATION NOT INCLUDED'],
    run: ['PARIS ARCHIVE', '', '64 X 64', '', 'ORIENTATION NOT INCLUDED.']
  },
  ARCHIVE: {
    blocks: 64,
    list: ['10 PRINT "EVERY FILE IS OPEN"', '20 PRINT "ACCESS IS NOT UNDERSTANDING"', '30 PRINT "KEEP THE ORIGINAL"'],
    run: ['EVERY FILE IS OPEN.', 'ACCESS IS NOT UNDERSTANDING.', 'KEEP THE ORIGINAL.']
  }
});

export function directoryLines(extraPrograms = []) {
  const rows = [`0 "${DISK_NAME.padEnd(16)}" 26 2A`];
  for (const [name, program] of Object.entries(PROGRAMS)) {
    rows.push(`${String(program.blocks).padStart(4)}  "${name.padEnd(16)}" PRG`);
  }
  for (const { name, blocks = 1 } of extraPrograms) {
    rows.push(`${String(blocks).padStart(4)}  "${name.slice(0, 16).padEnd(16)}" PRG`);
  }
  rows.push('38911 BLOCKS FREE.');
  return rows;
}
