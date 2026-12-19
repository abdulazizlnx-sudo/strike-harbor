/**
 * Verifikasi signature EIP-191 (personal_sign) tanpa dependency baru.
 *
 * Isi: Keccak-256 murni (bukan SHA3-256 NIST — padding beda) +
 * recovery public key secp256k1 dengan BigInt. Hanya untuk verifikasi
 * kepemilikan wallet; tidak ada private key / signing / transaksi di sini.
 * Token/NFT/payout TIDAK dibangun di modul ini.
 */

// --- Keccak-f1600 -----------------------------------------------------------
const RC: bigint[] = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an,
  0x8000000080008000n, 0x000000000000808bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an,
  0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n,
  0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800an, 0x800000008000000an, 0x8000000080008081n,
  0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
// Offset rotasi r[x][y], diratakan index x + 5*y.
const ROT = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
];
const MASK64 = (1n << 64n) - 1n;
const rotl = (v: bigint, n: number): bigint =>
  n === 0 ? v : ((v << BigInt(n)) | (v >> BigInt(64 - n))) & MASK64;

function keccakF(state: bigint[]): void {
  for (let round = 0; round < 24; round++) {
    const c: bigint[] = [];
    for (let x = 0; x < 5; x++) {
      c[x] = state[x]! ^ state[x + 5]! ^ state[x + 10]! ^ state[x + 15]! ^ state[x + 20]!;
    }
    const d: bigint[] = [];
    for (let x = 0; x < 5; x++) d[x] = c[(x + 4) % 5]! ^ rotl(c[(x + 1) % 5]!, 1);
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) state[x + 5 * y] = state[x + 5 * y]! ^ d[x]!;
    }
    const b = new Array<bigint>(25).fill(0n);
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(state[x + 5 * y]!, ROT[x + 5 * y]!);
      }
    }
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        state[x + 5 * y] =
          b[x + 5 * y]! ^ (~b[((x + 1) % 5) + 5 * y]! & b[((x + 2) % 5) + 5 * y]!);
      }
    }
    state[0] = state[0]! ^ RC[round]!;
    for (let i = 0; i < 25; i++) state[i] = state[i]! & MASK64;
  }
}

/** Keccak-256 (padding 0x01, rate 1088 bit) — hash Ethereum. */
export function keccak256(data: Uint8Array): Uint8Array {
  const rate = 136;
  const state = new Array<bigint>(25).fill(0n);
  const padded = new Uint8Array(Math.ceil((data.length + 1) / rate) * rate);
  padded.set(data);
  padded[data.length] = padded[data.length]! | 0x01;
  padded[padded.length - 1] = padded[padded.length - 1]! | 0x80;
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate; i++) {
      state[Math.floor(i / 8)] = state[Math.floor(i / 8)]! ^ (BigInt(padded[off + i]!) << BigInt(8 * (i % 8)));
    }
    keccakF(state);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = Number((state[Math.floor(i / 8)]! >> BigInt(8 * (i % 8))) & 0xffn);
  }
  return out;
}

// --- secp256k1 ---------------------------------------------------------------
const P = (1n << 256n) - (1n << 32n) - 977n;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G: [bigint, bigint] = [
  0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
  0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n,
];
type Point = [bigint, bigint] | null;
const mod = (a: bigint, m: bigint): bigint => ((a % m) + m) % m;
function modInv(a: bigint, m: bigint): bigint {
  let [oldR, r] = [mod(a, m), m];
  let [oldS, s] = [1n, 0n];
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1n) throw new Error("tidak ada invers modular");
  return mod(oldS, m);
}
function modPow(base: bigint, exp: bigint, m: bigint): bigint {
  let result = 1n;
  let b = mod(base, m);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return result;
}
function pointAdd(a: Point, b: Point): Point {
  if (!a) return b;
  if (!b) return a;
  const [x1, y1] = a;
  const [x2, y2] = b;
  if (x1 === x2 && mod(y1 + y2, P) === 0n) return null;
  const slope = x1 === x2 && y1 === y2
    ? mod(3n * x1 * x1 * modInv(2n * y1, P), P)
    : mod((y2 - y1) * modInv(x2 - x1, P), P);
  const x3 = mod(slope * slope - x1 - x2, P);
  return [x3, mod(slope * (x1 - x3) - y1, P)];
}
function scalarMul(k: bigint, point: Point): Point {
  let result: Point = null;
  let addend = point;
  let scalar = mod(k, N);
  while (scalar > 0n) {
    if (scalar & 1n) result = pointAdd(result, addend);
    addend = pointAdd(addend, addend);
    scalar >>= 1n;
  }
  return result;
}

const bytesToBigInt = (bytes: Uint8Array): bigint =>
  bytes.reduce((acc, b) => (acc << 8n) | BigInt(b), 0n);
const bigIntTo32 = (v: bigint): Uint8Array => {
  const out = new Uint8Array(32);
  let x = v;
  for (let i = 31; i >= 0; i--) { out[i] = Number(x & 0xffn); x >>= 8n; }
  return out;
};
export const toHex = (bytes: Uint8Array): string =>
  "0x" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export function normalizeAddress(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const addr = raw.trim().toLowerCase();
  return /^0x[0-9a-f]{40}$/.test(addr) ? addr : null;
}

/** Hash pesan EIP-191: keccak256("\x19Ethereum Signed Message:\n" + len + msg). */
export function eip191Hash(message: string): Uint8Array {
  const msg = new TextEncoder().encode(message);
  const prefix = new TextEncoder().encode(
    `\x19Ethereum Signed Message:\n${msg.length}`);
  const all = new Uint8Array(prefix.length + msg.length);
  all.set(prefix);
  all.set(msg, prefix.length);
  return keccak256(all);
}

/**
 * Recovery alamat penandatangan signature personal_sign (65 byte r|s|v).
 * Mengembalikan alamat lowercase, atau null bila signature tidak valid.
 * Menolak s tinggi (malleability, EIP-2) dan r/s di luar rentang.
 */
export function recoverAddress(message: string, signature: unknown): string | null {
  if (typeof signature !== "string") return null;
  const hex = signature.trim().toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{130}$/.test(hex)) return null;
  const bytes = new Uint8Array(65);
  for (let i = 0; i < 65; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const r = bytesToBigInt(bytes.slice(0, 32));
  const s = bytesToBigInt(bytes.slice(32, 64));
  let v = bytes[64]!;
  if (v >= 27) v -= 27;
  if (v !== 0 && v !== 1) return null;
  if (r <= 0n || r >= N || s <= 0n || s > N / 2n) return null;

  const x = r; // recovery id 0/1 -> x = r (kasus x = r + n sangat langka, ditolak)
  if (x >= P) return null;
  const ySquared = mod(modPow(x, 3n, P) + 7n, P);
  let y = modPow(ySquared, (P + 1n) / 4n, P);
  if (mod(y * y, P) !== ySquared) return null;
  if (Number(y & 1n) !== v) y = P - y;
  const rPoint: Point = [x, y];
  // R wajib orde n.
  if (scalarMul(N, rPoint) !== null) return null;

  const e = bytesToBigInt(eip191Hash(message));
  const rInv = modInv(r, N);
  const q = scalarMul(rInv, pointAdd(scalarMul(s, rPoint), scalarMul(mod(-e, N), G)));
  if (!q) return null;
  const pub = new Uint8Array(64);
  pub.set(bigIntTo32(q[0]), 0);
  pub.set(bigIntTo32(q[1]), 32);
  return toHex(keccak256(pub).slice(12));
}

export function verifyWalletSignature(
  message: string, signature: unknown, expectedAddress: string,
): boolean {
  const recovered = recoverAddress(message, signature);
  return recovered !== null && recovered === expectedAddress.toLowerCase();
}
