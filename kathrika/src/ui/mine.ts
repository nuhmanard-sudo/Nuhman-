/** What the person saved for later: looks for words, colours and effects of a clip, and transitions. */
import { signal } from '@preact/signals';
import { uid, type Blend, type ColorProps, type FxRef, type Id, type OwnTrans, type TextItem, type TextStyle } from '@/engine/model';
import { db } from '@/lib/db';
import { t } from './i18n';
import { confirmBox, promptBox, say } from './state';

export interface TextLook { id: Id; name: string; style: TextStyle; blend?: Blend; anim?: TextItem['anim'] }
export interface ColorLook extends ColorProps { id: Id; name: string; fx?: FxRef[] }
export interface TransLook { id: Id; name: string; dur: number; own: OwnTrans }
export interface Looks { text: TextLook[]; color: ColorLook[]; trans: TransLook[] }

export const myLooks = signal<Looks>({ text: [], color: [], trans: [] });
/** Adds the ones that are not there yet, for example those of a backup. */
export function addLooks(l: Partial<Looks>) {
  const now = myLooks.peek(), add = <T extends { id: Id }>(x: T[], y: T[] = []) => [...x, ...y.filter((z) => !x.some((q) => q.id === z.id))];
  myLooks.value = { text: add(now.text, l.text), color: add(now.color, l.color), trans: add(now.trans, l.trans) };
}
void db.get<Partial<Looks>>('kv', 'looks').then((l) => { if (l) addLooks(l); }).catch(() => {});
export const storeLooks = () => db.put('kv', 'looks', myLooks.peek()).catch(() => {});
const set = (l: Looks) => { myLooks.value = l; void storeLooks(); };

/** Pictures and GIFs from the phone that are used as stickers, the newest first. */
export const myStickers = signal<Id[]>([]);
void db.get<Id[]>('kv', 'stickers').then((l) => { if (l) myStickers.value = [...new Set([...myStickers.peek(), ...l])]; }).catch(() => {});
export const setStickers = (l: Id[]) => { myStickers.value = [...new Set(l)]; void db.put('kv', 'stickers', myStickers.peek()).catch(() => {}); };

/** Asks for a name and keeps the look. */
export async function keepLook<K extends keyof Looks>(kind: K, look: Omit<Looks[K][number], 'id' | 'name'>) {
  const what = t(kind === 'trans' ? 'my_trans' : 'my_look'), name = await promptBox(t(kind === 'trans' ? 'name' : 'look_name'), `${what} ${myLooks.peek()[kind].length + 1}`, t('save'));
  if (name === null) return;
  const l = myLooks.peek();
  set({ ...l, [kind]: [{ ...structuredClone(look), id: uid('l'), name: name.trim() || what }, ...l[kind]] });
  say(kind === 'trans' ? 'saved' : 'look_kept');
}
export async function dropLook(kind: keyof Looks, id: Id) {
  const l = myLooks.peek(), x = l[kind].find((y) => y.id === id);
  if (x && (await confirmBox(`${t('delete')}: ${x.name}?`, t('delete'), true))) set({ ...l, [kind]: l[kind].filter((y) => y.id !== id) } as Looks);
}
