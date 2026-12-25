/** Copies of files for other people: the same to see and to hear, without what a phone writes into them about the place, the time and itself. */
import { Conversion, MATROSKA, MkvOutputFormat, Mp4OutputFormat, Output, WEBM, WebMOutputFormat } from 'mediabunny';
import { extractAudio } from '../audio/pcm';
import { blobTarget } from '../export/blobTarget';
import { lit } from '../stop';
import { openInput, repaint, type Asset } from './assets';

type Copy = Pick<Asset, 'w' | 'h'> & { file: Blob };

/** The film as it is, packed anew. Pictures and sound are not touched. */
async function film(b: Blob): Promise<Blob> {
  const input = openInput(b), of = await input.getFormat(), to = blobTarget(), format = of === WEBM ? new WebMOutputFormat() : of === MATROSKA ? new MkvOutputFormat() : new Mp4OutputFormat({ fastStart: false });
  const c = await Conversion.init({ input, output: new Output({ format, target: to.target }), tags: {}, showWarnings: false });
  if (!c.isValid) throw new Error('film');
  await c.execute();
  return to.blob(format.mimeType);
}

/** The sound of a film or a recording alone, as it is. */
export async function soundOf(b: Blob): Promise<Blob | null> {
  const s = (await extractAudio(b, true))?.data;
  return s ? new Blob([s], { type: new Uint8Array(s, 0, 1)[0] === 0x1a ? 'audio/x-matroska' : 'audio/mp4' }) : null;
}

export async function plainCopy(a: Asset, b: Blob): Promise<Copy> {
  if (a.kind === 'video') return { file: await film(b), w: a.w, h: a.h };
  // phones record into this kind of file. Songs come in others, and keep the names of those who made them
  if (a.kind === 'audio' && /mp4|m4a|3gp|quicktime/.test(b.type || a.mime)) return { file: (await soundOf(b).catch(() => null)) ?? b, w: 0, h: 0 };
  // what moves or is drawn with lines would lose that; neither comes out of a camera
  if (a.kind !== 'image' || a.loop || /gif|svg/.test(b.type)) return { file: b, w: a.w, h: a.h };
  return lit(() => repaint(b, !!a.thumb?.startsWith('data:image/webp')), undefined, 0); // covers of see-through pictures are kept as WebP
}
