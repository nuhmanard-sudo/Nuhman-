/** "Report a problem": what the app knows about a fault, to read first and then to pass on, or not. Nothing leaves the phone by itself. */
import { signal, useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { version } from '../../package.json';
import { duration, every, type Project } from '@/engine/model';
import { cutFacts } from '@/engine/cut/cut';
import { assetOf, assets } from '@/engine/media/assets';
import { hdrFacts } from '@/engine/media/hdr';
import { bitrateFor, sizeFor } from '@/engine/export/export';
import { waysFor } from '@/engine/export/ways';
import { db, durable, waiting } from '@/lib/db';
import { notes, type Note } from '@/lib/notes';
import { canShare, copyText, ends, hosted, native, photosBridge, pickedFrom, room, saveFile, shareFile } from '@/platform';
import { right, seeRight } from './files';
import { trial, trialFacts } from '@/trial/trial';
import { adFacts } from './ads';
import { Icon } from './icons';
import { lang, t } from './i18n';
import { lookForModels, speechFacts } from './speech';
import { binned, drafts, prefs, say, sayKept, thePlayer, whole } from './state';
import { Trial } from './trial';

export const reporting = signal(false);

const when = (at: number) => { const d = new Date(at), two = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
const gb = (b = 0) => `${(b / 1e9).toFixed(1)} GB`;

/** What a project is made of, in numbers. No names, no words. */
export function shapeOf(p: Project): string {
  const n = new Map<string, number>(), add = (k: string, by: number) => { if (by) n.set(k, (n.get(k) ?? 0) + by); };
  let big = '', most = 0;
  every(p, (i) => {
    const a = i.kind === 'media' || i.kind === 'audio' ? assetOf(i.asset) : undefined;
    add(i.kind === 'media' ? a?.kind ?? 'missing file' : i.kind === 'audio' ? 'sound' : i.kind, 1);
    if (i.kind === 'media') { add('effect', i.fx?.length ?? 0); add('cut-out', i.cut ? 1 : 0); }
    if (a?.mime && a.w * a.h > most) { most = a.w * a.h; big = `${a.kind} ${a.w} x ${a.h}${a.fps ? ` ${Math.round(a.fps)} fps` : ''} ${a.mime}`; }
  });
  return `${p.w} x ${p.h}, ${Math.round(duration(p))} s, ${[...n].map(([k, v]) => `${v} ${k}`).join(', ') || 'empty'}${big ? `; largest: ${big}` : ''}`;
}

/** A name, and what the names of saved files make of it: export.tsx, KathrikaPlugin.java, share.tsx. */
const forms = (n: string) => [n, n.replace(/[\\/:*?"<>|]+/g, ' ').trim(), n.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '_'), n.replace(/[^\p{L}\p{M}\p{N} _-]/gu, '').trim().slice(0, 60)];
/** The last part of a path, when it is a file that a person may have named. */
const FILE = /(\/[^/\s]*)?\/[^/\n]*?\.(mp4|m4v|mov|webm|3gp|mkv|avi|m4a|mp3|wav|aac|ogg|opus|flac|jpe?g|png|gif|webp|hei[cf]|avif|bmp|svg|zip|srt|lrc|vtt|ass|ssa|txt|[to]tf|woff2?|cube)(?!\w)/gi, OWN = /^\/(data|fonts|icons|nets|sounds|speech|assets)$/;
/** Leaves out the names of projects and files, should one stand in a message. In a path also those that the app does not know: a phone may tell of a file whose project is gone. */
export function without(text: string, names: Iterable<string>): string {
  text = text.replace(FILE, (all, dir: string | undefined, kind: string) => (OWN.test(dir ?? '') ? all : `${dir ?? ''}/(file).${kind}`));
  for (const n of [...new Set([...names].flatMap(forms))].filter((x) => x.trim().length > 2).sort((a, b) => b.length - a.length)) text = text.replaceAll(n, '(name)');
  return text;
}

/** Whatever takes too long or is not to be had is left out. */
const soon = <T,>(p: Promise<T> | undefined, ms = 4000) => Promise.race([p, new Promise<undefined>((r) => { setTimeout(r, ms); })]).catch(() => undefined);
const lines = (l: readonly Note[]) => [...l].reverse().map((x) => `  ${when(x.at)}  ${x.text}${x.n > 1 ? `  (${x.n} times)` : ''}`);

async function facts(): Promise<string> {
  const gl = thePlayer()?.comp.g.gl, more = gl?.getExtension('WEBGL_debug_renderer_info'), nav = navigator as Navigator & { deviceMemory?: number };
  // Which encoder would write an upright film of each size, and whether the phone's chip does it: upright, lying on its side, or not at all, in which case
  // a program encodes, several times slower. That is the first thing to know about a phone whose films take long
  // A slow phone needs a while for all the questions behind that. What it has said by then stands in the report, the most common size first
  const films = async () => {
    const l: string[] = [];
    let all = false;
    await soon((async () => {
      for (const [s, fps] of [[1080, 30], [1080, 60], [1440, 30], [2160, 30], [2160, 60]]) {
        const [w, h] = sizeFor({ w: 1080, h: 1920 }, s), [way] = await waysFor(w, h, fps, bitrateFor(w, h, fps, 'normal'), false, 'chip');
        l.push(`${s}p ${fps} ${way ? `${way.codec}${way.untold ? ' (slowly)' : ''}${way.side ? ' on its side for the chip' : way.soft ? ' by the program' : ''}` : 'no'}`);
      }
      all = true;
    })(), 7000);
    return l.length ? `${l.join(', ')}${all ? '' : ', the rest took too long to ask'}` : undefined;
  };
  await soon(lookForModels(), 2000);
  const from = (await soon(pickedFrom(), 2000)) ?? '';
  await soon(seeRight(), 2000);
  const own = photosBridge() ? right.peek()?.access : undefined;
  // the projects too: when the storage itself is stuck, which is when somebody needs this report, it must come all the same
  const [stored, kept, phone, writes, closed, found, bright] = await Promise.all([soon(nav.storage?.estimate?.()), soon(nav.storage?.persisted?.()), soon(room()), films(), soon(ends()), soon(db.most<Project>('projects')), soon(hdrFacts(), 7000)]), all = found?.list ?? [];
  const p = whole() ?? [...all].sort((a, b) => b.updated - a.updated)[0], faults = notes('fault'), made = notes('film'), starts = notes('start');
  const out = [
    `Kathrika ${version}, ${native() ? `${native() === 'ios' ? 'iPhone' : 'Android'} app` : hosted() ? 'claude.ai page' : 'web page'}, ${when(Date.now())}`,
    nav.userAgent,
    `Screen ${innerWidth} x ${innerHeight} (${devicePixelRatio.toFixed(2)}), ${nav.hardwareConcurrency ?? '?'} cores${nav.deviceMemory ? `, ${nav.deviceMemory} GB of memory` : ''}, language ${lang.peek()}`,
    gl ? `Graphics ${String(gl.getParameter(more?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))}, up to ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}` : 'Graphics: none',
    `Films: ${writes ?? 'no answer'}`,
    `Numbers of HDR clips: ${bright ?? 'no answer'}`,
    `Storage ${stored?.quota ? gb(stored.usage) + (phone?.how ? '' : ` of ${gb(stored.quota)}`) : 'unknown'}${phone ? `, ${gb(phone.free)} of ${gb(phone.all)} free on the phone` : ''}, ${!durable ? 'not kept' : phone?.how ? `${phone.kept ? 'safe' : 'may be cleared when the phone is full'} (${phone.how})` : kept ? 'kept' : 'may be cleared by the browser'}${waiting.peek() ? ', no room for the latest changes' : ''}`,
    ...(cutFacts() ? [`Background removal: ${cutFacts()}`] : []),
    ...(adFacts() ? [`Ads: ${adFacts()}`] : []),
    ...(speechFacts() ? [`Captions from speech: ${speechFacts()}`] : []),
    ...(from ? [`Photos and videos: ${prefs.peek().from === 'android' ? "Android's picker, as chosen in the settings; otherwise " : prefs.peek().from === 'app' && own && own !== 'none' ? `the app's own gallery, which ${{ all: 'may see all of them', some: 'sees those that were picked for it', no: 'may not see them' }[own]}; otherwise ` : ''}${from}`] : []),
    `Projects: ${found ? `${all.length}${found.lost.length ? `, and ${found.lost.length} that cannot be read` : ''}` : 'no answer from the storage'}${p ? `. The last one: ${shapeOf(p)}` : ''}`,
    ...(trial.peek() ? ['', `Test of this phone, ${when(trial.peek()!.at)}`, ...trialFacts()] : []),
    ...(made.length ? ['', 'Last films', ...lines(made)] : []),
    ...(starts.length ? ['', 'Starts after the app had been closed', ...lines(starts)] : []),
    ...(closed?.length ? ['', 'Closed by the phone', ...closed.map((x) => `  ${when(x.at)}  ${x.why}${x.mb ? `, ${x.mb} MB` : ''}${x.part ? `, ${x.part}` : ''}${x.text ? `: ${x.text}` : ''}`)] : []),
    '', ...(faults.length ? ['Went wrong', ...lines(faults)] : ['Nothing that went wrong was noticed.']),
  ].join('\n');
  // also the names that the page still knows: when the storage gave no answer, its list is empty, and a name could stand in a message of the phone
  return without(out, [...all.map((x) => x.name), ...[...drafts.peek(), ...binned.peek()].map((d) => d.name), whole()?.name ?? '', ...[...assets.peek().values()].flatMap((a) => [a.name, a.name.replace(/\.\w{2,5}$/, '')])]);
}

export function Report() {
  const told = useSignal(''), known = useSignal(''), text = `${told.value.trim() ? `${told.value.trim()}\n\n` : ''}${known.value}`, look = () => void facts().then((x) => { known.value = x; }, (e) => { known.value = String(e); });
  useEffect(look, []);
  const file = () => new Blob([text], { type: 'text/plain' }), name = `Kathrika ${new Date().toLocaleString('sv').slice(0, 16).replace(/[-: ]/g, '')}.txt`, share = canShare(new Blob(['.'], { type: 'text/plain' }), name);
  return (
    <div class="xp rep" role="dialog" aria-label={t('report')}>
      <header class="top"><button type="button" class="ib" aria-label={t('close')} onClick={() => { reporting.value = false; }}><Icon n="close" /></button><b>{t('report')}</b></header>
      <div class="xp-b">
        <label class="rep-w">{t('what_happened')}<textarea class="in" rows={4} dir="auto" value={told.value} onInput={(e) => { told.value = e.currentTarget.value; }} /></label>
        <Trial onEnd={look} />
        <h3>{t('report_facts')}</h3>
        <p class="hint">{t('report_hint')}</p>
        <pre lang="en" dir="ltr">{known.value || '…'}</pre>
      </div>
      <footer class="xp-f xp-a">
        <button type="button" class="btn big" disabled={!known.value} onClick={async () => { say((await copyText(text)) ? 'copied_text' : 'copy_failed'); }}><Icon n="copy" s={20} />{t('copy')}</button>
        <button type="button" class="btn pri big" disabled={!known.value} onClick={async () => { const r = await (share ? shareFile : saveFile)(file(), name); if (!share || r !== 'shared') sayKept(r); }}><Icon n={share ? 'share' : 'download'} s={21} />{t(share ? 'share' : 'save_phone')}</button>
      </footer>
    </div>
  );
}
