/**
 * Chrome's H.264 encoder on some Android phones writes the flags of a film's kind into its description the wrong way round, 03 instead of c0. No browser can read the name that is made of
 * them ("avc1.420329"): what had been written could not be checked, and such a film was read the slow way as a clip. The right flags stand in the film's own head, which the description holds too.
 */
export function righted<T extends VideoDecoderConfig>(c: T): T {
  if (!/^avc[13]\./.test(c.codec) || !c.description) return c;
  const d = c.description, b = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d);
  // 1, kind, flags, level, how long lengths are, how many heads, the length of the first one in two bytes, and that itself: what it is, kind, flags, level. The last two flags of a kind are always 0
  if (!(b[2] & 3) || b.length < 12 || (b[8] & 31) !== 7 || b[9] !== b[1]) return c;
  const description = b.slice(); description[2] = b[10] & 0xfc;
  return { ...c, codec: c.codec.slice(0, 5) + [...description.subarray(1, 4)].map((x) => x.toString(16).padStart(2, '0')).join(''), description };
}
