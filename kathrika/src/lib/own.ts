/**
 * A file that belongs to the app. Inside an iPhone app a sound or a video that is asked for in the usual way comes without a word on whether all went well, and counts as failed.
 * Asked for as a piece it comes properly, so the second try is for the piece that is all of it.
 */
export async function ownFile(path: string): Promise<ArrayBuffer> {
  for (const ask of [undefined, { headers: { range: 'bytes=0-' } }]) {
    const b = await fetch(new URL(path, document.baseURI), ask).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    if (b) return b;
  }
  throw new Error('no-net');
}
