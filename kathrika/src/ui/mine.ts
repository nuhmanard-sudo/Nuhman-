/** Looks the person saved for later: for words, and for the colours and effects of a clip. */
import { signal } from '@preact/signals';
import { uid, type Blend, type ColorProps, type FxRef, type Id, type TextItem, type TextStyle } from '@/engine/model';
import { db } from '@/lib/db';
import { t } from './i18n';
import { confirmBox, promptBox, say } from './state';

export interface TextLook { id: Id; name: string; style: TextStyle; blend?: Blend; anim?: TextItem['anim'] }
export interface ColorLook extends ColorProps { id: Id; name: string; fx?: FxRef[] }
interface Looks { text: TextLook[]; color: ColorLook[] }

export const myLooks = signal<Looks>({ text: [], color: [] });
void db.get<Looks>('kv', 'looks').then((l) => { if (l) myLooks.value = { text: [...myLooks.peek().text, ...l.text], color: [...myLooks.peek().color, ...l.color] }; }).catch(() => {});
const set = (l: Looks) => { myLooks.value = l; void db.put('kv', 'looks', l).catch(() => {}); };

/** Pictures and GIFs from the phone that are used as stickers, the newest first. */
export const myStickers = signal<Id[]>([]);
void db.get<Id[]>('kv', 'stickers').then((l) => { if (l) myStickers.value = [...new Set([...myStickers.peek(), ...l])]; }).catch(() => {});
export const setStickers = (l: Id[]) => { myStickers.value = [...new Set(l)]; void db.put('kv', 'stickers', myStickers.peek()).catch(() => {}); };

/** Asks for a name and keeps the look. */
export async function keepLook<K extends keyof Looks>(kind: K, look: Omit<Looks[K][number], 'id' | 'name'>) {
  const l = myLooks.peek(), name = await promptBox(t('look_name'), `${t('my_look')} ${l[kind].length + 1}`, t('save'));
  if (name === null) return;
  set({ ...l, [kind]: [{ ...structuredClone(look), id: uid('l'), name: name.trim() || t('my_look') }, ...l[kind]] });
  say('look_kept');
}
export async function dropLook(kind: keyof Looks, id: Id) {
  const l = myLooks.peek(), x = l[kind].find((y) => y.id === id);
  if (x && (await confirmBox(`${t('delete')}: ${x.name}?`, t('delete'), true))) set({ ...l, [kind]: l[kind].filter((y) => y.id !== id) } as Looks);
}
