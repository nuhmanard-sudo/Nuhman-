/** Writes a film into a file that belongs to the page. Browsers let only workers do that without holding everything in memory, and on iPhones it is the only way. */
interface Handle { write(b: Uint8Array, o: { at: number }): number; truncate(n: number): unknown; flush(): unknown; close(): unknown }
export type Order = { op: 'open' | 'remove'; folder: string; name: string } | { op: 'write'; at: number; data: Uint8Array<ArrayBuffer> } | { op: 'close'; size?: number };
/** `n` is the number of the order that it answers, `none` says that there is no such file. */
export type Answer = { n: number; full?: boolean; none?: boolean; err?: string };

let file: Handle | null = null;
const folder = async (name: string, create: boolean) => (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create });
const enter = (f: FileSystemFileHandle) => (f as unknown as { createSyncAccessHandle(): Promise<Handle> }).createSyncAccessHandle();
async function obey(m: Order) {
  if (m.op === 'open') {
    file = await enter(await (await folder(m.folder, true)).getFileHandle(m.name, { create: true }));
  } else if (m.op === 'remove') {
    const dir = await folder(m.folder, false), h = await enter(await dir.getFileHandle(m.name));
    try { await h.truncate(0); } finally { await h.close(); }
    await dir.removeEntry(m.name);
  } else if (m.op === 'write') {
    for (let n = 0; n < m.data.length;) {
      const k = file!.write(m.data.subarray(n), { at: m.at + n });
      if (!(k > 0)) throw new DOMException('nothing was written', 'QuotaExceededError');
      n += k;
    }
  } else if (m.op === 'close') {
    if (m.size !== undefined) try { await file?.truncate(m.size); } catch { /* then what is too much stays at its end */ }
    await file?.flush(); await file?.close(); file = null;
  }
}
self.onmessage = ({ data }: MessageEvent<Order & { n: number }>) => {
  const { n } = data, say = (a: Answer) => (self as unknown as Worker).postMessage(a);
  obey(data).then(() => say({ n }), (e: Error) => say({ n, full: e.name === 'QuotaExceededError' || /space/i.test(e.message), none: e.name === 'NotFoundError', err: `${e.name}: ${e.message}` }));
};
