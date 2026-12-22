/** Template gallery, full preview with music, and putting the person's clips in. */
import { signal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { TEMPLATE_CATS, TEMPLATES, type TemplateDef } from '@/data/templates';
import { soundLibrary } from '@/engine/audio/pcm';
import { isStill, type Asset } from '@/engine/media/assets';
import { duration, srcSpan, uid, type MediaItem, type Project } from '@/engine/model';
import { replaceAsset } from '@/engine/ops';
import { importAll, PICTURES } from './actions';
import { Icon } from './icons';
import { nameOf, t } from './i18n';
import { dropTemplate, ownTemplates, templateOf } from './projects';
import { confirmBox, openProject, screen, thePlayer, view } from './state';
import { star, starred, used, useShelf } from './shelf';
import { Thumb } from './thumbs';
import { clock } from './timeline';
import { chooseFiles, IconBtn, useHold } from './widgets';

const made = new Map<string, Project>();
export const templateProject = (d: TemplateDef): Project => made.get(d.id) ?? made.set(d.id, d.make()).get(d.id)!;
export const chosen = signal<TemplateDef | null>(null);

const first = signal<string | undefined>(undefined);
/** Opens the gallery, at a category if one is given. */
export function goTemplates(cat?: string) { first.value = cat; chosen.value = null; screen.value = 'templates'; }

export function TemplateCard({ d, w, hold }: { d: TemplateDef; w: number; hold?: () => void }) {
  const p = templateProject(d), h = Math.round(w * Math.min(1.5, p.h / p.w));
  return (
    <button type="button" class="tcard" style={{ width: w }} {...useHold(hold ?? (() => star('template', d.id)), () => { if (!hold) used('template', d.id); chosen.value = d; screen.value = 'templates'; })}>
      <span style={{ height: h }}><Thumb p={p} w={w} h={Math.round((w * p.h) / p.w)} loop={Math.min(12, duration(p))} />{starred('template', d.id) && <i class="cell-s"><Icon n="star" s={13} /></i>}</span>
      <b>{nameOf(d)}</b>
    </button>
  );
}

/** Fills the places in order. Extra places reuse the same clips from a later moment. */
export function fillTemplate(d: TemplateDef, files: Asset[]): Project {
  let p: Project = { ...structuredClone(templateProject(d)), id: uid('p'), created: Date.now(), updated: Date.now(), name: nameOf(d), template: d.id.startsWith('own:') ? undefined : d.id };
  if (!files.length) return p;
  const used = new Map<string, number>();
  const spots = [...p.main, ...p.layers].filter((m): m is MediaItem => m.kind === 'media' && m.slot !== undefined).sort((a, b) => a.slot! - b.slot!);
  for (const m of spots) {
    const a = files[m.slot! % files.length], from = used.get(a.id) ?? 0, need = srcSpan(m);
    const start = isStill(a) || a.dur < need ? 0 : from + need > a.dur ? (from % Math.max(0.1, a.dur - need)) : from;
    if (!isStill(a)) used.set(a.id, start + need);
    p = replaceAsset(p, m.id, a.id, start);
  }
  return p;
}

export function Templates() {
  const own = ownTemplates.value, shelf = useShelf('template', TEMPLATES, TEMPLATE_CATS, [['all', `${t('all')} (${TEMPLATES.length})`], ...(own.length || first.peek() === 'mine' ? [['mine', t('my_templates')] as [string, string]] : [])], first.peek()), d = chosen.value, wide = Math.min(window.innerWidth, 1100), n = wide > 900 ? 5 : wide > 600 ? 4 : wide > 440 ? 3 : 2, w = Math.floor((wide - 16 * 2 - 12 * (n - 1)) / n);
  if (d) return <TemplateView d={d} />;
  return (
    <div class="page">
      <header class="top"><IconBtn n="back" label={t('back')} onClick={() => { screen.value = 'home'; }} /><b>{t('templates')}</b></header>
      {shelf.tabs}
      {shelf.field}
      <div class="tgrid" style={{ gridTemplateColumns: `repeat(${n}, ${w}px)` }}>{shelf.at === 'mine' ? own.map((x) => <TemplateCard key={x.id} d={templateOf(x)} w={w} hold={async () => { if (await confirmBox(`${t('delete')}: ${x.name}?`, t('delete'), true)) await dropTemplate(x.id); }} />) : shelf.items.map((x) => <TemplateCard key={x.id} d={x} w={w} />)}</div>
      {shelf.at === 'mine' && <p class="hint">{t(own.length ? 'my_tpl_hint' : 'my_tpl_none')}</p>}
    </div>
  );
}

function TemplateView({ d }: { d: TemplateDef }) {
  const p = useMemo(() => structuredClone(templateProject(d)), [d]), pl = thePlayer(), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pl) return;
    box.current!.prepend(pl.comp.canvas as HTMLCanvasElement);
    view.value = p;
    pl.loop = true;
    const fit = () => { const r = box.current!.getBoundingClientRect(); pl.setBox(r.width, r.height); };
    const ro = new ResizeObserver(fit);
    ro.observe(box.current!);
    pl.seek(0);
    // with sound from the first beat if that is quick, else the sound joins as soon as it is there
    let on = true;
    void Promise.race([soundLibrary().catch(() => {}), new Promise((r) => setTimeout(r, 300))]).then(() => { if (on) void pl.play(0); });
    return () => { on = false; ro.disconnect(); pl.loop = false; pl.pause(); view.value = null; };
  }, [d]);
  const leave = () => { chosen.value = null; };
  const start = (files: Asset[]) => { const q = fillTemplate(d, files); view.value = null; openProject(q); chosen.value = null; };
  const time = pl?.time.value ?? 0, end = duration(p);
  return (
    <div class="page tview">
      <header class="top"><IconBtn n="back" label={t('back')} onClick={leave} /><b>{nameOf(d)}</b></header>
      <div class="tbox" onClick={() => pl?.toggle()}><div ref={box} style={{ aspectRatio: `${p.w}/${p.h}`, '--ar': p.w / p.h }} /></div>
      <div class="tbar"><i style={{ width: `${end ? (time / end) * 100 : 0}%` }} /></div>
      <footer>
        <p class="hint">{clock(end)}{d.slots ? ` · ${d.slots} ${t('slots_hint')}` : ''}</p>
        <button type="button" class="btn pri big" onClick={async () => {
          if (!d.slots) return start([]);
          const files = await chooseFiles(PICTURES);
          if (!files.length) return;
          const got = (await importAll(files)).filter((a) => a.kind === 'video' || a.kind === 'image');
          if (got.length) start(got);
        }}><Icon n={d.slots ? 'image' : 'edit'} s={21} />{d.slots ? t('fill_slots') : t('use_template')}</button>
        {!!d.slots && <button type="button" class="tx" onClick={() => start([])}>{t('edit_text_only')}</button>}
      </footer>
    </div>
  );
}
