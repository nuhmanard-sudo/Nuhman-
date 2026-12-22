/** Where people add the languages they write in, also one that is not in the list. */
import { useSignal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { LANGS, REGIONS, type Lang } from '@/data/langs';
import { uid } from '@/engine/model';
import { needsOf } from '@/engine/text/scripts';
import { addLang, dropLang, setOwnLang, type OwnLang } from './langs';
import { Icon } from './icons';
import { catOf, lang, t } from './i18n';
import { importFonts } from './panels/text';
import { myFonts } from './fontstore';
import { prefs, say, screen } from './state';
import { IconBtn } from './widgets';

/** `done` is told which language was added, where one is enough. */
export function Languages({ done }: { done?(id: string): void }) {
  const q = useSignal(''), own = useSignal<OwnLang | null>(null), word = q.value.trim().toLowerCase(), had = prefs.value.langs;
  const named = (l: Lang) => (lang.value === 'ml' ? l.ml : l.en), hit = (l: Lang) => [l.en, l.ml, l.own].some((s) => s.toLowerCase().includes(word));
  const tap = (l: Lang) => { if (had.includes(l.id)) { if (done) done(l.id); else dropLang(l.id); return; } addLang(l.id); say(`${l.own}: ${t('lang_added')}`); done?.(l.id); };
  const groups = REGIONS.map(([r, ...n]) => ({ r, name: catOf([r, ...n]), list: LANGS[r].filter(hit) })).filter((g) => g.list.length);
  if (own.value) return <OwnForm o={own.value} set={(o) => { own.value = o; }} done={(o) => { own.value = null; if (o) done?.(o.id); }} />;
  return (
    <div class="lgs">
      <label class="find"><Icon n="search" s={17} /><input class="in" type="search" placeholder={t('find_lang')} aria-label={t('find_lang')} value={q.value} onInput={(e) => { q.value = e.currentTarget.value; }} /></label>
      {!word && prefs.value.ownLangs.length > 0 && <div class="lgg">{prefs.value.ownLangs.map((o) => <button type="button" key={o.id} class="lg on" onClick={() => { own.value = o; }}><span dir="auto">{o.name}<small dir="auto">{o.say}</small></span><Icon n="edit" s={19} /></button>)}</div>}
      {groups.map((g) => (
        <section key={g.r}>
          <h3>{g.name}</h3>
          <div class="lgg">{g.list.map((l) => { const on = had.includes(l.id); return <button type="button" key={l.id} class={`lg ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => tap(l)}><span lang={l.id}>{l.own}<small lang={lang.value}>{named(l)}</small></span><Icon n={on ? 'check' : 'plus'} s={19} /></button>; })}</div>
        </section>
      ))}
      <div class="lgx"><p class="hint">{t('other_lang_hint')}</p><button type="button" class="btn" onClick={() => { own.value = { id: uid('own'), name: q.peek().trim(), say: '', fonts: [] }; }}><Icon n="plus" s={19} />{t('other_lang')}</button></div>
    </div>
  );
}

function OwnForm({ o, set, done }: { o: OwnLang; set(o: OwnLang): void; done(o?: OwnLang): void }) {
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { top.current?.closest('.sheet-b,.page')?.scrollTo(0, 0); }, []); // the list it was opened from may have been scrolled far down
  const mine = myFonts.value.filter((f) => o.fonts.includes(f.id)), kept = prefs.value.ownLangs.some((x) => x.id === o.id), ready = !!o.name.trim() && (o.fonts.length > 0 || needsOf(o.say).size > 0);
  return (
    <div class="lgs form" ref={top}>
      <label>{t('lang_name')}<input class="in" value={o.name} dir="auto" autocomplete="off" onInput={(e) => set({ ...o, name: e.currentTarget.value })} /></label>
      <label>{t('lang_word')}<input class="in" value={o.say} dir="auto" autocomplete="off" onInput={(e) => set({ ...o, say: e.currentTarget.value })} /></label>
      <button type="button" class="btn" onClick={async () => { const got = await importFonts(true); if (got.length) set({ ...o, fonts: [...new Set([...o.fonts, ...got])] }); }}><Icon n="plus" s={19} />{t('import_font')}</button>
      {mine.length > 0 && <p class="hint">{mine.map((f) => f.name).join(', ')}</p>}
      <div class="row end">
        {kept && <button type="button" class="btn" onClick={() => { dropLang(o.id); done(); }}>{t('delete')}</button>}
        <button type="button" class="btn" onClick={() => done()}>{t('cancel')}</button>
        <button type="button" class="btn pri" disabled={!ready} onClick={() => { const n = { ...o, name: o.name.trim(), say: o.say.trim() || o.name.trim() }; setOwnLang(n); say(`${n.name}: ${t('lang_added')}`); done(n); }}>{t('save')}</button>
      </div>
    </div>
  );
}

export const LanguagesPage = () => (
  <div class="page">
    <header class="top"><IconBtn n="back" label={t('back')} onClick={() => { screen.value = 'settings'; }} /><b>{t('langs')}</b></header>
    <p class="hint">{t('langs_hint')}</p>
    <Languages />
  </div>
);
