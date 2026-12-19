/** Helper test saja: derive alamat + sign EIP-191 dari private key uji.
 *  Bukan kode produksi; private key di sini kunci uji publik (1,2,3). */
import { keccak256, eip191Hash, toHex } from "../../dist/lib/wallet-crypto.js";

const P = (1n << 256n) - (1n << 32n) - 977n;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = [
  0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
  0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n,
];
const mod = (a, m) => ((a % m) + m) % m;
function inv(a, m) {
  let [or, r] = [mod(a, m), m]; let [os, s] = [1n, 0n];
  while (r) { const q = or / r; [or, r] = [r, or - q * r]; [os, s] = [s, os - q * s]; }
  return mod(os, m);
}
function add(a, b) {
  if (!a) return b; if (!b) return a;
  const [x1, y1] = a; const [x2, y2] = b;
  if (x1 === x2 && mod(y1 + y2, P) === 0n) return null;
  const slope = x1 === x2 && y1 === y2
    ? mod(3n * x1 * x1 * inv(2n * y1, P), P)
    : mod((y2 - y1) * inv(x2 - x1, P), P);
  const x3 = mod(slope * slope - x1 - x2, P);
  return [x3, mod(slope * (x1 - x3) - y1, P)];
}
function mul(k, point = G) {
  let result = null; let addend = point; let scalar = mod(k, N);
  while (scalar > 0n) {
    if (scalar & 1n) result = add(result, addend);
    addend = add(addend, addend); scalar >>= 1n;
  }
  return result;
}
const to32 = (v) => {
  const out = new Uint8Array(32); let x = v;
  for (let i = 31; i >= 0; i--) { out[i] = Number(x & 0xffn); x >>= 8n; }
  return out;
};
export function addressOf(privateKey) {
  const [x, y] = mul(BigInt(privateKey));
  const pub = new Uint8Array(64);
  pub.set(to32(x), 0); pub.set(to32(y), 32);
  return toHex(keccak256(pub).slice(12));
}
/** Sign personal_sign dengan k deterministik uji (bukan RFC6979). */
export function signMessage(privateKey, message) {
  const d = BigInt(privateKey);
  const e = BigInt(toHex(eip191Hash(message)));
  for (let attempt = 1n; ; attempt++) {
    const k = mod(BigInt(toHex(keccak256(new TextEncoder().encode(
      `test-k:${d}:${attempt}:${message}`)))), N - 1n) + 1n;
    const [rx, ry] = mul(k);
    const r = mod(rx, N);
    if (r === 0n) continue;
    let s = mod(inv(k, N) * (e + r * d), N);
    if (s === 0n) continue;
    let v = Number(ry & 1n);
    if (s > N / 2n) { s = N - s; v ^= 1; }
    const sig = new Uint8Array(65);
    sig.set(to32(r), 0); sig.set(to32(s), 32); sig[64] = 27 + v;
    return toHex(sig);
  }
}
