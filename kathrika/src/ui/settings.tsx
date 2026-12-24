/** Settings, storage, backups, and who made what. */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { native, photosBridge, room } from '@/platform';
import { version } from '../../package.json';
import { assets, type Asset } from '@/engine/media/assets';
import { lightSize } from '@/engine/media/light';
import { bytesOf, MODELS } from '@/engine/recognise/models';
import { ZIP_MOST } from '@/lib/zip';
import { fonts } from '@/engine/text/fonts';
import { MAKER } from '@/data/maker';
import { adChoices, adState, wakeAds } from './ads';
import { size } from './clock';
import { right } from './files';
import { myFonts } from './fontstore';
import { Icon, Logo } from './icons';
import { appName, lang, setLang, t } from './i18n';
import { tabs } from './langs';
import { clearUnused, unusedFiles } from './projects';
import { OnlyWeek, UnkeptCard } from './room';
import { dropModel, keptModels, lookForModels } from './speech';
import { PreviewQuality } from './panels/arrange';
import { reporting } from './report';
import { openSaved, saveBackup } from './share';
import { confirmBox, drafts, loadDrafts, prefs, say, screen, setPref } from './state';
import { IconBtn, Seg, Slider, Toggle } from './widgets';

/** What the app is built from. Names and licences stay as their makers wrote them. */
const CREDITS: [string, string][] = [
  ['Swathanthra Malayalam Computing: word list', 'CC BY-SA 4.0'], ['FML / ML-TT glyph maps', 'CC0'], ['Kalkandam', 'MIT'],
  ['Mediabunny', 'MPL-2.0'], ['FFmpeg (AAC)', 'LGPL-2.1'], ['Preact, fflate', 'MIT'], ['Capacitor', 'MIT'],
  // the two speech models are not part of the app: whoever wants captions from speech fetches one
  ['Koyal Malayalam ASR 120M, Adalat AI', 'CC BY 4.0'], ['Shruti, Udgam Labs (from Cactus Whistle)', 'Apache 2.0'], ['ONNX Runtime, onnx-asr', 'MIT'],
];

/** Whether this app can show the phone's photos and videos itself, once it is allowed to: only the Android app, and only a build that asks for it. */
const ownGallery = () => !!photosBridge() && right.value?.access !== 'none';

/** The privacy policy. Both stores want it inside the app under this very name, as well as on a web page of the maker's. */
function Privacy({ ads }: { ads: boolean }) {
  return (
    <details class="pol">
      <summary>{t('privacy')}</summary>
      {(['pp_stay', ownGallery() ? 'pp_pick_here' : 'pp_pick', 'pp_online', 'pp_speech', 'pp_share'] as const).map((k) => <p key={k}>{t(k)}</p>)}
      {/* an iPhone's own backup takes the app's files along; on Android the app keeps them out of Google's (allowBackup is off) */}
      <p>{t(native() ? 'pp_keep' : 'pp_keep_web')}{native() === 'ios' && ` ${t('pp_keep_ios')}`}</p>
      {ads && <p>{t('pp_ads')}</p>}
      {MAKER.name && MAKER.contact && <p>{t('pp_who').replace('{n}', MAKER.name).replace('{c}', MAKER.contact)}</p>}
      {MAKER.page && <p><a href={MAKER.page} target="_blank" rel="noopener noreferrer">{t('pp_page')}</a></p>}
    </details>
  );
}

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
  const p = prefs.value, spare = useSignal<Asset[]>([]), left = useSignal<{ all?: number; free?: number }>({}), copies = useSignal(0), own = [...assets.value.values()].reduce((s, a) => s + a.size, 0), letters = myFonts.value.reduce((s, f) => s + f.data.byteLength + f.raw.byteLength, 0), free = spare.value.reduce((s, a) => s + a.size, 0), ad = adState.value;
  const look = async () => { spare.value = await unusedFiles().catch(() => []); copies.value = await lightSize(); const r = await room().catch(() => null); left.value = r ? { free: r.free } : { all: (await navigator.storage?.estimate?.().catch(() => undefined))?.quota }; };
  useEffect(() => { void loadDrafts(); void look(); void wakeAds(); void lookForModels(); }, []);
  return (
    <div class="page set">
      <header class="top"><IconBtn n="back" label={t('back')} onClick={() => { screen.value = 'home'; }} /><b>{t('settings')}</b></header>
      <section><h2>{t('language')}</h2><Seg opts={[['ml', 'മലയാളം'], ['en', 'English']]} value={lang.value} onPick={setLang} /></section>
      <section>
        <h2>{t('editing')}</h2>
        <Slider label={t('photo_len')} value={p.photo} min={0.5} max={10} step={0.5} def={3} unit="s" onInput={(photo) => setPref({ photo })} />
        <Toggle label={t('snap')} on={p.snap} onSet={(snap) => setPref({ snap })} />
        <PreviewQuality />
        {native() === 'android' && <>
          <div class="fl"><span>{t('pick_from')}</span></div>
          <Seg opts={[...(ownGallery() ? [['app', t('pick_app')] as const] : []), ['gallery', t('gallery')], ['android', t('pick_android')]]} value={p.from === 'app' && !ownGallery() ? 'gallery' : p.from} onPick={(from) => setPref({ from })} />
          <p class="hint">{t(ownGallery() ? 'pick_hint_app' : 'pick_hint')}</p>
        </>}
        <Toggle label={t('light_on')} hint={`${t('light_hint')}${copies.value ? ` ${t('light_now')}: ${size(copies.value)}` : ''}`} on={p.light} onSet={(light) => { setPref({ light }); if (!light) copies.value = 0; }} />
        <button type="button" class="li" onClick={() => { screen.value = 'langs'; }}><Icon n="globe" s={21} /><span>{t('langs')}<small>{tabs.value.map((x) => x.name).join(' · ')}</small></span><Icon n="next" s={18} /></button>
        <button type="button" class="li" onClick={() => { screen.value = 'fonts'; }}><Icon n="font" s={21} /><span>{t('my_fonts')}<small>{myFonts.value.length ? `${myFonts.value.length} · ${size(letters)}` : t('fonts_hint')}</small></span><Icon n="next" s={18} /></button>
      </section>
      <section>
        <h2>{t('storage')}</h2>
        <UnkeptCard />
        <p class="hint">{t('stays_here')}</p>
        <OnlyWeek />
        <div class="li"><Icon n="save" s={21} /><span>{t('used_now')}<small>{size(own + letters)}{left.value.all ? ` / ${size(left.value.all)}` : ''} · {t('drafts')}: {drafts.value.length}{left.value.free !== undefined && ` · ${t('room_left').replace('{n}', size(left.value.free))}`}</small></span></div>
        <button type="button" class="li" disabled={!spare.value.length} onClick={async () => { if (!(await confirmBox(`${t('clear_unused')}: ${size(free)}?`, t('delete'), true))) return; await clearUnused(); await look(); say('cleared'); }}><Icon n="trash" s={21} /><span>{t('clear_unused')}<small>{spare.value.length ? `${spare.value.length} ${t('files_word')} · ${size(free)}` : t('nothing_unused')}</small></span></button>
        {keptModels.value.map((m) => (
          <button key={m} type="button" class="li" onClick={async () => { if (await confirmBox(`${t('sp_kept')}: ${t('delete')} ${size(bytesOf(MODELS[m]))}?`, t('delete'), true)) await dropModel(m); }}>
            <Icon n="mic" s={21} /><span>{t('sp_kept')}: {t(m === 'koyal' ? 'sp_ml' : 'sp_small')}<small>{size(bytesOf(MODELS[m]))} · {t('sp_kept_hint')}</small></span><Icon n="trash" s={18} />
          </button>
        ))}
        <button type="button" class="li" disabled={own > ZIP_MOST} onClick={() => void saveBackup(null)}><Icon n="download" s={21} /><span>{t('backup_all')}<small>{t(own > ZIP_MOST ? 'backup_big' : 'backup_hint')}</small></span></button>
        <button type="button" class="li" onClick={() => void openSaved()}><Icon n="undo" s={21} /><span>{t('restore')}<small>{t('restore_hint')}</small></span></button>
      </section>
      <section class="abt">
        <h2>{t('about_app')}</h2>
        <div class="li"><Logo s={26} /><span>{appName()} {version}<small>{t('free_sounds')}</small></span></div>
        <button type="button" class="li" onClick={() => { reporting.value = true; }}><Icon n="warn" s={21} /><span>{t('report')}<small>{t('report_row')}</small></span><Icon n="next" s={18} /></button>
        <button type="button" class="li" onClick={() => { reporting.value = true; }}><Icon n="check" s={21} /><span>{t('trial')}<small>{t('trial_row')}</small></span><Icon n="next" s={18} /></button>
        {ad?.has && (ad.choices ? <button type="button" class="li" onClick={() => void adChoices()}><Icon n="lock" s={21} /><span>{t('ad_choices')}<small>{t('ads_hint')}</small></span><Icon n="next" s={18} /></button> : <div class="li"><Icon n="info" s={21} /><span>{t('ads')}<small>{t('ads_hint')}</small></span></div>)}
        <Privacy ads={!!ad?.has} />
        <details><summary>{t('credits')}</summary><FontNames />{CREDITS.map(([a, b]) => <p key={a}>{a}<small>{b}</small></p>)}<LicenceTexts /></details>
      </section>
    </div>
  );
}
