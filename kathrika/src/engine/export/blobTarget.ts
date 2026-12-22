/** Collects an output file as a Blob. Browsers keep large Blobs on disk, so long videos do not have to fit in memory. */
import { StreamTarget, type StreamTargetChunk } from 'mediabunny';

export function blobTarget(flushAt = 8e6): { target: StreamTarget; blob(type: string): Blob } {
  let base = new Blob([]);
  let tail: Uint8Array<ArrayBuffer>[] = [], tailSize = 0, size = 0;
  const patches: { at: number; data: Uint8Array<ArrayBuffer> }[] = [];
  const flush = () => { if (tail.length) { base = new Blob([base, ...tail]); tail = []; tailSize = 0; } };
  const append = (d: Uint8Array<ArrayBuffer>) => { tail.push(d); tailSize += d.length; size += d.length; if (tailSize >= flushAt) flush(); };
  const write = ({ data, position }: { data: Uint8Array<ArrayBuffer>; position: number }) => {
    data = data.slice();
    if (position > size) append(new Uint8Array(position - size));
    if (position === size) return append(data);
    const over = position + data.length - size;
    patches.push({ at: position, data: over > 0 ? data.subarray(0, data.length - over) : data });
    if (over > 0) append(data.subarray(data.length - over));
  };
  const target = new StreamTarget(new WritableStream<StreamTargetChunk>({ write }), { chunked: true, chunkSize: 4 << 20 });
  return {
    target,
    blob(type) {
      flush();
      let b = base;
      for (const { at, data } of patches) b = new Blob([b.slice(0, at), data, b.slice(at + data.length)]);
      return new Blob([b], { type });
    },
  };
}
