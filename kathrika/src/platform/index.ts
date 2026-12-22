/** Everything that differs between a phone app, a web page and a claude.ai page. */

interface NativeBridge {
  isNativePlatform(): boolean;
  getPlatform(): string;
  /** An address the page can read for a file of the phone. */
  convertFileSrc(url: string): string;
  Plugins: Record<string, Record<string, (o?: unknown) => Promise<unknown>> | undefined>;
}
interface ClaudeHost { use(name: string): Promise<{ save(o: { filename: string; data: Blob }): Promise<unknown> } | null> }
declare global { interface Window { Capacitor?: NativeBridge; claude?: Partial<ClaudeHost> } }

const cap = () => (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform() ? window.Capacitor : null);
export const native = (): 'android' | 'ios' | null => (cap()?.getPlatform() as 'android' | 'ios') ?? null;
export const isIOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** On a claude.ai page. */
export const hosted = () => typeof window !== 'undefined' && typeof window.claude?.use === 'function';

/** A tiny tick under the finger, where the phone can do that. */
export function haptic(ms = 10) {
  const h = cap()?.Plugins.Kathrika;
  if (h?.tick) { void h.tick({ ms }).catch(() => {}); return; }
  try { navigator.vibrate?.(ms); } catch { /* not allowed yet */ }
}

let downloads: Promise<Awaited<ReturnType<ClaudeHost['use']>>> | null = null;
const claudeSaver = () => (downloads ??= window.claude!.use!('downloads').catch(() => null));

export type SaveResult = 'saved' | 'shared' | 'cancelled' | 'too_big' | 'failed';

const b64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });

/** Hands a file to the native side in pieces, so a long video never sits in memory twice. */
async function toNative(b: Blob, name: string): Promise<string> {
  const k = cap()!.Plugins.Kathrika!, STEP = 3 * 512 * 1024;
  const { path } = (await k.begin({ name })) as { path: string };
  for (let at = 0; at < b.size; at += STEP) await k.append({ path, data: await b64(b.slice(at, at + STEP)) });
  return path;
}

export async function saveFile(b: Blob, name: string): Promise<SaveResult> {
  try {
    if (cap()) { const path = await toNative(b, name); await cap()!.Plugins.Kathrika!.saveToGallery({ path, name, mime: b.type }); return 'saved'; }
    if (hosted()) {
      const d = await claudeSaver();
      if (!d) return 'failed';
      try { await d.save({ filename: name, data: b }); return 'saved'; } catch (e) { const c = (e as { code?: string }).code; return c === 'declined' ? 'cancelled' : c === 'too_large' ? 'too_big' : 'failed'; }
    }
    // on iPhones only the share sheet offers "Save Video" to the Photos app
    if (isIOS && canShare(b, name)) return await shareFile(b, name);
    const a = document.createElement('a'), u = URL.createObjectURL(b);
    a.href = u; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    return 'saved';
  } catch (e) { if ((e as { code?: string }).code === 'CANCELLED') return 'cancelled'; console.error(e); return 'failed'; }
}

const asFile = (b: Blob, name: string) => new File([b], name, { type: b.type });
export function canShare(b: Blob, name: string): boolean {
  if (cap()) return true;
  if (hosted()) return false;
  try { return !!navigator.canShare?.({ files: [asFile(b, name)] }); } catch { return false; }
}
export async function shareFile(b: Blob, name: string): Promise<SaveResult> {
  try {
    if (cap()) { const path = await toNative(b, name); await cap()!.Plugins.Kathrika!.share({ path, mime: b.type }); return 'shared'; }
    await navigator.share({ files: [asFile(b, name)] });
    return 'shared';
  } catch (e) { return (e as Error).name === 'AbortError' ? 'cancelled' : 'failed'; }
}

interface Given { url: string; name: string; type: string }
async function readGiven(at: string, { name, type }: Given): Promise<File> {
  const parts: Blob[] = [], STEP = 8 << 20;
  if (native() !== 'ios') {
    const r = await fetch(at);
    if (!r.ok) throw new Error(`${r.status}`);
    parts.push(await r.blob());
  } else { // an iPhone would read the whole file into memory first
    for (let from = 0, all = 1; from < all; from += STEP) {
      const r = await fetch(at, { headers: { range: `bytes=${from}-${from + STEP - 1}` } });
      if (!r.ok) throw new Error(`${r.status}`);
      all = +(r.headers.get('content-range')?.split('/')[1] ?? 0); // none: it came in one piece
      parts.push(await r.blob());
    }
  }
  return new File(parts, name || 'video', { type: type || parts[0].type });
}
/** The files as the page can really read them. Some Android web views get files from the phone's photo picker that they cannot open; the app itself can. `slow` runs before that. */
export async function readable(files: File[], slow = () => {}): Promise<File[]> {
  const c = cap(), k = c?.Plugins.Kathrika;
  if (!c || !k?.chosen || !files.length) return files;
  const good = await Promise.all(files.map((f) => f.slice(0, 1).arrayBuffer().then((b) => b.byteLength > 0, () => false)));
  if (good.every(Boolean)) return files;
  slow();
  const same = ((await k.chosen().catch(() => ({ files: [] }))) as { files: Given[] }).files;
  if (same.length !== files.length) return files;
  const out: File[] = [];
  for (let i = 0; i < files.length; i++) out.push(good[i] ? files[i] : await readGiven(c.convertFileSrc(same[i].url), { ...same[i], name: same[i].name || files[i].name, type: same[i].type || files[i].type }).catch((e) => { console.error(e); return files[i]; }));
  return out;
}
/** Files that another app hands over ("Share" in the gallery). `use` gets one lot after the other, and reads it when it is ready for it. */
export function onGiven(use: (read: () => Promise<File[]>) => Promise<void>) {
  const c = cap(), k = c?.Plugins.Kathrika;
  if (!c || !k?.given) return;
  const take = async () => {
    // Every call gives what has come since the last one. What that one gave is read by now, and the phone may throw its copies away.
    for (;;) {
      const { files } = (await k.given()) as { files: Given[] };
      if (!files.length) return;
      await use(async () => {
        const got: File[] = [];
        for (const f of files) got.push(await readGiven(c.convertFileSrc(f.url), f).catch((e) => { console.error(e); return new File([], f.name || 'video'); })); // empty: the import says which one it was
        return got;
      });
    }
  };
  let line = Promise.resolve();
  const look = () => { line = line.then(take).catch((e) => console.error(e)); };
  (k.addListener as unknown as (event: string, f: () => void) => unknown)('given', look);
  look();
}

export async function copyText(s: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(s); return true; } catch { /* older way below */ }
  const a = document.createElement('textarea');
  a.value = s; a.style.cssText = 'position:fixed;left:-99px;top:0;font-size:16px';
  document.body.append(a); a.select(); a.setSelectionRange(0, s.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* refused */ }
  a.remove();
  return ok;
}

export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/** Keeps the screen on during long jobs. Returns the function that lets it sleep again. */
export async function stayAwake(): Promise<() => void> {
  const k = cap()?.Plugins.Kathrika; // web views on older iPhones have no lock of their own
  if (k?.awake) { await k.awake({ on: true }).catch(() => {}); return () => void k.awake({ on: false }).catch(() => {}); }
  try { const l = await navigator.wakeLock.request('screen'); return () => void l.release().catch(() => {}); } catch { return () => {}; }
}
