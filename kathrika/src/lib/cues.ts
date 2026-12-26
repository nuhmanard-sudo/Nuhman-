/** Caption files: reads SRT, VTT, LRC and ASS, writes SRT. */

export interface Cue { start: number; end: number; text: string }

/** Signs that nobody writes: those that no keyboard has, and places among all letters of the world where there is none. A photo or a film read as text is full of them. */
const ODD = /[\0-\x08\x0E-\x19\x1C-\x1F\uE000-\uEFFF]|\p{Cn}/gu;
/** How files begin that have few odd signs and are no text all the same: a picture of one colour, a document full of words, a quiet sound, a tune. */
const OTHER = /^(?:\xFF\xD8\xFF|%PDF-|BM[^]{4}\0{4}|RIFF[^]{4}(?:WAVE|AVI )|II\*\0|MM\0\*|MThd\0)/;

/** The words of a text file, however they are stored: "Unicode" in Notepad means two bytes a letter, and programs for FML and ML-TT fonts write one byte each.
 *  Undefined when it is no text at all: a phone lets people choose a photo, a film or a Word document here as well. Such a film may be larger than the phone's memory. */
export async function readText(f: Blob): Promise<string | undefined> {
  if (f.size > 2e6) return undefined; // the words of a long film are a tenth of that, and a chat of some megabytes would keep a phone busy for many seconds
  const b = new Uint8Array(await f.arrayBuffer());
  if (OTHER.test(String.fromCharCode(...b.subarray(0, 16)))) return undefined;
  const s = letters(b);
  return (s.match(ODD)?.length ?? 0) > 2 + s.length / 50 ? undefined : s;
}
function letters(b: Uint8Array<ArrayBuffer>): string {
  const as = (kind: string) => new TextDecoder(kind).decode(b);
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return as(b[0] === 0xff ? 'utf-16le' : 'utf-16be');
  // without that mark at the beginning, digits and spaces give it away: one of their two bytes is empty
  const n = Math.min(b.length, 4000), empty = [0, 0];
  for (let i = 0; i < n; i++) if (!b[i]) empty[i % 2]++;
  if (Math.max(...empty) > n / 20) return as(empty[1] > empty[0] ? 'utf-16le' : 'utf-16be');
  const s = as('utf-8');
  return (s.match(/\uFFFD/g)?.length ?? 0) > (s.match(/[^\0-\x7F\uFFFD]/g)?.length ?? 0) ? as('windows-1252') : s;
}

/** Reads SRT, VTT, LRC and ASS. In FML and ML-TT `code` brackets are letters, and only what is plainly a mark is taken out. */
export function parseCues(s: string, code = false): Cue[] {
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
    for (const m of s.matchAll(re)) { const text = m[7].replace(code ? /<[^>]+>|\{\\[^}]*\}/g : /<[^>]+>|\{[^}]*\}/g, '').trim(); if (text) out.push({ start: sec(m[1], m[2], m[3]), end: sec(m[4], m[5], m[6]), text }); }
    return out;
  }
  for (const line of s.split('\n')) {
    const time = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g, tags = [...line.matchAll(time)], text = line.replace(code ? time : /\[[^\]]*\]/g, '').replace(/<[^>]*>/g, '').trim();
    for (const g of tags) out.push({ start: +g[1] * 60 + +g[2].replace(':', '.'), end: 0, text });
  }
  out.sort((a, b) => a.start - b.start);
  out.forEach((c, i) => { c.end = Math.min(out[i + 1]?.start ?? c.start + 4, c.start + 8); });
  return out.filter((c) => c.text);
}

/** Lines that say something and have no time, among others that have one. */
export const untimed = (s: string): string[] => (/-->|^\s*Dialogue:/m.test(s) ? [] : s.split('\n').filter((l) => !/\[\d{1,3}:\d/.test(l)).map((l) => l.replace(/\[[^\]]*\]/g, '').trim()).filter(Boolean));

export function toSrt(list: { start: number; dur: number; text: string }[]): string {
  const f = (s: number) => { const ms = Math.round(s * 1000), p = (n: number, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
  return list.map((c, i) => `${i + 1}\n${f(c.start)} --> ${f(c.start + c.dur)}\n${c.text}\n`).join('\n');
}
