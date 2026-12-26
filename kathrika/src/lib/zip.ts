/** Zip files put together from Blobs. Nothing is compressed: photos and videos are already, and so a backup of any size needs no extra memory. */
import { inflateSync } from 'fflate';

const TABLE = /* @__PURE__ */ (() => { const t = new Uint32Array(256 * 4); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; t[i] = c >>> 0; } for (let i = 0; i < 256; i++) for (let k = 1; k < 4; k++) t[k * 256 + i] = (t[(k - 1) * 256 + i] >>> 8) ^ t[t[(k - 1) * 256 + i] & 255]; return t; })();
/** Continues a CRC-32 over more bytes. Four at a time, because backups hold whole videos. */
export function crc32(d: Uint8Array, from = 0): number {
  let c = ~from >>> 0, i = 0;
  for (const end = d.length - 3; i < end; i += 4) {
    c = (c ^ (d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24))) >>> 0;
    c = (TABLE[768 + (c & 255)] ^ TABLE[512 + ((c >>> 8) & 255)] ^ TABLE[256 + ((c >>> 16) & 255)] ^ TABLE[c >>> 24]) >>> 0;
  }
  for (; i < d.length; i++) c = (TABLE[(c ^ d[i]) & 255] ^ (c >>> 8)) >>> 0;
  return ~c >>> 0;
}

export interface ZipEntry { name: string; data: Blob }
/** Sizes and places are 32-bit numbers in plain zip files. */
export const ZIP_MOST = 4e9;

/** `without`: a file that cannot be read is left out, and this is told its name. Otherwise there is no zip then. */
export async function packZip(files: ZipEntry[], on: (share: number) => void = () => {}, without?: (name: string) => void): Promise<Blob> {
  const total = files.reduce((s, f) => s + f.data.size, 0) || 1, now = new Date(), parts: BlobPart[] = [], index: BlobPart[] = [];
  if (total > ZIP_MOST) throw new RangeError('zip');
  const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  let at = 0, done = 0, listed = 0, many = 0;
  for (const { name, data } of files) {
    let crc = 0;
    try {
      for (let p = 0; p < data.size; p += 4 << 20) { crc = crc32(new Uint8Array(await data.slice(p, p + (4 << 20)).arrayBuffer()), crc); done += Math.min(4 << 20, data.size - p); on(done / total); }
    } catch (e) { if (!without) throw e; console.warn('left out of a zip', e); without(name); continue; }
    many++;
    const n = new TextEncoder().encode(name), same = (v: DataView, o: number) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, day, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, data.size, true); v.setUint32(o + 18, data.size, true); v.setUint16(o + 22, n.length, true); };
    const head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x04034b50, true); same(head, 4);
    entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true); same(entry, 6); entry.setUint32(42, at, true);
    parts.push(head.buffer, n, data); index.push(entry.buffer, n);
    at += 30 + n.length + data.size; listed += 46 + n.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, many, true); end.setUint16(10, many, true); end.setUint32(12, listed, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...index, end.buffer], { type: 'application/zip' });
}

/**
 * Files in a zip by name. Stored ones are only pointed at, not read. Packed ones may grow to `most` bytes together: a small file can be made to unpack to more than a phone can hold.
 * Nothing is unpacked when the file `needs` is not in it, as in a Word document or somebody's photos: they are zip files too.
 */
export async function openZip(b: Blob, needs = '', most = 500e6): Promise<Map<string, Blob>> {
  const tail = new DataView(await b.slice(Math.max(0, b.size - 65557)).arrayBuffer()), out = new Map<string, Blob>();
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  const from = tail.getUint32(e + 16, true), list = new DataView(await b.slice(from, from + tail.getUint32(e + 12, true)).arrayBuffer()), all: { name: string; o: number }[] = [];
  for (let o = 0; o + 46 <= list.byteLength && list.getUint32(o, true) === 0x02014b50;) {
    const n = list.getUint16(o + 28, true);
    all.push({ name: new TextDecoder().decode(new Uint8Array(list.buffer, o + 46, n)), o });
    o += 46 + n + list.getUint16(o + 30, true) + list.getUint16(o + 32, true);
  }
  if (needs && !all.some((x) => x.name === needs)) throw new Error('a zip file of something else');
  for (const { name, o } of all) {
    const how = list.getUint16(o + 10, true), size = list.getUint32(o + 20, true), full = list.getUint32(o + 24, true), at = list.getUint32(o + 42, true);
    const head = new DataView(await b.slice(at, at + 30).arrayBuffer()), start = at + 30 + head.getUint16(26, true) + head.getUint16(28, true), data = b.slice(start, start + size);
    if (how === 0) out.set(name, data);
    else if (how === 8) {
      if ((most -= full) < 0) throw new RangeError('zip');
      out.set(name, new Blob([inflateSync(new Uint8Array(await data.arrayBuffer()), { out: new Uint8Array(full) }) as Uint8Array<ArrayBuffer>]));
    }
  }
  return out;
}
