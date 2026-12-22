/**
 * Client-side Web Crypto PBKDF2-SHA256 PIN hashing utilities.
 * Ensures PINs are stored as salted cryptographic digests (never plaintext)
 * in local/offline mode. When Supabase is configured, the `branch-auth`
 * Edge Function verifies hashed PINs server-side.
 */

const ITERATIONS = 100_000;
const HASH_BITS = 256;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSaltHex(len = 16): string {
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function hashPin(pin: string, existingSaltHex?: string): Promise<{ hash: string; salt: string }> {
  const saltHex = existingSaltHex || generateSaltHex(16);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const saltBuf = hexToBytes(saltHex);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuf.buffer as ArrayBuffer,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS
  );
  return {
    hash: `pbkdf2$${ITERATIONS}$${bytesToHex(new Uint8Array(derivedBits))}`,
    salt: saltHex,
  };
}

export async function verifyPinHash(pin: string, storedHash: string, saltHex: string): Promise<boolean> {
  if (!pin || !storedHash || !saltHex) return false;
  if (!storedHash.startsWith('pbkdf2$')) return false;
  const computed = await hashPin(pin, saltHex);
  return timingSafeEqual(computed.hash, storedHash);
}
