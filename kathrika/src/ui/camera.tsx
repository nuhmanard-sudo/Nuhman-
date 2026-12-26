/** Filming inside the app: several takes, photos, timer, light, zoom, live filters and a script that rolls past the lens. */
import { signal, useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { EFFECTS, FILTERS } from '@/data';
import { Compositor } from '@/engine/gl/compositor';
import { filmName, lostTakes } from '@/engine/export/filmFile';
import { canFilm, closeCamera, film, mend, openCamera, setLens, snap, type Camera } from '@/engine/media/camera';
import { coming, deleteAsset, importFile, type Asset, type Look } from '@/engine/media/assets';
import { newMedia, newProject, type Crop } from '@/engine/model';
import { haptic, native, stayAwake } from '@/platform';
import { importAll, SEEN } from './actions';
import { chooseFiles } from './files';
import { Icon, type IconName } from './icons';
import { nameOf, t } from './i18n';
import { demo } from './panels/library';
import { Writer } from './panels/text';
import { starred } from './shelf';
import { confirmBox, say, thePlayer } from './state';
import { keepSnap, repaint, Thumb } from './thumbs';
import { clock } from './timeline';
import { Seg, Slider, Strip } from './widgets';

/** What the phone's back button does while the camera is open. */
export const leaveCamera = signal<(() => void) | null>(null);
interface Job { done(list: Asset[]): void; stills?: boolean }
export const filming = signal<Job | null>(null);
/** Opens the camera. `done` gets the takes, each with the look it was filmed with. `stills`: only photos are of use there. */
export const startFilming = (done: Job['done'], stills = false) => { thePlayer()?.pause(); filming.value = { done, stills }; };

interface Take { k: number; a?: Asset }
interface Script { on: boolean; text: string; speed: number; size: number }
const SCRIPT: Script = { on: false, text: '', speed: 5, size: 26 };
const load = (): Script => { try { return { ...SCRIPT, ...JSON.parse(localStorage.getItem('kathrika.script') ?? '{}') }; } catch { return SCRIPT; } };
const SHAPES = ['', '9:16', '4:5', '1:1', '16:9'], SIDES = [720, 1080, 2160], WAITS = [0, 3, 5, 10];
const next = <T,>(l: readonly T[], v: T): T => l[(l.indexOf(v) + 1) % l.length];
/** What a recording is called in the library. */
const called = (when: string, b: Blob) => `${t('camera')} ${when}.${!b.type.startsWith('video') ? 'jpg' : b.type.includes('mp4') ? 'mp4' : 'webm'}`;
/** Recordings over which the phone closed the app, or somebody did. Ends when they are found, and nobody can take them for old files any more. Then they are made whole and come into the library. */
export async function bringBack(): Promise<void> {
  const l = await lostTakes();
  void (async () => {
    for (const b of l) try {
      const began = new Date(parseInt(filmName(b)!)), whole = await mend(b);
      await importFile(whole, called(began.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), whole));
      say('cam_back', undefined, 9000);
    } catch (e) { console.warn('a recording could not be brought back', e); }
  })();
}
/** The part of a picture that a shape keeps, from its middle. */
const cropTo = (shape: string, w: number, h: number): Crop | undefined => { const [a, b] = shape.split(':').map(Number); if (!b || !w) return undefined; const k = a / b / (w / h); if (Math.abs(k - 1) < 0.01) return undefined; const cw = Math.min(1, k), ch = Math.min(1, 1 / k); return { x: (1 - cw) / 2, y: (1 - ch) / 2, w: cw, h: ch, turn: 0 }; };

export function CameraScreen() {
  const job = filming.value!, video = useRef<HTMLVideoElement>(null), cam = useSignal<Camera | null>(null), bad = useSignal<'' | 'cam_denied' | 'cam_none' | 'cam_slow'>(''), size = useSignal<[number, number]>([0, 0]);
  const front = useSignal(false), side = useSignal(1080), mode = useSignal<'video' | 'photo'>(job.stills ? 'photo' : 'video'), wait = useSignal(0), shape = useSignal(''), grid = useSignal(false), light = useSignal(false), zoom = useSignal(1);
  const look = useSignal<Look>({}), strip = useSignal<'' | 'filter' | 'fx'>(''), takes = useSignal<Take[]>([]), from = useSignal(0), sec = useSignal(0), count = useSignal(0), script = useSignal(load()), writing = useSignal(false), flash = useSignal(false);
  const rec = useRef<ReturnType<typeof film> | null>(null), asked = useRef(0), serial = useRef(0), counting = useRef(0);
  const on = from.value > 0, calm = !on && !count.value;

  const open = async () => {
    const mine = ++asked.current;
    closeCamera(cam.peek()); cam.value = null; bad.value = ''; light.value = false; zoom.value = 1;
    if (!canFilm()) { bad.value = 'cam_none'; return; }
    // another app may be holding on to it, and then there is no answer at all
    const late = setTimeout(() => { if (mine === asked.current) bad.value = 'cam_slow'; }, 12000);
    try {
      const c = await openCamera(front.peek(), side.peek()).finally(() => clearTimeout(late));
      if (mine !== asked.current) return closeCamera(c);
      bad.value = '';
      const el = video.current!;
      el.srcObject = c.stream; void el.play().catch(() => {});
      c.stream.getVideoTracks()[0].onended = () => { if (cam.peek() === c) { void stop(); closeCamera(c); bad.value = 'cam_none'; cam.value = null; } };
      cam.value = c;
      if (!c.sound && !job.stills) say('cam_mute');
    } catch (e) { if (mine === asked.current) bad.value = ['NotAllowedError', 'SecurityError'].includes((e as Error).name) ? 'cam_denied' : 'cam_none'; }
  };
  useEffect(() => { void open(); }, [front.value, side.value]);
  useEffect(() => {
    const sleep = stayAwake();
    // phones take the camera away from apps that are not on the screen
    const hide = () => { if (document.hidden) { clearInterval(counting.current); count.value = 0; void stop(); } else if (!cam.peek() || cam.peek()!.stream.getVideoTracks()[0].readyState === 'ended') void open(); };
    document.addEventListener('visibilitychange', hide);
    return () => { sleep(); document.removeEventListener('visibilitychange', hide); clearInterval(counting.current); asked.current++; rec.current?.drop(); closeCamera(cam.peek()); coming.clear(); };
  }, []);
  useEffect(() => { if (!from.value) return; const k = setInterval(() => { sec.value = (performance.now() - from.peek()) / 1000; }, 100); return () => clearInterval(k); }, [from.value]);
  useEffect(() => { try { localStorage.setItem('kathrika.script', JSON.stringify(script.value)); } catch { /* kept until the app closes */ } }, [script.value]);

  const keep = async (get: Promise<Blob>) => {
    const k = ++serial.current, l = look.peek(), sh = shape.peek();
    takes.value = [...takes.peek(), { k }];
    try {
      const b = await get, a = await importFile(b, called(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), b), ({ w, h }) => { const crop = cropTo(sh, w, h); return l.filter || l.fx || crop ? { look: { ...l, crop } } : {}; });
      if (takes.peek().some((x) => x.k === k)) { coming.add(a.id); takes.value = takes.peek().map((x) => (x.k === k ? { k, a } : x)); } else await deleteAsset(a.id);
    } catch (e) { console.error(e); takes.value = takes.peek().filter((x) => x.k !== k); say('cam_failed'); }
  };
  const stop = async () => { const r = rec.current; if (!r) return; rec.current = null; from.value = 0; haptic(12); await keep(r.stop()); };
  const fire = () => {
    const c = cam.peek();
    if (!c) return;
    haptic(18);
    if (mode.peek() === 'photo') { flash.value = true; setTimeout(() => { flash.value = false; }, 140); void keep(snap(c, video.current!)); return; }
    try { rec.current = film(c, (why) => { say(why === 'full' ? 'cam_full' : 'cam_cut', undefined, 9000); void stop(); }); sec.value = 0; from.value = performance.now(); } catch (e) { console.error(e); say('cam_failed'); }
  };
  const press = () => {
    if (rec.current) return void stop();
    if (count.peek()) { clearInterval(counting.current); count.value = 0; return; }
    strip.value = '';
    if (!wait.peek()) return fire();
    count.value = wait.peek();
    counting.current = window.setInterval(() => { count.value--; if (count.peek() <= 0) { clearInterval(counting.current); fire(); } else haptic(6); }, 1000);
  };
  const undo = async () => { const l = takes.peek().at(-1); if (!l || !(await confirmBox(t('del_take') + '?', t('delete'), true))) return; takes.value = takes.peek().filter((x) => x.k !== l.k); if (l.a) await deleteAsset(l.a.id); };
  const leave = async () => {
    if (takes.peek().length && !(await confirmBox(t('drop_takes'), t('delete'), true))) return;
    const l = takes.peek(); takes.value = []; filming.value = null;
    for (const x of l) if (x.a) await deleteAsset(x.a.id);
  };
  leaveCamera.value = () => { if (writing.peek()) writing.value = false; else if (strip.peek()) strip.value = ''; else if (rec.current) void stop(); else void leave(); };
  const finish = (more: Asset[] = []) => { const l = [...takes.peek().flatMap((x) => x.a ?? []), ...more]; filming.value = null; if (l.length) job.done(l); };
  /** The phone's own camera app, for places where this page may not use the camera. */
  const other = async (accept: string) => { const l = await importAll(await chooseFiles(accept, false, true), job.stills ? ['image'] : SEEN); for (let n = 0; n < 50 && takes.peek().some((x) => !x.a); n++) await new Promise((r) => { setTimeout(r, 200); }); if (l.length) finish(l); };

  const saving = takes.value.some((x) => !x.a), total = takes.value.reduce((s, x) => s + (x.a?.dur ?? 0), 0), [w, h] = size.value, c = cropTo(shape.value, w, h), mirror = cam.value?.front, s = script.value;
  const Top = ({ n, label, v, act, on: lit }: { n: IconName; label: string; v?: string; act(): void; on?: boolean }) => <button type="button" class={`cam-t ${lit ? 'on' : ''}`} aria-label={label} aria-pressed={lit} onClick={act}><Icon n={n} s={22} />{v && <small>{v}</small>}</button>;
  return (
    <div class={`cam ${strip.value ? 'look' : ''}`} role="dialog" aria-label={t('camera')}>
      <div class={`cam-v ${w > h ? 'mid' : ''}`} onClick={() => { strip.value = ''; }}>
        <div class="cam-f" style={w ? { '--ar': w / h } : undefined}>
          <video ref={video} class={mirror ? 'mir' : ''} playsInline muted autoplay onResize={(e) => { size.value = [e.currentTarget.videoWidth, e.currentTarget.videoHeight]; }} onLoadedMetadata={(e) => { size.value = [e.currentTarget.videoWidth, e.currentTarget.videoHeight]; }} />
          {(look.value.filter || look.value.fx) && !!cam.value && !!w && <Live video={video.current!} look={look.value} w={w} h={h} mirror={!!mirror} />}
          <i class="cam-c" style={c ? { left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` } : { inset: 0 }}>{grid.value && <b />}</i>
          {flash.value && <i class="cam-w" />}
        </div>
      </div>
      {s.on && !!s.text.trim() && !bad.value && <Prompter s={s} run={on} edit={calm ? () => { writing.value = true; } : undefined} />}
      {!!count.value && <div class="cam-n" key={count.value}>{count.value}</div>}
      {bad.value && (
        <div class="cam-e"><Icon n="swapcam" s={40} /><p>{t(bad.value)}</p>
          <Strip class="row acts">
            {!!takes.value.length && <button type="button" class="btn pri" disabled={saving} onClick={() => finish()}><Icon n="check" s={19} w={2.2} />{t('cam_use').replace('{n}', `${takes.value.length}`)}</button>}
            <button type="button" class={`btn ${takes.value.length ? '' : 'pri'}`} onClick={() => void open()}>{t('try_again')}</button>
          </Strip>
          {!(native() && bad.value === 'cam_denied') && <Strip class="row acts">{!job.stills && <button type="button" class="pill" onClick={() => void other('video/*')}><Icon n="video" s={18} />{t('cam_app_v')}</button>}<button type="button" class="pill" onClick={() => void other('image/*')}><Icon n="image" s={18} />{t('cam_app_p')}</button></Strip>}
        </div>
      )}
      <header>
        {on ? <span class="cam-r"><i />{clock(sec.value)}</span> : (
          <>
            <Top n="close" label={t('close')} act={() => void leave()} />
            <span class="sp" />
            {!bad.value && (<>
            {cam.value?.torch && <Top n="torch" label={t('light')} on={light.value} act={async () => { const v = !light.peek(); if (await setLens(cam.peek()!, { torch: v })) light.value = v; }} />}
            <Top n="timer" label={t('timer')} v={wait.value ? `${wait.value}s` : undefined} on={!!wait.value} act={() => { wait.value = next(WAITS, wait.peek()); }} />
            <Top n="canvas" label={t('ratio')} v={shape.value || undefined} on={!!shape.value} act={() => { shape.value = next(SHAPES, shape.peek()); }} />
            <Top n="thirds" label={t('g_grid')} on={grid.value} act={() => { grid.value = !grid.peek(); }} />
            <Top n="lines" label={t('prompter')} on={s.on} act={() => { if (s.on && s.text.trim()) script.value = { ...s, on: false }; else { script.value = { ...s, on: true }; writing.value = true; } }} />
            <button type="button" class="cam-t q" aria-label={t('resolution')} onClick={() => { side.value = next(SIDES, side.peek()); }}>{side.value === 2160 ? '4K' : side.value}</button>
            </>)}
          </>
        )}
      </header>
      {!bad.value && (
        <footer>
          {cam.value?.zoom && <label class="cam-z"><span>{zoom.value.toFixed(1)}×</span><input type="range" aria-label={t('zoom')} min={cam.value.zoom.min} max={cam.value.zoom.max} step={cam.value.zoom.step} value={zoom.value} onInput={(e) => { zoom.value = +e.currentTarget.value; void setLens(cam.peek()!, { zoom: zoom.value }); }} /></label>}
          {strip.value && <LookStrip video={video.current} kind={strip.value} look={look.value} set={(l) => { look.value = l; }} turn={(k) => { strip.value = k; }} />}
          <div class="cam-b">
            {calm ? <button type="button" class="cam-s" aria-label={t('filters')} onClick={() => { strip.value = strip.peek() ? '' : 'filter'; }}><Icon n="filter" s={25} /><small>{t('filters')}</small></button> : <i />}
            {calm && takes.value.length ? <button type="button" class="cam-s" aria-label={t('del_take')} onClick={() => void undo()}><Icon n="bksp" s={25} /><small>{takes.value.length}{total > 0 && ` · ${clock(total)}`}</small></button> : <i />}
            <button type="button" class={`cam-go ${mode.value === 'photo' ? 'still' : ''} ${on || count.value ? 'live' : ''}`} aria-label={t(on ? 'stop' : mode.value === 'photo' ? 'take_photo' : 'record')} disabled={!cam.value} onClick={press}><i /></button>
            {calm && takes.value.length ? <button type="button" class="cam-ok" aria-label={t('done')} disabled={saving} onClick={() => finish()}>{saving ? <i class="spin" /> : <Icon n="check" s={26} w={2.4} />}</button> : <i />}
            {calm ? <button type="button" class="cam-s" aria-label={t('flip_cam')} onClick={() => { front.value = !front.peek(); }}><Icon n="swapcam" s={26} /><small>{t('flip_cam')}</small></button> : <i />}
          </div>
          {calm && !job.stills && <Seg small opts={[['video', t('as_video')], ['photo', t('as_photo')]]} value={mode.value} onPick={(v) => { mode.value = v; }} />}
        </footer>
      )}
      {writing.value && (
        <section class="sheet tall cam-p" aria-label={t('prompter')}>
          <header><h2>{t('prompter')}</h2><span class="sp" /><button type="button" class="ib ok" aria-label={t('done')} onClick={() => { writing.value = false; }}><Icon n="check" s={22} w={2.2} /></button></header>
          <div class="sheet-b">
            <Writer text={s.text} now={() => script.peek().text} set={(text) => { script.value = { ...script.peek(), text }; }} rows={5} hint={t('script_hint')} />
            <Slider label={t('speed')} value={s.speed} min={1} max={15} step={0.5} def={5} onInput={(speed) => { script.value = { ...script.peek(), speed }; }} />
            <Slider label={t('size')} value={s.size} min={16} max={56} step={1} def={26} onInput={(z) => { script.value = { ...script.peek(), size: z }; }} />
          </div>
        </section>
      )}
    </div>
  );
}

/** The picture of the camera with a look on it. The file keeps the plain picture; the look goes onto the clip. */
function Live({ video, look, w, h, mirror }: { video: HTMLVideoElement; look: Look; w: number; h: number; mirror: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), p = useRef(newProject()), k = Math.min(1, 640 / Math.min(w, h)), W = Math.round(w * k), H = Math.round(h * k);
  p.current = useMemo(() => newProject({ w, h, main: [newMedia('live:camera', 36000, { fit: 'fill', filter: look.filter, fx: look.fx })] }), [look, w, h]);
  useEffect(() => {
    let comp: Compositor, go = true, n = 0;
    try { comp = new Compositor(ref.current!); } catch { return; }
    const t0 = performance.now(), el = video as HTMLVideoElement & { requestVideoFrameCallback?(f: () => void): number }, frame = () => {
      if (!go) return;
      if (el.requestVideoFrameCallback && !look.fx) el.requestVideoFrameCallback(frame); else requestAnimationFrame(frame); // first of all: a picture may fail in the moment in which the chip is taken away
      if (el.readyState >= 2) { const ver = ++n; comp.resize(W, H); comp.render(p.current, (performance.now() - t0) / 1000, () => ({ key: 'camera', w, h, src: el, ver })); }
    };
    frame();
    return () => { go = false; comp.dispose(); };
  }, [w, h, !!look.fx]);
  return <canvas ref={ref} class={mirror ? 'mir' : ''} />;
}

function LookStrip({ video, kind, look, set, turn }: { video: HTMLVideoElement | null; kind: 'filter' | 'fx'; look: Look; set(l: Look): void; turn(k: 'filter' | 'fx'): void }) {
  const list = useMemo(() => { const l = kind === 'filter' ? FILTERS : EFFECTS; return [...l].sort((a, b) => +starred(kind, b.id) - +starred(kind, a.id)); }, [kind]), at = kind === 'filter' ? look.filter?.id : look.fx?.[0].id;
  // previews show what the camera saw when the strip was opened
  const snap = useMemo(() => { const c = document.createElement('canvas'), w = video?.videoWidth ?? 0, h = video?.videoHeight ?? 0, m = Math.min(w, h); if (!m) return 'scene:sunset'; c.width = c.height = 160; c.getContext('2d')!.drawImage(video!, (w - m) / 2, (h - m) / 2, m, m, 0, 0, 160, 160); return keepSnap(c); }, [repaint.value]);
  const demos = useMemo(() => new Map(list.map((d) => [d.id, demo(snap, kind === 'filter' ? { filter: { id: d.id, amt: 1 } } : { fx: [{ id: d.id, amt: 0.8, speed: 1 }] })])), [list, snap]);
  const amt = kind === 'filter' ? look.filter?.amt : look.fx?.[0].amt;
  const put = (id: string | undefined, a = amt ?? 0.8) => set(kind === 'filter' ? { ...look, filter: id ? { id, amt: a } : undefined } : { ...look, fx: id ? [{ id, amt: a, speed: 1 }] : undefined });
  return (
    <div class="cam-l">
      <Seg small opts={[['filter', t('filters')], ['fx', t('effects')]]} value={kind} onPick={turn} />
      {at && <input type="range" aria-label={t('intensity')} min={0} max={100} value={(amt ?? 0) * 100} onInput={(e) => put(at, +e.currentTarget.value / 100)} />}
      <Strip class="cam-ls">
        <button type="button" class={at ? '' : 'on'} onClick={() => put(undefined)}><span><Icon n="close" s={20} /></span>{t('none')}</button>
        {list.map((d) => <button type="button" key={d.id} class={at === d.id ? 'on' : ''} onClick={() => put(d.id)}><span><Thumb p={demos.get(d.id)!} w={56} h={56} at={0.6} /></span>{nameOf(d)}</button>)}
      </Strip>
    </div>
  );
}

/** Words to read, next to the lens. They roll while filming; a finger moves them at any time. */
function Prompter({ s, run, edit }: { s: Script; run: boolean; edit?: () => void }) {
  const box = useRef<HTMLDivElement>(null), text = useRef<HTMLParagraphElement>(null), y = useRef(0), grab = useRef<number | null>(null);
  const move = (v: number) => { const most = Math.max(0, (text.current?.offsetHeight ?? 0) - s.size * 1.5); y.current = Math.max(0, Math.min(most, v)); if (text.current) text.current.style.transform = `translate3d(0,${-y.current}px,0)`; };
  useEffect(() => {
    if (!run) return;
    let last = performance.now(), id = 0;
    const go = (now: number) => { if (grab.current === null) move(y.current + ((now - last) / 1000) * s.speed * s.size * 0.12); last = now; id = requestAnimationFrame(go); };
    id = requestAnimationFrame(go);
    return () => cancelAnimationFrame(id);
  }, [run, s.speed, s.size]);
  useEffect(() => { move(y.current); }, [s.text, s.size]);
  return (
    <div class="cam-s-p" ref={box} style={{ fontSize: s.size }}
      onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; grab.current = e.clientY + y.current; box.current!.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (grab.current !== null) move(grab.current - e.clientY); }} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
      <p ref={text}>{s.text}</p>
      {edit && <span><button type="button" aria-label={t('from_start')} onClick={() => move(0)}><Icon n="up" s={20} /></button><button type="button" aria-label={t('edit')} onClick={edit}><Icon n="edit" s={19} /></button></span>}
    </div>
  );
}
