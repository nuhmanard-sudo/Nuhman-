/** Keeping a project as a template, sending work to other phones, and opening what was sent. */
import { signal, useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { Asset } from '@/engine/media/assets';
import { uid, type Id, type Project } from '@/engine/model';
import { db } from '@/lib/db';
import { canShare, saveFile, shareFile } from '@/platform';
import { size } from './clock';
import { chooseFiles } from './files';
import { Icon } from './icons';
import { t } from './i18n';
import { backup, BY, Foreign, forOthers, openParcel, packGift, takeIn, type Gift } from './parcel';
import { asTemplate, keepTemplates, ownPictures, ownTemplates, templateOf, type OwnTemplate } from './projects';
import { busy, confirmBox, prefs, say, sayKept, screen, setPref } from './state';
import { chosen, goTemplates } from './templates';

/** A project about to be kept as a template, or a template about to be sent. */
export const sharing = signal<{ keep: Project } | { send: OwnTemplate } | null>(null);
/** Opens the page on which a project becomes a template. */
export async function toTemplate(id: Id) { const p = await db.get<Project>('projects', id).catch(() => undefined); if (p) sharing.value = { keep: p }; }

const fileName = (kind: string, name: string) => `Kathrika ${kind}${name.replace(/[^\p{L}\p{M}\p{N} _-]/gu, '').trim().slice(0, 60)}`.trim();

/* ------------------------------------------------------------------ backups */

/** Saves a backup of some projects, or of everything. */
export async function saveBackup(ids: Id[] | null, name = '') {
  busy.value = { text: t('packing'), done: 0 };
  try {
    const b = await backup(ids, (done) => { busy.value = { text: t('packing'), done }; }), day = new Date().toLocaleDateString('sv');
    busy.value = null;
    sayKept(await saveFile(b, `${fileName('', name) === 'Kathrika' ? 'Kathrika backup' : fileName('', name)} ${day}.zip`), 'backup_saved');
  } catch (e) { console.error(e); busy.value = null; say(e instanceof RangeError ? 'backup_big' : 'save_failed'); }
}

/* ------------------------------------------------------------------ opening what was sent */

const ZIP = '.zip,application/zip,application/x-zip-compressed';
/** Asks for a file with projects or templates, and opens it. */
export async function openSaved() { const [f] = await chooseFiles(ZIP, false); if (f) await openFile(f); }
/** `sent`: it comes from another app, so nobody has said yet that projects should come back. */
export async function openFile(f: Blob, sent = false) {
  busy.value = { text: t('unpacking') };
  try {
    const o = await openParcel(f);
    if (sent && o.b.projects.length) { busy.value = null; if (!(await confirmBox(t('restore_ask'), t('look_at')))) return; }
    busy.value = { text: t('unpacking'), done: 0 };
    const got = await takeIn(o, (done) => { busy.value = { text: t('unpacking'), done }; }), all = [...got.templates, ...got.had];
    busy.value = null;
    if (got.projects) { if (sent) screen.value = 'home'; return say(`${t('restored')} ${got.projects}`); }
    if (!all.length) return say('backup_bad', undefined, 5000);
    goTemplates('mine');
    if (all.length === 1) chosen.value = templateOf(all[0]);
    say(got.templates.length ? 'tpl_got' : 'tpl_had');
  } catch (e) {
    console.error(e); busy.value = null;
    const full = (e as Error).name === 'QuotaExceededError';
    say(e instanceof Foreign ? (e.newer ? 'newer' : 'backup_bad') : full ? 'no_space' : 'backup_bad', undefined, 5000);
  }
}

/* ------------------------------------------------------------------ the two pages */

export function Sharing() { const s = sharing.value; return !s ? null : 'keep' in s ? <Keep key={s.keep.id} p={s.keep} /> : <Send key={s.send.id} x={s.send} />; }
const close = () => { sharing.value = null; };
const Head = ({ says }: { says: string }) => <header class="top"><button type="button" class="ib" aria-label={t('close')} onClick={close}><Icon n="close" /></button><b>{says}</b></header>;
const Field = ({ says, more, value, most, on }: { says: string; more?: string; value: string; most: number; on(v: string): void }) => (
  <label class="rep-w">{says}<input class="in" dir="auto" maxLength={most} enterKeyHint="done" value={value} onInput={(e) => on(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />{more && <small>{more}</small>}</label>
);
const Pic = ({ a }: { a: Asset }) => (a.thumb ? <img src={a.thumb} alt="" /> : <Icon n={a.kind === 'audio' ? 'music' : a.kind === 'video' ? 'video' : 'image'} s={22} />);

/** The project as a template: its name, its maker, and which of the person's own pictures others put theirs in place of. */
function Keep({ p }: { p: Project }) {
  const pics = useMemo(() => ownPictures(p), [p]), name = useSignal(p.name), by = useSignal(prefs.peek().maker), stay = useSignal<ReadonlySet<Id>>(new Set(pics.filter((x) => x.fixed).map((x) => x.a.id)));
  const swap = (id: Id) => { const s = new Set(stay.peek()); if (!s.delete(id)) s.add(id); stay.value = s; };
  const keep = async () => {
    const maker = by.peek().trim();
    setPref({ maker });
    const ok = await keepTemplates([{ id: uid('t'), name: name.peek().trim() || t('untitled'), by: maker || undefined, p: asTemplate(p, stay.peek()) }, ...ownTemplates.peek()]);
    close();
    if (ok) say('tpl_kept', { label: t('see_all'), run: () => goTemplates('mine') }); else say('save_failed', undefined, 5000);
  };
  return (
    <div class="xp shr" role="dialog" aria-label={t('make_template')}>
      <Head says={t('make_template')} />
      <div class="xp-b">
        <Field says={t('tpl_name')} value={name.value} most={80} on={(v) => { name.value = v; }} />
        <Field says={t('maker')} more={t('maker_hint')} value={by.value} most={BY} on={(v) => { by.value = v; }} />
        {!!pics.length && (
          <>
            <h3>{t('tpl_pics')}</h3>
            <p class="hint">{t('tpl_pics_hint')}</p>
            <div class="shr-g">{pics.map(({ a }) => {
              const on = stay.value.has(a.id);
              return <button type="button" key={a.id} class={on ? 'on' : ''} aria-pressed={on} aria-label={`${a.name}: ${t(on ? 'tpl_stay' : 'tpl_swap')}`} onClick={() => swap(a.id)}><Pic a={a} /><span><Icon n={on ? 'lock' : 'replace'} s={15} />{t(on ? 'tpl_stay' : 'tpl_swap')}</span></button>;
            })}</div>
          </>
        )}
      </div>
      <footer class="xp-f"><button type="button" class="btn pri big" onClick={() => void keep()}><Icon n="template" s={21} />{t('save')}</button></footer>
    </div>
  );
}

/** What goes to other people with a template and what does not, before it goes. */
function Send({ x }: { x: OwnTemplate }) {
  const gift = useSignal<Gift | null>(null), by = useSignal(x.by ?? prefs.peek().maker), ready = useSignal<{ by: string; b: Blob } | null>(null), at = useRef(0);
  useEffect(() => {
    const stop = new AbortController();
    forOthers(x, stop.signal).then((g) => { if (!stop.signal.aborted) gift.value = g; }, (e) => { if (stop.signal.aborted) return; console.error(e); say('save_failed'); close(); });
    return () => stop.abort();
  }, []);
  const g = gift.value, who = by.value.trim();
  const pack = async () => { const n = ++at.current, name = by.peek().trim(), b = await packGift(gift.peek()!, name); if (n === at.current) ready.value = { by: name, b }; };
  // packed ahead: a browser opens its list of apps only right after a tap
  useEffect(() => { if (!g || ready.peek()?.by === who) return; ready.value = null; const w = setTimeout(() => void pack().catch((e) => { console.error(e); say(e instanceof RangeError ? 'backup_big' : 'save_failed', undefined, 5000); }), at.current ? 500 : 0); return () => clearTimeout(w); }, [g, who]);
  const b = ready.value?.b, name = `${fileName('template ', x.name)}.zip`, share = canShare(new Blob(['PK'], { type: 'application/zip' }), name);
  const send = async () => {
    if (!b) return;
    if (!x.got && who !== (x.by ?? '')) { setPref({ maker: who }); await keepTemplates(ownTemplates.peek().map((y) => (y.id === x.id ? { ...y, by: who || undefined } : y))); }
    const r = share ? await shareFile(b, name) : await saveFile(b, name);
    if (r === 'cancelled') return;
    if (!share || r === 'failed') { if (!sayKept(r)) return; }
    close();
  };
  return (
    <div class="xp shr" role="dialog" aria-label={t('tpl_send')}>
      <Head says={t('tpl_send')} />
      <div class="xp-b">
        <p class="shr-n"><Icon n="template" s={22} /><b dir="auto">{x.name}</b>{b && <small>{size(b.size)}</small>}</p>
        {x.got ? !!x.by && <p class="hint">{t('made_by')} <bdi>{x.by}</bdi></p> : <Field says={t('maker')} more={t('maker_hint')} value={by.value} most={BY} on={(v) => { by.value = v; }} />}
        {!g && <p class="hint">{t('packing')} …</p>}
        {!!g?.stay && <p class="shr-i"><Icon n="lock" s={20} /><span>{t('tpl_private')}</span></p>}
        {!!g?.files.length && <><p class="shr-i"><Icon n="share" s={20} /><span>{t('tpl_along')}</span></p><ul class="shr-l">{g.files.map(({ a, b: f }) => <li key={a.id}><i><Pic a={a} /></i><span dir="auto">{a.name}</span><small>{size(f.size)}</small></li>)}</ul></>}
        {!!g?.fonts.length && <p class="shr-i"><Icon n="font" s={20} /><span>{t('tpl_fonts')} <b>{[...new Set(g.fonts.map((f) => f.name))].join(', ')}</b><small>{t('tpl_fonts_hint')}</small></span></p>}
        {!!g?.lost.length && <p class="shr-i bad"><Icon n="warn" s={20} /><span>{t('tpl_lost')} <b>{g.lost.join(', ')}</b></span></p>}
      </div>
      <footer class="xp-f"><button type="button" class="btn pri big" disabled={!b} onClick={() => void send()}><Icon n={share ? 'share' : 'download'} s={21} />{t(share ? 'share' : 'save_phone')}</button></footer>
    </div>
  );
}
