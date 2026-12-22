/** First screen: start something, or carry on with a draft. */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { TEMPLATES } from '@/data/templates';
import { deleteAsset } from '@/engine/media/assets';
import type { Project } from '@/engine/model';
import { assetIds } from '@/engine/ops';
import { db, durable } from '@/lib/db';
import { newBeat, newCollage, newFromAssets, newFromFiles, newLyrics, newPhoto, newSlideshow, newTextVideo, PICTURES } from './actions';
import { Icon, Logo, type IconName } from './icons';
import { lang, setLang, t } from './i18n';
import { confirmBox, drafts, loadDrafts, openProject, promptBox, screen, type Draft } from './state';
import { TemplateCard } from './templates';
import { clock } from './timeline';
import { startFilming } from './camera';
import { chooseFiles } from './widgets';

const FEATURED = ['onam-pookkalam', 'wed-gold', 'reel-beat', 'lyr-glow', 'travel-kerala', 'bday-pop', 'biz-offer', 'eid-crescent', 'quote-paper', 'news-lower'];

export function Home() {
  const list = drafts.value, menu = useSignal<string | null>(null);
  useEffect(() => { void loadDrafts(); }, []);
  const open = async (d: Draft) => { const p = await db.get<Project>('projects', d.id).catch(() => undefined); if (p) openProject(p); };
  const drop = async (d: Draft) => {
    menu.value = null;
    if (!(await confirmBox(t('confirm_delete'), t('delete'), true))) return;
    const p = await db.get<Project>('projects', d.id).catch(() => undefined);
    await db.del('projects', d.id).catch(() => {}); await db.del('kv', 'thumb:' + d.id).catch(() => {});
    if (p) { // files that no other draft uses go too, or the phone fills up unseen
      const rest = await db.all<Project>('projects').catch(() => []), kept = new Set(rest.flatMap((x) => [...assetIds(x)]));
      for (const id of assetIds(p)) if (!kept.has(id) && !/^(sfx|music|scene|color):/.test(id)) await deleteAsset(id);
    }
    await loadDrafts();
  };
  const rename = async (d: Draft) => { menu.value = null; const v = await promptBox(t('name'), d.name, t('save')); if (v === null) return; const p = await db.get<Project>('projects', d.id); if (p) { await db.put('projects', p.id, { ...p, name: v.trim() }); await loadDrafts(); } };
  const from = (f: (l: File[]) => unknown, accept = PICTURES, many = true) => async () => { const l = await chooseFiles(accept, many); if (l.length) void f(l); };
  const quick: [IconName, string, () => void][] = [
    ['camera', t('camera'), () => startFilming(newFromAssets)], ['image', t('photo_edit'), from(newPhoto, 'image/*', false)], ['collage', t('collage'), from(newCollage)], ['beat', t('beat_video'), from(newBeat)],
    ['text', t('poster'), newTextVideo], ['caption', t('lyrics'), () => void newLyrics()], ['stepr', t('slideshow'), from(newSlideshow)],
    ['font', t('fml_tool'), () => { screen.value = 'fml'; }], ['style', t('my_fonts'), () => { screen.value = 'fonts'; }],
  ];
  const show = [...FEATURED.map((id) => TEMPLATES.find((x) => x.id === id)).filter((x) => !!x), ...TEMPLATES].filter((x, i, a) => a.indexOf(x) === i).slice(0, 10);
  return (
    <div class="page home">
      <header class="brand"><Logo s={34} /><h1>{lang.value === 'ml' ? 'കത്രിക' : 'Kathrika'}</h1><div class="seg sm"><button type="button" class={lang.value === 'ml' ? 'on' : ''} lang="ml" onClick={() => setLang('ml')}>മലയാളം</button><button type="button" class={lang.value === 'en' ? 'on' : ''} lang="en" onClick={() => setLang('en')}>English</button></div></header>
      <button type="button" class="hero" onClick={async () => { const f = await chooseFiles(PICTURES); if (f.length) void newFromFiles(f); }}>
        <span class="cutline"><Icon n="cut" s={22} w={1.8} /></span><b>{t('new_project')}</b><small>{t('new_hint')}</small><i><Icon n="plus" s={26} w={2.2} /></i>
      </button>
      <div class="quick">{quick.map(([ic, l, f]) => <button type="button" key={l} onClick={f}><Icon n={ic} s={24} /><span>{l}</span></button>)}</div>
      <section><h2>{t('templates')}<button type="button" class="tx" onClick={() => { screen.value = 'templates'; }}>{t('see_all')} ({TEMPLATES.length})</button></h2><div class="tstrip">{show.map((d) => <TemplateCard key={d.id} d={d} w={116} />)}</div></section>
      <section>
        <h2>{t('drafts')}</h2>
        {!durable && <p class="hint bad">{t('not_kept')}</p>}
        {!list.length && <p class="hint">{t('no_drafts')}</p>}
        <div class="drafts">{list.map((d) => (
          <div class="draft" key={d.id}>
            <button type="button" class="dr-o" onClick={() => void open(d)}><span class="dr-t">{d.thumb ? <img src={d.thumb} alt="" /> : <Icon n="video" s={26} />}<em>{d.photo ? <Icon n="image" s={13} /> : clock(d.dur)}</em></span><b>{d.name || t('untitled')}</b><small>{new Date(d.updated).toLocaleDateString(lang.value === 'ml' ? 'ml' : undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></button>
            <button type="button" class="ib" aria-label={`${t('more')}: ${d.name}`} aria-expanded={menu.value === d.id} onClick={() => { menu.value = menu.value === d.id ? null : d.id; }}><Icon n="more" s={20} /></button>
            {menu.value === d.id && <div class="menu"><button type="button" onClick={() => void rename(d)}><Icon n="edit" s={18} />{t('rename')}</button><button type="button" class="bad" onClick={() => void drop(d)}><Icon n="trash" s={18} />{t('delete')}</button></div>}
          </div>
        ))}</div>
      </section>
    </div>
  );
}
