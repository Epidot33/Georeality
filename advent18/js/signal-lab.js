const PACKET = '9f0c73a1d84e2b6651b7e3cd0a429df8c5e1167ab3904d2f6c88a5e1b7340fc29a6d15c87e32b049';
const MODULUS = 0x11d;

function gfMultiply(left, right) {
  let a = left & 0xff;
  let b = right & 0xff;
  let out = 0;
  for (let bit = 0; bit < 8; bit += 1) {
    if (b & 1) out ^= a;
    const carry = a & 0x80;
    a = (a << 1) & 0xff;
    if (carry) a ^= MODULUS & 0xff;
    b >>>= 1;
  }
  return out;
}

function fieldFold(bytes) {
  return bytes.reduce((state, value, index) => {
    const mixed = gfMultiply(state ^ value, (index * 29 + 17) & 0xff);
    return mixed ^ ((state << 1) & 0xff) ^ (state >>> 7);
  }, 0xa7);
}

function jacobi(value, modulus) {
  let a = BigInt(value) % BigInt(modulus);
  let n = BigInt(modulus);
  let sign = 1;
  while (a !== 0n) {
    while ((a & 1n) === 0n) {
      a >>= 1n;
      const residue = n & 7n;
      if (residue === 3n || residue === 5n) sign = -sign;
    }
    [a, n] = [n, a];
    if ((a & 3n) === 3n && (n & 3n) === 3n) sign = -sign;
    a %= n;
  }
  return n === 1n ? sign : 0;
}

function bareiss(matrix) {
  const work = matrix.map((row) => row.map(BigInt));
  let denominator = 1n;
  for (let pivot = 0; pivot < work.length - 1; pivot += 1) {
    if (work[pivot][pivot] === 0n) return 0n;
    for (let row = pivot + 1; row < work.length; row += 1) {
      for (let column = pivot + 1; column < work.length; column += 1) {
        work[row][column] = (
          work[row][column] * work[pivot][pivot] -
          work[row][pivot] * work[pivot][column]
        ) / denominator;
      }
    }
    denominator = work[pivot][pivot];
  }
  return work.at(-1).at(-1);
}

function phaseVector(bytes) {
  const basis = [
    [17, -5, 11, 3],
    [7, 19, -13, 2],
    [-9, 4, 23, 5],
    [6, -8, 3, 29]
  ];
  const determinant = bareiss(basis);
  return bytes.map((value, index) => {
    const symbol = jacobi(BigInt(value + 1) * BigInt(index + 3), 1009837n);
    const folded = fieldFold([value, index, Number(determinant & 0xffn)]);
    return (folded ^ (symbol < 0 ? 0x5a : 0xa5)) & 0xff;
  });
}

let cache = null;
export function initializeSpectralCache() {
  if (cache) return cache;
  const bytes = PACKET.match(/../g).map((pair) => Number.parseInt(pair, 16));
  cache = Object.freeze(phaseVector(bytes).map((value) => value.toString(16).padStart(2, '0')).join(''));
  return cache;
}
