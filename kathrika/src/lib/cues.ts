/** Caption files: reads SRT, VTT, LRC and ASS, writes SRT. */

export interface Cue { start: number; end: number; text: string }
/** Reads SRT, VTT, LRC and ASS. */
export function parseCues(s: string): Cue[] {
  s = s.replace(/\r/g, '').replace(/^\uFEFF/, '');
  const sec = (h: string | undefined, m: string, x: string) => +(h ?? 0) * 3600 + +m * 60 + +x.replace(',', '.');
  const out: Cue[] = [];
  if (/^\s*Dialogue:/m.test(s)) {
    // the columns are named in the line "Format: …" of the part [Events]; the words come last and may hold commas themselves
    const cols = (s.slice(Math.max(0, s.search(/^\[Events\]/m))).match(/^Format:(.*)$/m)?.[1] ?? 'Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text').split(',').map((c) => c.trim().toLowerCase()), a = cols.indexOf('start'), b = cols.indexOf('end');
    for (const m of s.matchAll(/^\s*Dialogue:(.*)$/gm)) {
      const f = m[1].split(','), at = (c: number) => { const [h, mi, x] = (f[c] ?? '').trim().split(':'); return sec(h, mi, x ?? ''); };
      const line = f.slice(cols.length - 1).join(','), text = /\{[^}]*\\p[1-9]/.test(line) ? '' : line.replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ').trim(); // \p: a drawing, no words
      if (text && at(b) > at(a)) out.push({ start: at(a), end: at(b), text });
    }
    return out.sort((x, y) => x.start - y.start);
  }
  if (/-->/.test(s)) {
    const re = /(?:(\d+):)?(\d{1,2}):(\d{1,2}[.,]\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{1,2}[.,]\d{1,3})[^\n]*\n([\s\S]*?)(?=\n\s*\n|\n\d+\s*\n\s*(?:\d+:)?\d{1,2}:\d{1,2}[.,]|$)/g;
    for (const m of s.matchAll(re)) { const text = m[7].replace(/<[^>]+>|\{[^}]*\}/g, '').trim(); if (text) out.push({ start: sec(m[1], m[2], m[3]), end: sec(m[4], m[5], m[6]), text }); }
    return out;
  }
  for (const line of s.split('\n')) {
    const tags = [...line.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)], text = line.replace(/\[[^\]]*\]|<[^>]*>/g, '').trim();
    for (const g of tags) out.push({ start: +g[1] * 60 + +g[2].replace(':', '.'), end: 0, text });
  }
  out.sort((a, b) => a.start - b.start);
  out.forEach((c, i) => { c.end = Math.min(out[i + 1]?.start ?? c.start + 4, c.start + 8); });
  return out.filter((c) => c.text);
}

export function toSrt(list: { start: number; dur: number; text: string }[]): string {
  const f = (s: number) => { const ms = Math.round(s * 1000), p = (n: number, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
  return list.map((c, i) => `${i + 1}\n${f(c.start)} --> ${f(c.start + c.dur)}\n${c.text}\n`).join('\n');
}
