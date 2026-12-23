/**
 * SHA-256 of something that arrives in pieces. The browser's own (`crypto.subtle`) wants all of it at once, which for the files of a speech model would be
 * 200 MB of memory more on a phone.
 */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export class Sha256 {
  private h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  private w = new Uint32Array(64);
  private rest = new Uint8Array(64);
  private held = 0;
  private bytes = 0;

  private block(d: Uint8Array, at: number) {
    const { h, w } = this;
    for (let i = 0; i < 16; i++) w[i] = (d[at + i * 4] << 24) | (d[at + i * 4 + 1] << 16) | (d[at + i * 4 + 2] << 8) | d[at + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + w[i - 7] + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d2, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d2 + t1) | 0; d2 = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d2; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }

  /** The next piece. */
  add(d: Uint8Array): this {
    let at = 0;
    this.bytes += d.length;
    if (this.held) {
      const n = Math.min(64 - this.held, d.length);
      this.rest.set(d.subarray(0, n), this.held); this.held += n; at = n;
      if (this.held < 64) return this;
      this.block(this.rest, 0); this.held = 0;
    }
    for (; at + 64 <= d.length; at += 64) this.block(d, at);
    if (at < d.length) { this.rest.set(d.subarray(at)); this.held = d.length - at; }
    return this;
  }

  /** The sum of all that was added, in hexadecimal. Nothing can be added after this. */
  hex(): string {
    const bits = this.bytes * 8, end = new Uint8Array(this.held < 56 ? 64 : 128), n = end.length;
    end.set(this.rest.subarray(0, this.held)); end[this.held] = 0x80;
    new DataView(end.buffer).setUint32(n - 8, Math.floor(bits / 2 ** 32)); new DataView(end.buffer).setUint32(n - 4, bits >>> 0);
    for (let at = 0; at < n; at += 64) this.block(end, at);
    return [...this.h].map((x) => x.toString(16).padStart(8, '0')).join('');
  }
}

/** The sum of a file, read piece by piece. */
export async function sha256Of(b: Blob, piece = 4 << 20): Promise<string> {
  const s = new Sha256();
  for (let at = 0; at < b.size; at += piece) s.add(new Uint8Array(await b.slice(at, at + piece).arrayBuffer()));
  return s.hex();
}
