/** Writes a film into a file that belongs to the page. Browsers let only workers do that without holding everything in memory, and on iPhones it is the only way. */
interface Handle { write(b: Uint8Array, o: { at: number }): number; flush(): unknown; close(): unknown }
export type Order = { op: 'open'; folder: string; name: string } | { op: 'write'; at: number; data: Uint8Array<ArrayBuffer> } | { op: 'close' };
/** `n` is the number of the order that it answers. */
export type Answer = { n: number; full?: boolean; err?: string };

let file: Handle | null = null;
async function obey(m: Order) {
  if (m.op === 'open') {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(m.folder, { create: true }), f = await dir.getFileHandle(m.name, { create: true });
    file = await (f as unknown as { createSyncAccessHandle(): Promise<Handle> }).createSyncAccessHandle();
  } else if (m.op === 'write') {
    for (let n = 0; n < m.data.length;) {
      const k = file!.write(m.data.subarray(n), { at: m.at + n });
      if (!(k > 0)) throw new DOMException('nothing was written', 'QuotaExceededError');
      n += k;
    }
  } else { await file?.flush(); await file?.close(); file = null; }
}
self.onmessage = ({ data }: MessageEvent<Order & { n: number }>) => {
  const { n } = data, say = (a: Answer) => (self as unknown as Worker).postMessage(a);
  obey(data).then(() => say({ n }), (e: Error) => say({ n, full: e.name === 'QuotaExceededError' || /space/i.test(e.message), err: `${e.name}: ${e.message}` }));
};
