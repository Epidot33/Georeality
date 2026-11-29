export const DISK_NAME = 'ADVENT18';

export const PROGRAMS = Object.freeze({
  BLOCKS: {
    blocks: 34,
    list: [
      '10 REM BLOCKS 33 X 33',
      '20 REM COORDINATES ARE 1..33',
      '30 REM EDGES WRAP',
      '40 INPUT "START X,Y";X,Y',
      '50 INPUT "HEADING";D$',
      '60 INPUT "WHITE L/R";W$',
      '70 INPUT "BLACK L/R";B$',
      '80 INPUT "STEPS";S',
      '90 INPUT "KEY";K$',
      '100 REM READ, FLIP, TURN, MOVE',
      '110 END'
    ],
    run: null
  },
  VECTOR: {
    blocks: 9,
    list: ['10 DATA 17,5,28,3,31,12', '20 REM BASIS UNKNOWN', '30 REM REDUCE MODULO P'],
    run: ['VECTOR ARCHIVE', '', '17  5  28  3  31  12', '', 'BASIS UNKNOWN.']
  },
  FIELD: {
    blocks: 13,
    list: ['10 REM GF(2^8)', '20 DATA 285,173,91,199', '30 REM IRREDUCIBLE POLYNOMIAL OMITTED'],
    run: ['FINITE FIELD RECORD', '', '11D  AD  5B  C7', '', 'POLYNOMIAL OMITTED.']
  },
  LATTICE: {
    blocks: 21,
    list: ['10 DATA 41,-17,9,23', '20 DATA -8,37,14,-29', '30 REM SHORTEST VECTOR NOT STORED'],
    run: ['LATTICE BASIS', '', ' 41 -17   9  23', ' -8  37  14 -29', '', 'REDUCTION PENDING.']
  },
  PRIMES: {
    blocks: 27,
    list: ['10 DATA 1000003,1009837', '20 REM QUADRATIC RESIDUES', '30 REM SEED RECORD DAMAGED'],
    run: ['RESIDUE REGISTER', '', 'P=1000003', 'Q=1009837', '', 'SEED RECORD DAMAGED.']
  },
  SPECTRUM: {
    blocks: 31,
    list: ['10 DATA 0,7,3,12,5,1,14,9', '20 REM WINDOW FUNCTION UNKNOWN', '30 REM PHASE MUST BE UNWRAPPED'],
    run: ['SPECTRAL BUFFER', '', '0 7 3 12 5 1 14 9', '', 'PHASE NOT UNWRAPPED.']
  },
  ARCHIVE: {
    blocks: 55,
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
