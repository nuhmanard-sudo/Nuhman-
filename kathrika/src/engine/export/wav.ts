/** 16-bit WAV file from planar samples. */
export function wav(ch: (Float32Array | Int16Array)[], sr: number): Blob {
  const n = ch[0].length, c = ch.length, buf = new ArrayBuffer(44 + n * c * 2), v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * c * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * c * 2, true);
  const out = new Int16Array(buf, 44);
  ch.forEach((s, k) => { const f = s instanceof Float32Array; for (let i = 0; i < n; i++) out[i * c + k] = f ? Math.max(-32768, Math.min(32767, Math.round(s[i] * 32767))) : s[i]; });
  return new Blob([buf], { type: 'audio/wav' });
}
