/** First screen: start something, or carry on with a draft. */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { TEMPLATES } from '@/data/templates';
import type { Project } from '@/engine/model';
import { within } from '@/engine/stop';
import { db, durable } from '@/lib/db';
import { newBeat, newCollage, newFromAssets, newFromFiles, newLyrics, newPhoto, newSlideshow, newTextVideo, PICTURES } from './actions';
import { Icon, Logo, type IconName } from './icons';
import { MAX_CELLS } from '@/engine/collage';
import { appName, lang, setLang, t } from './i18n';
import { BIN_DAYS, binProjects, copyProject, deleteForever, dropUnread, learnOf, renameProject, unbin } from './projects';
import { OnlyWeek, UnkeptCard } from './room';
import { exporting } from './export';
import { cutShort, isOpen, left } from './left';
import { openSaved, saveBackup, toTemplate } from './share';
import { binned, confirmBox, drafts, listed, loadDrafts, openProject, say, screen, unread, type Draft } from './state';
import { goTemplates, TemplateCard } from './templates';
import { clock } from './timeline';
import { startFilming } from './camera';
import { chooseFiles, ready, Strip, TileName } from './widgets';

const FEATURED = ['onam-pookkalam', 'wed-gold', 'reel-beat', 'lyr-glow', 'travel-kerala', 'bday-pop', 'biz-offer', 'eid-crescent', 'quote-paper', 'news-lower'];

/**
 * Reads a project to open it: undefined when it is no longer there, null when the storage failed or gave no answer. A tap on a project must not stay
 * without any effect then, as it once did on a nearly full phone: the person is told, and the report of a problem keeps why.
 */
async function readProject(id: string): Promise<Project | null | undefined> {
  try { const p = await within(8000, db.get<Project>('projects', id), 'the storage'); if (p) await learnOf(p); return p; } catch (e) { console.warn('a project could not be read:', String(e)); return null; }
}

export function Home() {
  const every = drafts.value, lost = unread.value, menu = useSignal<string | null>(null), picked = useSignal<readonly string[] | null>(null), words = useSignal<string | null>(null), bin = useSignal(false), q = words.value?.trim().toLowerCase() ?? '', list = q ? every.filter((d) => d.name.toLowerCase().includes(q)) : every, many = picked.value;
  useEffect(() => { void loadDrafts(); }, []);
  // a project that is no longer there cannot be opened by trying once more: the list is read anew, and its tile goes
  const open = async (d: Draft) => { const p = await readProject(d.id); if (p) openProject(p); else if (p === null) say('no_open'); else void loadDrafts(); };
  const toBin = async (ids: string[]) => { menu.value = null; picked.value = null; await binProjects(ids); say('binned', { label: t('undo'), run: () => void unbin(ids) }); };
  const tap = (d: Draft) => { const l = picked.peek(); if (!l) return void open(d); picked.value = l.includes(d.id) ? l.filter((x) => x !== d.id) : [...l, d.id]; };
  const from = (f: (l: File[]) => unknown, accept = PICTURES, many: boolean | number = true) => async () => { const l = await chooseFiles(accept, many); if (l.length) void f(l); };
  const quick: [IconName, string, () => void][] = [
    ['camera', t('camera'), () => startFilming(newFromAssets)], ['image', t('photo_edit'), from(newPhoto, 'image/*', false)], ['collage', t('collage'), from(newCollage, PICTURES, MAX_CELLS)], ['beat', t('beat_video'), from(newBeat)],
    ['text', t('poster'), newTextVideo], ['caption', t('lyrics'), () => void newLyrics()], ['stepr', t('slideshow'), from(newSlideshow)],
    ['font', t('fml_tool'), () => { screen.value = 'fml'; }], ['style', t('my_fonts'), () => { screen.value = 'fonts'; }], ['gear', t('settings'), () => { screen.value = 'settings'; }],
  ];
  const show = [...FEATURED.map((id) => TEMPLATES.find((x) => x.id === id)).filter((x) => !!x), ...TEMPLATES].filter((x, i, a) => a.indexOf(x) === i).slice(0, 10);
  return (
    <div class="page home">
      <header class="brand"><Logo s={34} /><h1>{appName()}</h1><div class="seg sm"><button type="button" class={lang.value === 'ml' ? 'on' : ''} lang="ml" onClick={() => setLang('ml')}>മലയാളം</button><button type="button" class={lang.value === 'en' ? 'on' : ''} lang="en" onClick={() => setLang('en')}>English</button></div></header>
      <UnkeptCard />
      <Back />
      <button type="button" class="hero" onClick={async () => { const f = await chooseFiles(PICTURES); if (f.length) void newFromFiles(f); }}>
        <span class="cutline"><Icon n="cut" s={22} w={1.8} /></span><b>{t('new_project')}</b><small>{t('new_hint')}</small><i><Icon n="plus" s={26} w={2.2} /></i>
      </button>
      <div class="quick">{quick.map(([ic, l, f]) => <button type="button" key={l} onClick={f}><Icon n={ic} s={24} /><TileName name={l} /></button>)}</div>
      <section><h2>{t('templates')}<button type="button" class="tx" onClick={() => goTemplates()}>{t('see_all')} ({TEMPLATES.length})</button></h2><Strip class="tstrip">{show.map((d) => <TemplateCard key={d.id} d={d} w={116} />)}</Strip></section>
      <section>
        <h2>{t('drafts')}{every.length > 5 && <button type="button" class="ib" aria-label={t('search')} aria-pressed={words.value !== null} onClick={() => { words.value = words.peek() === null ? '' : null; }}><Icon n="search" s={20} /></button>}<button type="button" class="tx" onClick={() => { menu.value = null; if (every.length) picked.value = many ? null : []; else void openSaved(); }}>{t(!every.length ? 'restore' : many ? 'cancel' : 'choose_word')}</button></h2>
        {words.value !== null && <label class="find"><Icon n="search" s={17} /><input class="in" type="search" ref={ready} placeholder={t('search')} aria-label={t('search')} value={words.value} onInput={(e) => { words.value = e.currentTarget.value; }} /></label>}
        {!durable && <p class="hint bad">{t('not_kept')}</p>}
        <OnlyWeek />
        {lost?.length !== 0 && <div class="hint bad" role="alert">
          {t(lost ? 'unread_some' : 'unread_all').replace('{n}', `${lost?.length}`)}
          <div><button type="button" class="tx" onClick={() => void loadDrafts()}>{t('try_again')}</button>{lost && <button type="button" class="tx" onClick={async () => { if (await confirmBox(t('unread_drop'), t('delete'), true)) void dropUnread(lost); }}>{t('delete')}</button>}</div>
        </div>}
        {!every.length && lost?.length === 0 && <p class="hint">{t('no_drafts')}</p>}
        {!!q && !list.length && <p class="hint">{t('none_found')}</p>}
        <div class="drafts">{list.map((d) => (
          <div class="draft" key={d.id}>
            <button type="button" class={`dr-o ${many?.includes(d.id) ? 'on' : ''}`} aria-pressed={many ? many.includes(d.id) : undefined} onClick={() => tap(d)}><Shot d={d} />{many && <i class="dr-c">{many.includes(d.id) && <Icon n="check" s={16} w={2.6} />}</i>}<b dir="auto">{d.name || t('untitled')}</b><small>{day(d.updated)}</small></button>
            {!many && <button type="button" class="ib" aria-label={`${t('more')}: ${d.name}`} aria-expanded={menu.value === d.id} onClick={() => { menu.value = menu.value === d.id ? null : d.id; }}><Icon n="more" s={20} /></button>}
            {menu.value === d.id && (
              <div class="menu">
                {([['edit', 'rename', () => void renameProject(d.id, d.name)], ['copy', 'duplicate', () => void copyProject(d.id)], ['template', 'make_template', () => void toTemplate(d.id)], ['download', 'backup', () => void saveBackup([d.id], d.name)]] as const).map(([n, k, f]) => <button type="button" key={k} onClick={() => { menu.value = null; void f(); }}><Icon n={n} s={18} />{t(k)}</button>)}
                <button type="button" class="bad" onClick={() => void toBin([d.id])}><Icon n="trash" s={18} />{t('delete')}</button>
              </div>
            )}
          </div>
        ))}</div>
        {many && <div class="dr-b"><button type="button" class="tx" onClick={() => { picked.value = many.length === list.length ? [] : list.map((d) => d.id); }}>{t('all')}</button><span class="sp" /><button type="button" class="btn" disabled={!many.length} onClick={() => { picked.value = null; void saveBackup([...many]); }}><Icon n="download" s={18} />{t('backup')}</button><button type="button" class="btn bad" disabled={!many.length} onClick={() => void toBin([...many])}><Icon n="trash" s={18} />{t('delete')} ({many.length})</button></div>}
        {!!binned.value.length && !many && (
          <div class="bin">
            <button type="button" class="tx" aria-expanded={bin.value} onClick={() => { bin.value = !bin.peek(); }}><Icon n="trash" s={17} />{t('bin')} ({binned.value.length})</button>
            {bin.value && <><p class="hint">{t('bin_hint')}</p>{binned.value.map((d) => <div class="bin-i" key={d.id}><Shot d={d} /><span><b dir="auto">{d.name || t('untitled')}</b><small>{Math.max(1, Math.ceil(BIN_DAYS - (Date.now() - d.trash!) / 864e5))} {t('days_left')}</small></span><button type="button" class="pill" onClick={() => void unbin([d.id])}><Icon n="undo" s={17} />{t('bring_back')}</button><button type="button" class="ib" aria-label={`${t('delete')}: ${d.name}`} onClick={async () => { if (await confirmBox(t('confirm_delete'), t('delete'), true)) await deleteForever([d.id]); }}><Icon n="close" s={19} /></button></div>)}</>}
          </div>
        )}
      </section>
    </div>
  );
}

/** The way back to what was open when the app was closed without a word: by the phone, by a fault, or by hand. */
function Back() {
  const l = left.value, d = drafts.value.find((x) => x.id === l?.id);
  if (!l || (listed.value && !d && unread.value && !unread.value.includes(l.id))) return null; // it stays while that project cannot be read: then nobody knows whether it lies in the bin
  const go = async () => {
    const p = await readProject(l.id);
    if (!p) return p === undefined ? isOpen(null) : void say('no_open'); // null: only not now
    openProject(p, l.at);
    if (l.film && !p.photo) { cutShort.value = l.film; exporting.value = true; }
  };
  return (
    <div class="back">
      <button type="button" class="bk-o" onClick={() => void go()}>
        <span class="dr-t">{d?.thumb ? <img src={d.thumb} alt="" /> : <Icon n="video" s={24} />}</span>
        <span class="bk-t"><b>{t(l.film ? 'film_cut' : 'carry_on')}</b><small dir="auto">{l.film ? `${Math.round(l.film.done * 100)}% · ` : ''}{l.name || t('untitled')}</small></span>
        <Icon n="next" s={20} />
      </button>
      <button type="button" class="ib" aria-label={t('close')} onClick={() => isOpen(null)}><Icon n="close" s={18} /></button>
    </div>
  );
}
const day = (n: number) => new Date(n).toLocaleDateString(lang.value === 'ml' ? 'ml' : undefined, { day: 'numeric', month: 'short', year: new Date(n).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const Shot = ({ d }: { d: Draft }) => <span class="dr-t">{d.thumb ? <img src={d.thumb} alt="" /> : <Icon n="video" s={26} />}<em>{d.photo ? <Icon n="image" s={13} /> : clock(d.dur)}</em></span>;
