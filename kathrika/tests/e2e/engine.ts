/** Test page: the engine without the editor, driven from engine.mjs. */
import * as model from '@/engine/model';
import * as ops from '@/engine/ops';
import * as assets from '@/engine/media/assets';
import * as pcm from '@/engine/audio/pcm';
import * as mixer from '@/engine/audio/mix';
import * as exp from '@/engine/export/export';
import * as fonts from '@/engine/text/fonts';
import { Player } from '@/engine/player';
import * as data from '@/data';

const file = (b64: string, name: string, type: string) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new File([u], name, { type }); };
const b64 = async (b: Blob) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
(window as unknown as Record<string, unknown>).K = { model, ops, assets, pcm, mixer, exp, fonts, data, file, b64, player: new Player(document.getElementById('c') as HTMLCanvasElement) };
