/** Settings, storage, backups, and who made what. */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { version } from '../../package.json';
import { assets, type Asset } from '@/engine/media/assets';
import { lightSize } from '@/engine/media/light';
import { ZIP_MOST } from '@/lib/zip';
import { saveFile } from '@/platform';
import { fonts } from '@/engine/text/fonts';
import { chooseFiles } from './files';
import { myFonts } from './fontstore';
import { Icon, Logo } from './icons';
import { lang, setLang, t } from './i18n';
import { tabs } from './langs';
import { backup, clearUnused, restore, unusedFiles } from './projects';
import { PreviewQuality } from './panels/arrange';
import { reporting } from './report';
import { busy, confirmBox, drafts, loadDrafts, prefs, say, sayKept, screen, setPref } from './state';
import { IconBtn, Seg, Slider, Toggle } from './widgets';

export const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

/** Saves a backup of some projects, or of everything. */
export async function saveBackup(ids: string[] | null, name = '') {
  busy.value = { text: t('packing'), done: 0 };
  try {
    const b = await backup(ids, (done) => { busy.value = { text: t('packing'), done }; }), day = new Date().toLocaleDateString('sv');
    busy.value = null;
    const r = await saveFile(b, `Kathrika ${name.replace(/[^\p{L}\p{M}\p{N} _-]/gu, '').trim() || 'backup'} ${day}.zip`);
    sayKept(r, 'backup_saved');
  } catch (e) { console.error(e); busy.value = null; say(e instanceof RangeError ? 'backup_big' : 'save_failed'); }
}
export async function openBackup() {
  const f = (await chooseFiles('.zip,application/zip', false))[0];
  if (!f) return;
  busy.value = { text: t('unpacking'), done: 0 };
  try { const n = await restore(f, (done) => { busy.value = { text: t('unpacking'), done }; }); busy.value = null; say(`${t('restored')} ${n}`); } catch (e) { console.error(e); busy.value = null; say('backup_bad'); }
}

/** What the app is built from. Names and licences stay as their makers wrote them. */
const CREDITS: [string, string][] = [
  ['Swathanthra Malayalam Computing: word list', 'CC BY-SA 4.0'], ['FML / ML-TT glyph maps', 'CC0'], ['Kalkandam', 'MIT'],
  ['Mediabunny', 'MPL-2.0'], ['FFmpeg (AAC)', 'LGPL-2.1'], ['Preact, fflate', 'MIT'], ['Capacitor', 'MIT'],
];

/** The names of all fonts. There are hundreds, so they stay folded in. */
function FontNames() {
  const l = [...fonts.values()].filter((f) => !f.custom && f.script !== 'phone').map((f) => f.name);
  return <details><summary>{t('font')}: {l.length}<small>SIL Open Font License 1.1, Apache License 2.0</small></summary><p>{l.join(', ')}</p></details>;
}

/** The licences word for word. They are long, so they are only read when someone asks. */
function LicenceTexts() {
  const text = useSignal('');
  const read = async () => { if (!text.value) text.value = (await Promise.all(['licenses.txt', 'fonts/LICENSES.txt'].map((f) => fetch('./' + f).then((r) => (r.ok ? r.text() : f), () => f)))).join('\n\n'); };
  return <details class="lic" onToggle={(e) => { if (e.currentTarget.open) void read(); }}><summary>{t('licence_texts')}</summary><pre>{text.value}</pre></details>;
}

export function SettingsPage() {
  const p = prefs.value, spare = useSignal<Asset[]>([]), room = useSignal<{ used?: number; all?: number }>({}), copies = useSignal(0), own = [...assets.value.values()].reduce((s, a) => s + a.size, 0), letters = myFonts.value.reduce((s, f) => s + f.data.byteLength + f.raw.byteLength, 0), free = spare.value.reduce((s, a) => s + a.size, 0);
  const look = async () => { spare.value = await unusedFiles(); copies.value = await lightSize(); const e = await navigator.storage?.estimate?.().catch(() => undefined); room.value = { used: e?.usage, all: e?.quota }; };
  useEffect(() => { void loadDrafts(); void look(); }, []);
  return (
    <div class="page set">
      <header class="top"><IconBtn n="back" label={t('back')} onClick={() => { screen.value = 'home'; }} /><b>{t('settings')}</b></header>
      <section><h2>{t('language')}</h2><Seg opts={[['ml', 'മലയാളം'], ['en', 'English']]} value={lang.value} onPick={setLang} /></section>
      <section>
        <h2>{t('editing')}</h2>
        <Slider label={t('photo_len')} value={p.photo} min={0.5} max={10} step={0.5} def={3} unit="s" onInput={(photo) => setPref({ photo })} />
        <Toggle label={t('snap')} on={p.snap} onSet={(snap) => setPref({ snap })} />
        <PreviewQuality />
        <Toggle label={t('light_on')} hint={`${t('light_hint')}${copies.value ? ` ${t('light_now')}: ${size(copies.value)}` : ''}`} on={p.light} onSet={(light) => { setPref({ light }); if (!light) copies.value = 0; }} />
        <button type="button" class="li" onClick={() => { screen.value = 'langs'; }}><Icon n="globe" s={21} /><span>{t('langs')}<small>{tabs.value.map((x) => x.name).join(' · ')}</small></span><Icon n="next" s={18} /></button>
        <button type="button" class="li" onClick={() => { screen.value = 'fonts'; }}><Icon n="font" s={21} /><span>{t('my_fonts')}<small>{myFonts.value.length ? `${myFonts.value.length} · ${size(letters)}` : t('fonts_hint')}</small></span><Icon n="next" s={18} /></button>
      </section>
      <section>
        <h2>{t('storage')}</h2>
        <p class="hint">{t('stays_here')}</p>
        <div class="li"><Icon n="save" s={21} /><span>{t('used_now')}<small>{size(own + letters)}{room.value.all ? ` / ${size(room.value.all)}` : ''} · {t('drafts')}: {drafts.value.length}</small></span></div>
        <button type="button" class="li" disabled={!spare.value.length} onClick={async () => { if (!(await confirmBox(`${t('clear_unused')}: ${size(free)}?`, t('delete'), true))) return; await clearUnused(); await look(); say('cleared'); }}><Icon n="trash" s={21} /><span>{t('clear_unused')}<small>{spare.value.length ? `${spare.value.length} ${t('files_word')} · ${size(free)}` : t('nothing_unused')}</small></span></button>
        <button type="button" class="li" disabled={own > ZIP_MOST} onClick={() => void saveBackup(null)}><Icon n="download" s={21} /><span>{t('backup_all')}<small>{t(own > ZIP_MOST ? 'backup_big' : 'backup_hint')}</small></span></button>
        <button type="button" class="li" onClick={() => void openBackup()}><Icon n="undo" s={21} /><span>{t('restore')}<small>{t('restore_hint')}</small></span></button>
      </section>
      <section class="abt">
        <h2>{t('about_app')}</h2>
        <div class="li"><Logo s={26} /><span>{lang.value === 'ml' ? 'കത്രിക' : 'Kathrika'} {version}<small>{t('free_sounds')}</small></span></div>
        <button type="button" class="li" onClick={() => { reporting.value = true; }}><Icon n="warn" s={21} /><span>{t('report')}<small>{t('report_row')}</small></span><Icon n="next" s={18} /></button>
        <details><summary>{t('credits')}</summary><FontNames />{CREDITS.map(([a, b]) => <p key={a}>{a}<small>{b}</small></p>)}<LicenceTexts /></details>
      </section>
    </div>
  );
}
