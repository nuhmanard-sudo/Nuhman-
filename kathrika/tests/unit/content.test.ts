import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as D from '@/data';
import { TEMPLATES, TEMPLATE_CATS } from '@/data/templates';
import { TUNES } from '@/data/templates/kit';
import { TITLE_CATS, TITLES } from '@/data/titles';
import { MUSIC } from '@/data/audio/music';
import { SFX_LEN } from '@/data/audio/lengths.gen';
import { PACKS } from '@/data/audio/recorded.gen';
import { SFX, SFX_CATS } from '@/data/audio/sfx';
import { duration, every, newProject, type LayerItem, type Project } from '@/engine/model';
import { placeTitle } from '@/engine/ops';
import { fonts } from '@/engine/text/fonts';

const music = new Map(MUSIC.map((m) => [m.id, m])), sounds = new Set(SFX.map((s) => s.id));
/** Everything in a project that does not exist in the libraries. */
function unknown(p: Project): string[] {
  const bad: string[] = [], need = (ok: unknown, what: string) => { if (!ok) bad.push(what); };
  const asset = (id: string) => { const [k, v] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1).split('?')[0]]; need(k === 'scene' ? D.sceneById(v) : k === 'color' ? /^#[0-9a-f]{6}$/i.test(v) : k === 'sfx' ? sounds.has(v) : k === 'music' ? music.has(v) : false, id); };
  every(p, (i) => {
    if ('asset' in i) asset(i.asset);
    if ('filter' in i && i.filter) need(D.filterById(i.filter.id), 'filter ' + i.filter.id);
    if (i.kind === 'fx') need(D.fxById(i.fx.id), 'fx ' + i.fx.id);
    if (i.kind === 'sticker') need(D.stickerById(i.sticker), 'sticker ' + i.sticker);
    if (i.kind === 'text') { need(fonts.has(i.style.font), 'font ' + i.style.font); for (const a of Object.values(i.anim ?? {})) if (a) need(D.textAnimById(a.id), 'anim ' + a.id); need(i.text.trim(), 'empty text'); }
    if (i.kind === 'media') { for (const f of i.fx ?? []) need(D.fxById(f.id), 'fx ' + f.id); if (i.trans) need(D.transById(i.trans.id), 'trans ' + i.trans.id); }
    if (i.kind === 'media' || i.kind === 'sticker') for (const a of Object.values(i.anim ?? {})) if (a) need(D.clipAnimById(a.id), 'anim ' + a.id);
    need(i.dur > 0.05 && i.start >= 0, `${i.kind} at ${i.start} for ${i.dur}`);
  });
  return bad;
}
const same = (l: readonly { id: string }[]) => expect(new Set(l.map((x) => x.id)).size).toBe(l.length);

describe('ready-made content', () => {
  it('knows the length of every sound effect (else run tools/sound-lengths.mjs)', () => { expect(Object.keys(SFX_LEN).sort()).toEqual(SFX.map((x) => x.id).sort()); expect(Math.min(...Object.values(SFX_LEN))).toBeGreaterThan(0.01); });
  it('has every recorded sound in its pack (else run tools/sounds.mjs)', () => {
    const cats = new Set(SFX_CATS.map((c) => c[0])), all = PACKS.flatMap((p) => p[2]);
    expect(readdirSync('public/sounds').sort()).toEqual(PACKS.map((p) => `${p[0]}.mp3`).sort());
    for (const [file, cat, sounds] of PACKS) {
      const data = readFileSync(`public/sounds/${file}.mp3`);
      expect(cats.has(cat), file).toBe(true);
      let at = 0;
      for (const [id, name, ml, bytes, ms, gain] of sounds) {
        expect(data.readUInt16BE(at) & 0xffe0, id).toBe(0xffe0); // each begins with an MP3 frame
        expect(name && ml, id).toBeTruthy(); expect(ms, id).toBeGreaterThan(10); expect(Math.abs(gain), id).toBeLessThan(20);
        at += bytes;
      }
      expect(at, file).toBe(data.length);
    }
    expect(new Set([...all.map((s) => s[0]), ...SFX.map((s) => s.id)]).size).toBe(all.length + SFX.length);
    // pcm.ts knows a recording by the beginning of its id
    expect(all.every((s) => /^[ew]-/.test(s[0])) && !SFX.some((s) => /^[ew]-/.test(s.id))).toBe(true);
  });
  it('has no id twice', () => { for (const l of [TEMPLATES, TITLES, D.EFFECTS, D.TRANSITIONS, D.FILTERS, D.STICKERS, D.SCENES, D.TEXT_PRESETS, D.TEXT_ANIMS, D.CLIP_ANIMS, MUSIC, SFX]) same(l); });
  it('has a name in both languages', () => {
    for (const x of [...TEMPLATES, ...TITLES, ...D.EFFECTS, ...D.TRANSITIONS, ...D.FILTERS, ...D.STICKERS, ...D.SCENES, ...D.TEXT_PRESETS, ...MUSIC, ...SFX] as { id: string; name: string; ml?: string }[]) { expect(x.name, x.id).toBeTruthy(); expect(x.ml, x.id).toBeTruthy(); }
  });
  it('keeps the music speeds the templates count on', () => { for (const [id, bpm] of Object.entries(TUNES)) expect(music.get(id)?.bpm, id).toBe(bpm); });
  const SPOKEN = ['travel-vlog', 'cine-doc', 'news-lower', 'news-breaking', 'tube-review', 'tube-podcast', 'tube-chapter'];
  it('builds every template from things that exist', () => {
    const cats = new Set(TEMPLATE_CATS.map((c) => c[0]));
    for (const d of TEMPLATES) {
      const p = d.make(), slots = new Set([...p.main, ...p.layers].flatMap((i) => (i.kind === 'media' && i.slot !== undefined ? [i.slot] : [])));
      expect(unknown(p), d.id).toEqual([]);
      expect(cats.has(d.cat as never), d.id).toBe(true);
      expect([...slots].sort((a, b) => a - b), d.id).toEqual(Array.from({ length: d.slots }, (_, k) => k));
      // the person's own clips are only heard where somebody speaks in them; everywhere else the template has its music
      if (!SPOKEN.includes(d.id)) expect([...p.main, ...p.layers].filter((i) => i.kind === 'media' && i.slot !== undefined && !i.muted).map((i) => i.id), `${d.id} is not muted`).toEqual([]);
      expect(duration(p), d.id).toBeGreaterThan(3); expect(duration(p), d.id).toBeLessThan(65);
    }
  });
  it('builds every title, on canvases of any shape', () => {
    const cats = new Set(TITLE_CATS.map((c) => c[0]));
    for (const d of TITLES) {
      const { layers, dur } = d.make();
      expect(cats.has(d.cat as never), d.id).toBe(true);
      expect(layers.some((l) => l.kind === 'text'), d.id).toBe(true);
      expect(dur, d.id).toBeGreaterThan(2); expect(dur, d.id).toBeLessThan(9);
      for (const [w, h] of [[1080, 1920], [1920, 1080], [1080, 1080]]) {
        const l = placeTitle({ w, h }, { layers, at: d.at }, 1, 'g') as LayerItem[];
        expect(unknown(newProject({ w, h, layers: l })), d.id).toEqual([]);
        for (const i of l) { expect(i.group).toBe('g'); if ('tf' in i) { expect(Math.abs(i.tf.x), `${d.id} ${w}`).toBeLessThan(0.5); expect(Math.abs(i.tf.y), `${d.id} ${w}`).toBeLessThan(0.5); } if (i.kind === 'text') for (const m of i.marks ?? []) expect(m.b).toBeLessThanOrEqual(i.text.split(/\s+/).length); }
      }
    }
  });
});
